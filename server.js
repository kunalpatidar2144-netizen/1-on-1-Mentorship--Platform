import 'dotenv/config';
import express from 'express';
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

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Socket.IO for real-time chat, room presence, and WebRTC signaling
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    destroyUpgrade: false,
    cors: {
      origin: true,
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
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
