import express from 'express';
import http from 'http';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { LobbyPresenceRoom } from './server/rooms/LobbyPresenceRoom.ts';
import {
  PrivateWorldRoom,
  PublicServerRoom,
  getActiveWorldPlayerCount,
} from './server/rooms/WorldRoom.ts';
import { PUBLIC_SERVERS } from './server/publicServersConfig.ts';
import { validateUsername } from './server/moderation.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Scoped CORS policy — allow same-origin, AI Studio previews, and Capacitor Android origin
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          origin.startsWith('http://localhost') ||
          origin.startsWith('http://127.0.0.1') ||
          origin.startsWith('https://localhost') ||
          origin.startsWith('capacitor://') ||
          origin.endsWith('.run.app') ||
          origin.endsWith('.web.app') ||
          origin.endsWith('.firebaseapp.com') ||
          (process.env.APP_URL && origin === process.env.APP_URL)
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'blockverse-multiplayer',
      timestamp: Date.now(),
      publicServers: PUBLIC_SERVERS.length,
    });
  });

  // Live public server directory with real active player counts
  app.get('/api/servers', (_req, res) => {
    const servers = PUBLIC_SERVERS.map((s) => {
      const onlineCount = getActiveWorldPlayerCount(s.id);
      return {
        ...s,
        onlinePlayers: onlineCount,
        status: onlineCount >= s.maxPlayers ? 'full' : 'online',
      };
    });
    res.json({ servers, updatedAt: Date.now() });
  });

  // Server-side username policy check (mirrors Firestore rules + impersonation guard)
  app.post('/api/validate-username', (req, res) => {
    const result = validateUsername(req.body?.username);
    res.json(result);
  });

  const httpServer = http.createServer(app);

  // Colyseus real-time WebSocket game server on the same port (3000)
  const gameServer = new Server({
    transport: new WebSocketTransport({
      server: httpServer,
      pingInterval: 10000,
      pingMaxRetries: 3,
    }),
  });

  gameServer.define('lobby_presence', LobbyPresenceRoom);
  gameServer.define('public_server', PublicServerRoom).filterBy(['worldId']);
  gameServer.define('private_world', PrivateWorldRoom).filterBy(['worldId']);

  // Mount Vite middleware in dev, or serve static dist/ in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api') || req.path.startsWith('/matchmake')) {
          return next();
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  await gameServer.listen(PORT, '0.0.0.0');
  console.log(`[BLOCKVERSE Server] Listening on http://0.0.0.0:${PORT} (mode: ${isProduction ? 'production' : 'development'})`);
}

startServer().catch((err) => {
  console.error('[BLOCKVERSE Server] Fatal startup error:', err);
  process.exit(1);
});
