import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api.js';

const CACHE_TTL_MS = 15_000;

let cachedSessions = null;
let cachedUserId = null;
let cacheTimestamp = 0;
let inFlightPromise = null;
let inFlightUserId = null;

export function invalidateSessionsCache() {
  cachedSessions = null;
  cacheTimestamp = 0;
}

export function upsertSessionInCache(updatedSession) {
  if (!updatedSession?.id || !Array.isArray(cachedSessions)) return;
  const exists = cachedSessions.some((s) => s.id === updatedSession.id);
  cachedSessions = exists
    ? cachedSessions.map((s) => (s.id === updatedSession.id ? updatedSession : s))
    : [updatedSession, ...cachedSessions];
}

export function removeSessionFromCache(sessionId) {
  if (!sessionId || !Array.isArray(cachedSessions)) return;
  cachedSessions = cachedSessions.filter((s) => s.id !== sessionId);
}

export function clearSessionsCache() {
  cachedSessions = null;
  cachedUserId = null;
  cacheTimestamp = 0;
  inFlightPromise = null;
  inFlightUserId = null;
}

async function fetchSessionsDeduplicated(userId, { force = false } = {}) {
  if (inFlightPromise && inFlightUserId === userId && !force) {
    return inFlightPromise;
  }

  const promise = apiRequest('/api/sessions')
    .then((data) => {
      const list = data.sessions || [];
      cachedSessions = list;
      cachedUserId = userId;
      cacheTimestamp = Date.now();
      return list;
    })
    .finally(() => {
      if (inFlightPromise === promise) {
        inFlightPromise = null;
        inFlightUserId = null;
      }
    });

  inFlightPromise = promise;
  inFlightUserId = userId;
  return promise;
}

export function useDashboardSessions({ userId, isConfigured }) {
  const hasUserCache = Boolean(
    userId && cachedUserId === userId && Array.isArray(cachedSessions)
  );

  const [sessions, setSessions] = useState(() => (hasUserCache ? cachedSessions : []));
  const [loading, setLoading] = useState(() => Boolean(isConfigured && !hasUserCache));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadSessions = useCallback(
    async ({ force = false, silent = false } = {}) => {
      if (!isConfigured || !userId) {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
        return;
      }

      const sameUserCache = cachedUserId === userId && Array.isArray(cachedSessions);
      const isFresh = sameUserCache && Date.now() - cacheTimestamp < CACHE_TTL_MS;

      if (!force && isFresh) {
        if (mountedRef.current) {
          setSessions((prev) => (prev === cachedSessions ? prev : cachedSessions));
          setLoading(false);
          setError((prev) => (prev ? '' : prev));
        }
        return;
      }

      const seq = ++requestSeqRef.current;

      if (mountedRef.current) {
        setError((prev) => (prev ? '' : prev));
        if (sameUserCache || silent) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
      }

      try {
        const list = await fetchSessionsDeduplicated(userId, { force });
        if (!mountedRef.current || requestSeqRef.current !== seq) return;
        setSessions(list);
      } catch (err) {
        if (!mountedRef.current || requestSeqRef.current !== seq) return;
        setError(err.message || 'Failed to load sessions.');
      } finally {
        if (mountedRef.current && requestSeqRef.current === seq) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isConfigured, userId]
  );

  useEffect(() => {
    if (!userId) {
      clearSessionsCache();
      setSessions([]);
      setLoading(false);
      setRefreshing(false);
      setError('');
      return;
    }

    const sameUserCache = cachedUserId === userId && Array.isArray(cachedSessions);
    if (sameUserCache) {
      setSessions((prev) => (prev === cachedSessions ? prev : cachedSessions));
      setLoading(false);
      const isStale = Date.now() - cacheTimestamp >= CACHE_TTL_MS;
      if (isStale) {
        loadSessions({ silent: true });
      }
    } else {
      setSessions([]);
      setError('');
      loadSessions();
    }
  }, [userId, loadSessions]);

  const updateSession = useCallback(
    (updatedSession) => {
      if (!updatedSession?.id) return;
      if (cachedUserId === userId) {
        upsertSessionInCache(updatedSession);
      }
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === updatedSession.id);
        return exists
          ? prev.map((s) => (s.id === updatedSession.id ? updatedSession : s))
          : [updatedSession, ...prev];
      });
    },
    [userId]
  );

  const removeSession = useCallback(
    (sessionId) => {
      if (!sessionId) return;
      if (cachedUserId === userId) {
        removeSessionFromCache(sessionId);
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    },
    [userId]
  );

  const refresh = useCallback(() => {
    return loadSessions({ force: true });
  }, [loadSessions]);

  return {
    sessions,
    loading,
    refreshing,
    error,
    refresh,
    updateSession,
    removeSession,
  };
}
