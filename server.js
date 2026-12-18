import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import { isSupabaseConfigured } from './src/server/supabaseAdmin.js';
import profilesRouter from './src/server/routes/profiles.js';
import { createSessionsRouter } from './src/server/routes/sessions.js';
import { createMessagesRouter } from './src/server/routes/messages.js';
import webrtcRouter from './src/server/routes/webrtc.js';
import { setupSocketHandlers } from './src/server/socket/socketHandler.js';
import { setupYjsWebSocketServer } from './src/server/yjs/yjsServer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const LOCAL_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

function normalizeOrigin(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

function buildAllowedOriginsSet() {
  const configured = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  const appOrigin = normalizeOrigin(process.env.APP_URL || '');
  const defaults = isProduction
    ? ['http://localhost:3000', 'http://localhost:5173']
    : LOCAL_DEV_ORIGINS;

  const set = new Set([...configured, ...defaults]);
  if (appOrigin) {
    set.add(appOrigin);
  }
  return set;
}

const allowedOrigins = buildAllowedOriginsSet();

function isOriginAllowed(origin, req) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (allowedOrigins.has(normalized)) return true;

  const host = req?.get?.('host');
  if (host) {
    const sameOrigin = `${req.protocol}://${host}`;
    if (normalized === sameOrigin) return true;
  }
  return false;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      if (!isOriginAllowed(origin, req)) {
        if (req.method === 'OPTIONS' || req.path.startsWith('/api/')) {
          return res.status(403).json({ error: 'CORS origin not allowed.' });
        }
        return next();
      }
      const normalized = normalizeOrigin(origin);
      res.setHeader('Access-Control-Allow-Origin', normalized);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }

    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  // Socket.IO for real-time chat, room presence, and WebRTC signaling
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    destroyUpgrade: false,
    cors: {
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        const normalized = normalizeOrigin(origin);
        if (normalized && allowedOrigins.has(normalized)) {
          return callback(null, true);
        }
        return callback(new Error('CORS origin not allowed'), false);
      },
      methods: ['GET', 'POST'],
      allowedHeaders: ['Authorization', 'Content-Type'],
      credentials: true,
    },
  });

  setupSocketHandlers(io);

  // Yjs WebSocket server for CRDT collaborative code editing
  const yjsServer = setupYjsWebSocketServer();

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    if (reqUrl.startsWith('/socket.io')) {
      return;
    }
    if (reqUrl.startsWith('/yjs')) {
      yjsServer.handleUpgrade(request, socket, head);
      return;
    }
    socket.destroy();
  });

  // Health & config status endpoint (never exposes secrets)
  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      supabaseConfigured: isSupabaseConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  // Protected API Routes
  app.use('/api/profiles', profilesRouter);
  app.use('/api/sessions', createSessionsRouter(io));
  app.use('/api/sessions', createMessagesRouter(io));
  app.use('/api/webrtc', webrtcRouter);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? { server: httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');

    if (fs.existsSync(distIndexPath)) {
      app.use(express.static(distDir));
      app.get('*', (req, res) => {
        res.sendFile(distIndexPath);
      });
    } else {
      app.get('/', (req, res) => {
        res.json({
          ok: true,
          service: '1-on-1 Mentorship Platform Backend',
          mode: 'api-only',
          supabaseConfigured: isSupabaseConfigured,
          endpoints: {
            health: '/api/health',
            socketio: '/socket.io',
            yjs: '/yjs',
          },
        });
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
