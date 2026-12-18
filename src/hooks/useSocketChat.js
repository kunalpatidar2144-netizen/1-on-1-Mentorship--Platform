import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { apiRequest, getAccessToken, getApiBaseUrl } from '@/lib/api.js';

function mergeMessagesIdempotent(existing, incomingList) {
  if (!Array.isArray(incomingList) || incomingList.length === 0) return existing;

  const byId = new Map();
  for (const msg of existing) {
    if (msg?.id) byId.set(msg.id, msg);
  }

  let changed = false;
  for (const msg of incomingList) {
    if (!msg?.id) continue;
    const prev = byId.get(msg.id);
    if (!prev) {
      changed = true;
      byId.set(msg.id, msg);
    } else {
      byId.set(msg.id, { ...prev, ...msg });
    }
  }

  if (!changed && existing.length === byId.size) return existing;

  return Array.from(byId.values()).sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

export function useSocketChat({
  sessionId,
  userId,
  onLanguageChanged,
  onStatusChanged,
  onSessionUpdated,
}) {
  const [socket, setSocket] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [participants, setParticipants] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [typingUser, setTypingUser] = useState(null);

  const callbacksRef = useRef({
    onLanguageChanged,
    onStatusChanged,
    onSessionUpdated,
  });
  callbacksRef.current = {
    onLanguageChanged,
    onStatusChanged,
    onSessionUpdated,
  };

  const typingTimeoutRef = useRef(null);
  const joinRetryTimerRef = useRef(null);
  const socketInstanceRef = useRef(null);
  const roomJoinedRef = useRef(false);
  const hasConnectedOnceRef = useRef(false);

  const addMessageIdempotent = useCallback((incoming) => {
    if (!incoming?.id) return;
    setMessages((prev) => mergeMessagesIdempotent(prev, [incoming]));
  }, []);

  const syncHistory = useCallback(async ({ silent = false, isActive = () => true } = {}) => {
    if (!sessionId) return;
    if (!silent) setLoadingHistory(true);

    try {
      const res = await apiRequest(`/api/sessions/${sessionId}/messages`);
      if (isActive() && Array.isArray(res?.messages)) {
        setMessages((prev) => mergeMessagesIdempotent(prev, res.messages));
      }
    } catch (err) {
      console.error('Failed to load chat history:', err);
    } finally {
      if (!silent && isActive()) {
        setLoadingHistory(false);
      }
    }
  }, [sessionId]);

  // Reset state cleanly and load persisted chat messages when entering or switching session/user
  useEffect(() => {
    if (!sessionId) {
      setMessages([]);
      setParticipants([]);
      setTypingUser(null);
      setLoadingHistory(false);
      return undefined;
    }

    let active = true;
    setMessages([]);
    setParticipants([]);
    setTypingUser(null);
    hasConnectedOnceRef.current = false;

    syncHistory({ silent: false, isActive: () => active });

    return () => {
      active = false;
    };
  }, [sessionId, userId, syncHistory]);

  useEffect(() => {
    if (!sessionId) return undefined;
    let disposed = false;
    let socketInstance = null;
    roomJoinedRef.current = false;

    const clearJoinRetry = () => {
      if (joinRetryTimerRef.current) {
        clearTimeout(joinRetryTimerRef.current);
        joinRetryTimerRef.current = null;
      }
    };

    const joinRoom = (attempt = 0) => {
      if (disposed || !socketInstance || !socketInstance.connected) return;
      clearJoinRetry();

      socketInstance.emit('session:join', { sessionId }, (res) => {
        if (disposed || !socketInstance?.connected) return;

        if (res?.ok) {
          roomJoinedRef.current = true;
          setSocketConnected(true);
          if (Array.isArray(res.participants)) {
            setParticipants(res.participants);
          }
          if (res.status === 'completed') {
            callbacksRef.current.onStatusChanged?.({
              status: 'completed',
              ended_at: res.ended_at || null,
            });
          }

          if (hasConnectedOnceRef.current) {
            syncHistory({ silent: true, isActive: () => !disposed });
          } else {
            hasConnectedOnceRef.current = true;
          }
          return;
        }

        roomJoinedRef.current = false;
        setSocketConnected(false);
        if (res?.error) {
          console.warn('Socket session:join failed:', res.error);
        }

        if (attempt < 4 && !disposed && socketInstance?.connected) {
          joinRetryTimerRef.current = setTimeout(() => {
            joinRoom(attempt + 1);
          }, 1000 * (attempt + 1));
        }
      });
    };

    async function initSocket() {
      const initialToken = await getAccessToken();
      if (disposed || !initialToken) {
        if (!disposed) setSocketConnected(false);
        return;
      }

      const apiBaseUrl = getApiBaseUrl();
      const socketOptions = {
        path: '/socket.io',
        auth: async (cb) => {
          try {
            const freshToken = await getAccessToken();
            cb({ token: freshToken || '' });
          } catch {
            cb({ token: '' });
          }
        },
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      };

      socketInstance = apiBaseUrl ? io(apiBaseUrl, socketOptions) : io(socketOptions);

      socketInstanceRef.current = socketInstance;
      setSocket(socketInstance);

      socketInstance.on('connect', () => {
        if (disposed) return;
        roomJoinedRef.current = false;
        joinRoom(0);
      });

      socketInstance.on('disconnect', () => {
        if (disposed) return;
        roomJoinedRef.current = false;
        clearJoinRetry();
        setSocketConnected(false);
      });

      socketInstance.on('connect_error', (err) => {
        if (disposed) return;
        roomJoinedRef.current = false;
        clearJoinRetry();
        setSocketConnected(false);
        console.warn('Socket connect_error:', err?.message || 'Unable to connect');
      });

      socketInstance.on('session:participants', ({ participants: list }) => {
        if (!disposed && Array.isArray(list)) {
          setParticipants(list);
        }
      });

      socketInstance.on('chat:message', ({ message }) => {
        if (!disposed) {
          addMessageIdempotent(message);
        }
      });

      socketInstance.on('chat:typing', ({ fullName, isTyping }) => {
        if (disposed) return;
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        if (isTyping) {
          setTypingUser(fullName);
          typingTimeoutRef.current = setTimeout(() => setTypingUser(null), 2500);
        } else {
          setTypingUser(null);
        }
      });

      socketInstance.on('session:language-changed', (payload) => {
        callbacksRef.current.onLanguageChanged?.(payload);
      });

      socketInstance.on('session:status-changed', (payload) => {
        callbacksRef.current.onStatusChanged?.(payload);
      });

      socketInstance.on('session:updated', (payload) => {
        callbacksRef.current.onSessionUpdated?.(payload);
      });
    }

    initSocket();

    return () => {
      disposed = true;
      roomJoinedRef.current = false;
      clearJoinRetry();
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (socketInstance) {
        socketInstance.removeAllListeners();
        socketInstance.disconnect();
      }
      if (socketInstanceRef.current === socketInstance) {
        socketInstanceRef.current = null;
      }
      setSocket(null);
      setSocketConnected(false);
    };
  }, [sessionId, userId, addMessageIdempotent, syncHistory]);

  const sendViaHttp = useCallback(
    async (trimmed) => {
      const res = await apiRequest(`/api/sessions/${sessionId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: trimmed }),
      });
      if (res?.message) {
        addMessageIdempotent(res.message);
      }
      return res?.message;
    },
    [sessionId, addMessageIdempotent]
  );

  const sendMessage = useCallback(
    (content) => {
      return new Promise((resolve, reject) => {
        const trimmed = String(content || '').trim();
        if (!trimmed) {
          reject(new Error('Message cannot be empty.'));
          return;
        }
        if (!sessionId) {
          reject(new Error('No active session available.'));
          return;
        }

        if (!socket || !socket.connected || !roomJoinedRef.current) {
          sendViaHttp(trimmed).then(resolve).catch(reject);
          return;
        }

        socket.timeout(6000).emit('chat:send', { sessionId, content: trimmed }, (err, ack) => {
          if (err || ack?.error === 'Not joined to this session room.') {
            if (ack?.error === 'Not joined to this session room.' && socket.connected) {
              roomJoinedRef.current = false;
              socket.emit('session:join', { sessionId }, (joinRes) => {
                if (joinRes?.ok) {
                  roomJoinedRef.current = true;
                  setSocketConnected(true);
                  if (Array.isArray(joinRes.participants)) {
                    setParticipants(joinRes.participants);
                  }
                }
              });
            }
            sendViaHttp(trimmed).then(resolve).catch(reject);
            return;
          }

          if (ack?.error) {
            reject(new Error(ack.error));
          } else {
            if (ack?.message) addMessageIdempotent(ack.message);
            resolve(ack?.message);
          }
        });
      });
    },
    [socket, sessionId, addMessageIdempotent, sendViaHttp]
  );

  const emitTyping = useCallback(
    (isTyping) => {
      if (socket?.connected && roomJoinedRef.current && sessionId) {
        socket.emit('chat:typing', { sessionId, isTyping });
      }
    },
    [socket, sessionId]
  );

  const disconnectSocket = useCallback(() => {
    roomJoinedRef.current = false;
    if (joinRetryTimerRef.current) {
      clearTimeout(joinRetryTimerRef.current);
      joinRetryTimerRef.current = null;
    }
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (socketInstanceRef.current) {
      socketInstanceRef.current.removeAllListeners();
      socketInstanceRef.current.disconnect();
      socketInstanceRef.current = null;
    }
    setSocket(null);
    setSocketConnected(false);
  }, []);

  return {
    socket,
    socketConnected,
    participants,
    messages,
    loadingHistory,
    typingUser,
    sendMessage,
    emitTyping,
    disconnectSocket,
  };
}
