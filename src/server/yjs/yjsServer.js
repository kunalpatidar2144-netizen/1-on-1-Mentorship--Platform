import { WebSocketServer } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import {
  getStarterCode,
  isSupabaseConfigured,
  supabaseAdmin,
  verifySupabaseToken,
} from '../supabaseAdmin.js';
import { isSupportedEditorLanguage, normalizeEditorLanguage } from '../../lib/editorLanguages.js';

const messageSync = 0;
const messageAwareness = 1;
const messageQueryAwareness = 3;

const docs = new Map();

function encodeMessage(writeFn) {
  const encoder = encoding.createEncoder();
  writeFn(encoder);
  return encoding.toUint8Array(encoder);
}

export function extractLanguageFromYjsState(base64State) {
  if (!base64State || typeof base64State !== 'string') return null;
  const tempDoc = new Y.Doc();
  try {
    const buf = Buffer.from(base64State, 'base64');
    if (buf.length === 0) return null;
    Y.applyUpdate(tempDoc, new Uint8Array(buf));
    const lang = tempDoc.getMap('sessionMeta').get('language');
    return typeof lang === 'string' && isSupportedEditorLanguage(lang) ? lang : null;
  } catch {
    return null;
  } finally {
    tempDoc.destroy();
  }
}

async function fetchSessionDocumentRow(documentKey, attempts = 2) {
  let lastError = null;
  for (let i = 0; i < attempts; i += 1) {
    const { data, error } = await supabaseAdmin
      .from('session_documents')
      .select('yjs_state, plain_text, language')
      .eq('document_key', documentKey)
      .maybeSingle();

    if (!error) {
      return data || null;
    }
    lastError = error;
    if (i < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw new Error(`Database read failed for session document: ${lastError?.message || 'Unknown error'}`);
}

class SharedRoomDoc {
  constructor(documentKey, sessionId, initialLanguage, isCompleted = false) {
    this.documentKey = documentKey;
    this.sessionId = sessionId;
    this.language = normalizeEditorLanguage(initialLanguage, 'javascript');
    this.isCompleted = Boolean(isCompleted);
    this.ydoc = new Y.Doc();
    this.awareness = new awarenessProtocol.Awareness(this.ydoc);
    this.conns = new Map(); // ws -> Set<clientID>
    this.pendingAcquires = 0;
    this.saveTimer = null;
    this.persistPromise = null;
    this.persistPending = false;
    this.lastStatusCheckAt = Date.now();
    this.statusCheckPromise = null;
    this.loaded = false;
    this.loadPromise = null;

    this.awareness.on('update', ({ added, updated, removed }, origin) => {
      const changedClients = added.concat(updated, removed);
      if (origin && this.conns.has(origin)) {
        const controlled = this.conns.get(origin);
        added.forEach((id) => controlled.add(id));
        removed.forEach((id) => controlled.delete(id));
      }

      const payload = encodeMessage((encoder) => {
        encoding.writeVarUint(encoder, messageAwareness);
        encoding.writeVarUint8Array(
          encoder,
          awarenessProtocol.encodeAwarenessUpdate(this.awareness, changedClients)
        );
      });

      this.broadcast(payload, origin);
    });

    this.ydoc.on('update', (update, origin) => {
      const yMeta = this.ydoc.getMap('sessionMeta');
      const metaLang = yMeta.get('language');
      if (typeof metaLang === 'string' && isSupportedEditorLanguage(metaLang)) {
        this.language = metaLang;
      }

      const payload = encodeMessage((encoder) => {
        encoding.writeVarUint(encoder, messageSync);
        syncProtocol.writeUpdate(encoder, update);
      });
      this.broadcast(payload, origin);

      if (this.loaded && !this.isCompleted) {
        this.scheduleSave();
      }
    });
  }

  async ensureLoaded() {
    if (this.loaded) return;
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = (async () => {
      if (!supabaseAdmin) {
        throw new Error('Supabase admin client is not configured');
      }

      const docRow = await fetchSessionDocumentRow(this.documentKey, 2);

      if (docRow?.yjs_state) {
        const updateBuf = Buffer.from(docRow.yjs_state, 'base64');
        if (updateBuf.length > 0) {
          Y.applyUpdate(this.ydoc, new Uint8Array(updateBuf), 'db-init');
        }
        const metaLang = this.ydoc.getMap('sessionMeta').get('language');
        if (typeof metaLang === 'string' && isSupportedEditorLanguage(metaLang)) {
          this.language = metaLang;
        } else if (docRow.language && isSupportedEditorLanguage(docRow.language)) {
          this.language = docRow.language;
        }
      }

      const yMeta = this.ydoc.getMap('sessionMeta');
      const existingMetaLang = yMeta.get('language');
      if (typeof existingMetaLang === 'string' && isSupportedEditorLanguage(existingMetaLang)) {
        this.language = existingMetaLang;
      } else {
        this.ydoc.transact(() => {
          yMeta.set('language', this.language);
        }, 'db-init');
      }

      if (this.isCompleted && yMeta.get('status') !== 'completed') {
        this.ydoc.transact(() => {
          yMeta.set('status', 'completed');
        }, 'db-init');
      }

      const ytext = this.ydoc.getText('monaco');
      if (ytext.length === 0) {
        if (docRow?.plain_text) {
          this.ydoc.transact(() => {
            ytext.insert(0, docRow.plain_text);
          }, 'db-init');
        } else if (!docRow?.yjs_state) {
          this.ydoc.transact(() => {
            ytext.insert(0, getStarterCode(this.language));
          }, 'db-init');
        }
      }

      this.loaded = true;
    })().catch((err) => {
      this.loadPromise = null;
      this.loaded = false;
      throw err;
    });

    return this.loadPromise;
  }

  async refreshCompletionStatus(force = false) {
    if (this.isCompleted) return true;
    if (!supabaseAdmin) return false;

    const now = Date.now();
    if (!force && now - this.lastStatusCheckAt < 2000) {
      return this.isCompleted;
    }

    if (this.statusCheckPromise) {
      return this.statusCheckPromise;
    }

    this.statusCheckPromise = (async () => {
      try {
        const { data, error } = await supabaseAdmin
          .from('sessions')
          .select('status')
          .eq('id', this.sessionId)
          .maybeSingle();

        this.lastStatusCheckAt = Date.now();
        if (!error && data?.status === 'completed') {
          await this.markCompleted();
        }
      } finally {
        this.statusCheckPromise = null;
      }
      return this.isCompleted;
    })();

    return this.statusCheckPromise;
  }

  async markCompleted() {
    if (this.isCompleted) {
      await this.persistNow();
      return;
    }

    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    if (this.loaded) {
      const yMeta = this.ydoc.getMap('sessionMeta');
      if (yMeta.get('status') !== 'completed') {
        this.ydoc.transact(() => {
          yMeta.set('status', 'completed');
        }, 'server-session-end');
      }
      await this.persistNow();
    }

    this.isCompleted = true;
  }

  broadcast(message, excludeConn = null) {
    for (const conn of this.conns.keys()) {
      if (conn !== excludeConn && conn.readyState === 1) {
        conn.send(message);
      }
    }
  }

  scheduleSave() {
    if (!this.loaded || this.isCompleted) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistNow().catch((err) => {
        console.error('Debounced Yjs persistence failed:', err);
      });
    }, 1200);
  }

  async persistNow() {
    if (!supabaseAdmin || !this.loaded) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    if (this.persistPromise) {
      this.persistPending = true;
      return this.persistPromise;
    }

    this.persistPromise = (async () => {
      do {
        this.persistPending = false;
        const encodedState = Buffer.from(Y.encodeStateAsUpdate(this.ydoc)).toString('base64');
        const plainText = this.ydoc.getText('monaco').toString();

        const { error } = await supabaseAdmin.from('session_documents').upsert(
          {
            session_id: this.sessionId,
            document_key: this.documentKey,
            yjs_state: encodedState,
            plain_text: plainText,
          },
          { onConflict: 'session_id' }
        );

        if (error) {
          console.error('Failed to persist session_documents:', error.message);
        }
      } while (this.persistPending);
    })().finally(() => {
      this.persistPromise = null;
    });

    return this.persistPromise;
  }

  destroy() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.awareness.destroy();
    this.ydoc.destroy();
  }
}

export function getLiveDocumentPlainText(documentKey) {
  const room = docs.get(documentKey);
  if (!room || !room.loaded) return null;
  return room.ydoc.getText('monaco').toString();
}

export function getLiveDocumentLanguage(documentKey) {
  const room = docs.get(documentKey);
  if (!room || !room.loaded) return null;
  const metaLang = room.ydoc.getMap('sessionMeta').get('language');
  if (typeof metaLang === 'string' && isSupportedEditorLanguage(metaLang)) {
    return metaLang;
  }
  return room.language || null;
}

export async function setLiveDocumentLanguage(documentKey, nextLanguage) {
  const normalized = normalizeEditorLanguage(nextLanguage, '');
  if (!normalized) return false;
  const room = docs.get(documentKey);
  if (!room) return false;

  await room.ensureLoaded();
  if (room.isCompleted) return false;

  const yMeta = room.ydoc.getMap('sessionMeta');
  if (yMeta.get('language') !== normalized) {
    room.ydoc.transact(() => {
      yMeta.set('language', normalized);
    }, 'server-language');
  }
  room.language = normalized;
  await room.persistNow();
  return true;
}

export async function markLiveDocumentCompleted(documentKey) {
  const room = docs.get(documentKey);
  if (!room) return false;

  if (room.loaded) {
    await room.markCompleted();
    return true;
  }

  room.isCompleted = true;
  return true;
}

async function cleanupRoomIfUnused(documentKey, room) {
  if (room.conns.size > 0 || room.pendingAcquires > 0) {
    return;
  }

  if (room.loaded) {
    try {
      await room.persistNow();
    } catch (err) {
      console.error('Final Yjs flush failed:', err);
    }
  }

  if (
    room.conns.size === 0 &&
    room.pendingAcquires === 0 &&
    docs.get(documentKey) === room
  ) {
    docs.delete(documentKey);
    room.destroy();
  }
}

async function acquireRoomDoc(documentKey, sessionId, language, isCompleted) {
  let room = docs.get(documentKey);
  if (!room) {
    room = new SharedRoomDoc(documentKey, sessionId, language, isCompleted);
    docs.set(documentKey, room);
  }

  room.pendingAcquires += 1;
  try {
    await room.ensureLoaded();
    if (isCompleted && !room.isCompleted) {
      await room.markCompleted();
    }
    return room;
  } catch (err) {
    room.pendingAcquires = Math.max(0, room.pendingAcquires - 1);
    if (
      !room.loaded &&
      room.conns.size === 0 &&
      room.pendingAcquires === 0 &&
      docs.get(documentKey) === room
    ) {
      docs.delete(documentKey);
      room.destroy();
    }
    throw err;
  }
}

export function setupYjsWebSocketServer() {
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', async (ws, request, authContext) => {
    const { documentKey, session } = authContext;
    const initialCompleted = session.status === 'completed';
    let closedBeforeReady = false;
    const onEarlyClose = () => {
      closedBeforeReady = true;
    };
    ws.once('close', onEarlyClose);

    let room;
    try {
      room = await acquireRoomDoc(documentKey, session.id, session.language, initialCompleted);
    } catch (err) {
      ws.off('close', onEarlyClose);
      console.error('Yjs room init error:', err?.message || err);
      if (ws.readyState === 1 || ws.readyState === 0) {
        ws.close(4500, 'Failed to load collaborative document from database');
      }
      return;
    }

    ws.off('close', onEarlyClose);

    if (closedBeforeReady || ws.readyState !== 1) {
      room.pendingAcquires = Math.max(0, room.pendingAcquires - 1);
      await cleanupRoomIfUnused(documentKey, room);
      return;
    }

    if (initialCompleted && !room.isCompleted) {
      await room.markCompleted();
    }

    room.conns.set(ws, new Set());
    room.pendingAcquires = Math.max(0, room.pendingAcquires - 1);

    // Send initial SyncStep1 to client
    const syncStep1 = encodeMessage((encoder) => {
      encoding.writeVarUint(encoder, messageSync);
      syncProtocol.writeSyncStep1(encoder, room.ydoc);
    });
    if (ws.readyState === 1) {
      ws.send(syncStep1);
    }

    // Send current awareness states
    const awarenessStates = room.awareness.getStates();
    if (awarenessStates.size > 0 && ws.readyState === 1) {
      const awarenessPayload = encodeMessage((encoder) => {
        encoding.writeVarUint(encoder, messageAwareness);
        encoding.writeVarUint8Array(
          encoder,
          awarenessProtocol.encodeAwarenessUpdate(
            room.awareness,
            Array.from(awarenessStates.keys())
          )
        );
      });
      ws.send(awarenessPayload);
    }

    ws.on('message', async (data) => {
      try {
        const message = new Uint8Array(data);
        const decoder = decoding.createDecoder(message);
        const messageType = decoding.readVarUint(decoder);

        if (messageType === messageSync) {
          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, messageSync);

          const subType = decoding.peekVarUint(decoder);
          if (subType === syncProtocol.messageYjsSyncStep1) {
            syncProtocol.readSyncMessage(decoder, encoder, room.ydoc, ws);
          } else {
            if (!room.isCompleted) {
              await room.refreshCompletionStatus();
            }

            if (room.isCompleted) {
              // Enforce read-only server-side: ignore mutation and re-sync completed metadata
              const readOnlyNotification = encodeMessage((errEncoder) => {
                encoding.writeVarUint(errEncoder, messageSync);
                syncProtocol.writeSyncStep2(errEncoder, room.ydoc);
              });
              if (ws.readyState === 1) {
                ws.send(readOnlyNotification);
              }
              return;
            }

            syncProtocol.readSyncMessage(decoder, encoder, room.ydoc, ws);
          }

          if (encoding.length(encoder) > 1 && ws.readyState === 1) {
            ws.send(encoding.toUint8Array(encoder));
          }
        } else if (messageType === messageAwareness) {
          awarenessProtocol.applyAwarenessUpdate(
            room.awareness,
            decoding.readVarUint8Array(decoder),
            ws
          );
        } else if (messageType === messageQueryAwareness) {
          const payload = encodeMessage((encoder) => {
            encoding.writeVarUint(encoder, messageAwareness);
            encoding.writeVarUint8Array(
              encoder,
              awarenessProtocol.encodeAwarenessUpdate(
                room.awareness,
                Array.from(room.awareness.getStates().keys())
              )
            );
          });
          if (ws.readyState === 1) {
            ws.send(payload);
          }
        }
      } catch (err) {
        console.error('Yjs message handling error:', err);
      }
    });

    ws.on('close', async () => {
      const controlledIds = room.conns.get(ws);
      room.conns.delete(ws);

      if (controlledIds && controlledIds.size > 0) {
        awarenessProtocol.removeAwarenessStates(
          room.awareness,
          Array.from(controlledIds),
          null
        );
      }

      await cleanupRoomIfUnused(documentKey, room);
    });
  });

  async function handleUpgrade(request, socket, head) {
    if (!isSupabaseConfigured || !supabaseAdmin) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      return;
    }

    try {
      const parsedUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
      const pathParts = parsedUrl.pathname.replace(/^\/yjs\/?/, '').split('/').filter(Boolean);
      const documentKey = decodeURIComponent(pathParts[0] || '');
      const token = parsedUrl.searchParams.get('token') || '';

      if (!documentKey || !token) {
        wss.handleUpgrade(request, socket, head, (ws) => {
          ws.close(4401, 'Authentication and document key required');
        });
        return;
      }

      const user = await verifySupabaseToken(token);
      if (!user) {
        wss.handleUpgrade(request, socket, head, (ws) => {
          ws.close(4401, 'Invalid authentication token');
        });
        return;
      }

      const { data: session, error } = await supabaseAdmin
        .from('sessions')
        .select('id, mentor_id, student_id, status, language, document_key')
        .eq('document_key', documentKey)
        .maybeSingle();

      if (error || !session) {
        wss.handleUpgrade(request, socket, head, (ws) => {
          ws.close(4404, 'Session document not found');
        });
        return;
      }

      if (session.mentor_id !== user.id && session.student_id !== user.id) {
        wss.handleUpgrade(request, socket, head, (ws) => {
          ws.close(4403, 'Unauthorized session access');
        });
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, { user, session, documentKey });
      });
    } catch (err) {
      console.error('Yjs WebSocket upgrade error:', err);
      socket.destroy();
    }
  }

  return { wss, handleUpgrade };
}
