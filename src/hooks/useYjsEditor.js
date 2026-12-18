import { useCallback, useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { MonacoBinding } from 'y-monaco';
import { getFreshAccessToken } from '@/lib/api.js';
import { supabase } from '@/lib/supabase.js';
import { isSupportedEditorLanguage } from '@/lib/editorLanguages.js';

export function useYjsEditor({ documentKey, profile, enabled = true }) {
  const [syncStatus, setSyncStatus] = useState('connecting');
  const [isInitialSynced, setIsInitialSynced] = useState(false);
  const [isSessionCompleted, setIsSessionCompleted] = useState(false);
  const [activeEditorsCount, setActiveEditorsCount] = useState(1);
  const [sharedLanguage, setSharedLanguageState] = useState(null);

  const ydocRef = useRef(null);
  const providerRef = useRef(null);
  const bindingRef = useRef(null);
  const editorRef = useRef(null);
  const metaCleanupRef = useRef(null);
  const hasSyncedOnceRef = useRef(false);
  const authRetryCountRef = useRef(0);

  const destroyBindingSafe = useCallback(() => {
    const existingBinding = bindingRef.current;
    bindingRef.current = null;
    if (existingBinding) {
      existingBinding.destroy();
    }
  }, []);

  const bindIfReady = useCallback(() => {
    const editorInstance = editorRef.current;
    const ydoc = ydocRef.current;
    const provider = providerRef.current;
    const model = editorInstance?.getModel?.();

    if (
      !editorInstance ||
      !ydoc ||
      ydoc.isDestroyed ||
      !provider ||
      !model ||
      model.isDisposed?.() ||
      !hasSyncedOnceRef.current
    ) {
      return;
    }

    if (bindingRef.current) {
      if (
        bindingRef.current.monacoModel === model &&
        bindingRef.current.ytext === ydoc.getText('monaco')
      ) {
        return;
      }
      destroyBindingSafe();
    }

    const ytext = ydoc.getText('monaco');
    const binding = new MonacoBinding(
      ytext,
      model,
      new Set([editorInstance]),
      provider.awareness
    );

    const rawDestroy = binding.destroy.bind(binding);
    let bindingDestroyed = false;
    binding.destroy = () => {
      if (bindingDestroyed) return;
      bindingDestroyed = true;
      if (bindingRef.current === binding) {
        bindingRef.current = null;
      }
      rawDestroy();
    };

    bindingRef.current = binding;
  }, [destroyBindingSafe]);

  const attachBinding = useCallback(
    (editorInstance) => {
      editorRef.current = editorInstance || null;
      if (!editorInstance) {
        destroyBindingSafe();
        return;
      }
      bindIfReady();
    },
    [bindIfReady, destroyBindingSafe]
  );

  useEffect(() => {
    if (!enabled || !documentKey) {
      hasSyncedOnceRef.current = false;
      setIsInitialSynced(false);
      setIsSessionCompleted(false);
      setSharedLanguageState(null);
      return undefined;
    }

    let cancelled = false;
    hasSyncedOnceRef.current = false;
    authRetryCountRef.current = 0;
    setSyncStatus('connecting');
    setIsInitialSynced(false);
    setIsSessionCompleted(false);
    setSharedLanguageState(null);

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;

    const yMeta = ydoc.getMap('sessionMeta');
    const syncMetaFromYdoc = () => {
      if (cancelled) return;
      const nextLang = yMeta.get('language');
      if (typeof nextLang === 'string' && isSupportedEditorLanguage(nextLang)) {
        setSharedLanguageState((prev) => (prev === nextLang ? prev : nextLang));
      }
      if (yMeta.get('status') === 'completed') {
        setIsSessionCompleted(true);
      }
    };
    yMeta.observe(syncMetaFromYdoc);

    let metaObserved = true;
    const cleanupMetaObserver = () => {
      if (!metaObserved) return;
      metaObserved = false;
      if (metaCleanupRef.current === cleanupMetaObserver) {
        metaCleanupRef.current = null;
      }
      yMeta.unobserve(syncMetaFromYdoc);
    };
    metaCleanupRef.current = cleanupMetaObserver;

    let authSubscription = null;
    if (supabase?.auth?.onAuthStateChange) {
      const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (cancelled || !providerRef.current) return;
        if (nextSession?.access_token) {
          providerRef.current.params = {
            ...providerRef.current.params,
            token: nextSession.access_token,
          };
        }
      });
      authSubscription = data?.subscription || null;
    }

    async function connect() {
      const token = await getFreshAccessToken();
      if (cancelled || !token) {
        if (!cancelled) setSyncStatus('error');
        return;
      }

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const serverUrl = `${wsProto}//${window.location.host}/yjs`;

      const provider = new WebsocketProvider(serverUrl, documentKey, ydoc, {
        params: { token },
        connect: true,
      });
      providerRef.current = provider;

      if (profile) {
        provider.awareness.setLocalStateField('user', {
          id: profile.id,
          name: profile.full_name,
          role: profile.role,
          color: profile.role === 'mentor' ? '#2563eb' : '#059669',
        });
      }

      provider.on('status', ({ status }) => {
        if (cancelled) return;
        if (status === 'connected') {
          setSyncStatus(provider.synced ? 'connected' : 'connecting');
        } else if (status === 'disconnected') {
          setSyncStatus('disconnected');
          getFreshAccessToken()
            .then((freshToken) => {
              if (!cancelled && freshToken && providerRef.current === provider) {
                provider.params = { ...provider.params, token: freshToken };
              }
            })
            .catch(() => {});
        } else {
          setSyncStatus('connecting');
        }
      });

      provider.on('sync', (isSynced) => {
        if (cancelled) return;
        if (isSynced) {
          authRetryCountRef.current = 0;
          hasSyncedOnceRef.current = true;
          setIsInitialSynced(true);
          setSyncStatus('connected');
          syncMetaFromYdoc();
          bindIfReady();
        }
      });

      provider.on('closed', async (event) => {
        if (cancelled) return;
        if (event && event.code === 4401 && authRetryCountRef.current < 2) {
          authRetryCountRef.current += 1;
          setSyncStatus('connecting');
          try {
            const freshToken = await getFreshAccessToken({ forceRefresh: true });
            if (!cancelled && freshToken && providerRef.current === provider) {
              provider.params = { ...provider.params, token: freshToken };
              provider.connect();
              return;
            }
          } catch {
            // Fall through to error status
          }
        }
        if (event && event.code >= 4400 && event.code < 4500) {
          setSyncStatus('error');
        }
      });

      provider.on('connection-close', (event) => {
        if (cancelled) return;
        if (event && event.code >= 4400 && event.code < 4500 && event.code !== 4401) {
          setSyncStatus('error');
        }
      });

      provider.awareness.on('change', () => {
        if (cancelled) return;
        const nextCount = Math.max(1, provider.awareness.getStates().size);
        setActiveEditorsCount((prev) => (prev === nextCount ? prev : nextCount));
      });
    }

    connect();

    return () => {
      cancelled = true;
      hasSyncedOnceRef.current = false;
      authSubscription?.unsubscribe();
      destroyBindingSafe();
      cleanupMetaObserver();
      if (providerRef.current) {
        const provider = providerRef.current;
        providerRef.current = null;
        provider.destroy();
      }
      if (ydocRef.current) {
        const doc = ydocRef.current;
        ydocRef.current = null;
        doc.destroy();
      }
    };
  }, [documentKey, enabled, profile?.id, profile?.full_name, profile?.role, bindIfReady, destroyBindingSafe]);

  const setSharedLanguage = useCallback(
    (nextLanguage) => {
      if (isSessionCompleted || !isSupportedEditorLanguage(nextLanguage)) return;
      setSharedLanguageState(nextLanguage);

      const ydoc = ydocRef.current;
      if (!ydoc) return;
      const yMeta = ydoc.getMap('sessionMeta');
      if (yMeta.get('language') !== nextLanguage) {
        ydoc.transact(() => {
          yMeta.set('language', nextLanguage);
        }, 'local-language');
      }
    },
    [isSessionCompleted]
  );

  const getCurrentCode = useCallback(() => {
    if (ydocRef.current && hasSyncedOnceRef.current) {
      return ydocRef.current.getText('monaco').toString();
    }
    return editorRef.current?.getValue() || '';
  }, []);

  const reconnect = useCallback(async () => {
    const provider = providerRef.current;
    if (!provider) return;

    setSyncStatus('connecting');
    authRetryCountRef.current = 0;

    try {
      const freshToken = await getFreshAccessToken({ forceRefresh: true });
      if (!freshToken) {
        setSyncStatus('error');
        return;
      }
      provider.params = { ...provider.params, token: freshToken };
      provider.connect();
    } catch {
      setSyncStatus('error');
    }
  }, []);

  const disconnect = useCallback(() => {
    hasSyncedOnceRef.current = false;
    destroyBindingSafe();
    if (metaCleanupRef.current) {
      metaCleanupRef.current();
    }
    if (providerRef.current) {
      const provider = providerRef.current;
      providerRef.current = null;
      provider.destroy();
    }
    if (ydocRef.current) {
      const doc = ydocRef.current;
      ydocRef.current = null;
      doc.destroy();
    }
    setSyncStatus('disconnected');
  }, [destroyBindingSafe]);

  return {
    syncStatus,
    isInitialSynced,
    isSessionCompleted,
    activeEditorsCount,
    sharedLanguage,
    setSharedLanguage,
    attachBinding,
    getCurrentCode,
    reconnect,
    disconnect,
  };
}
