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
import { RateLimiter, validateUsername } from './server/moderation.ts';
import { verifyFirebaseIdToken, VerifiedUser } from './server/authVerify.ts';
import {
  sharedTeamRegistry,
  TeamRegistryError,
} from './server/teamRegistry.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const teamActionLimiter = new RateLimiter(18, 2);

async function requireAuthUser(
  req: express.Request,
  res: express.Response
): Promise<VerifiedUser | null> {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return null;
  }
  try {
    return await verifyFirebaseIdToken(match[1].trim());
  } catch {
    res.status(401).json({ error: 'Your sign-in session expired. Please sign in again.' });
    return null;
  }
}

function sendTeamError(res: express.Response, err: unknown) {
  if (err instanceof TeamRegistryError) {
    res.status(err.httpStatus).json({ error: err.message, code: err.code });
    return;
  }
  console.error('[Team API] Unexpected error:', err);
  res.status(500).json({ error: 'Team service error. Please try again.' });
}

function resolveUsername(raw: unknown, uid: string): string {
  const check = validateUsername(raw);
  return check.valid && typeof raw === 'string' ? raw.trim() : `Player_${uid.slice(0, 5)}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Scoped CORS policy — allow same-origin, AI Studio previews, and Capacitor Android origin
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (process.env.APP_URL && origin === process.env.APP_URL.replace(/\/+$/, '')) {
          return callback(null, true);
        }
        try {
          const parsed = new URL(origin);
          if (parsed.protocol === 'capacitor:' && parsed.hostname === 'localhost') {
            return callback(null, true);
          }
          if (
            (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
            (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
          ) {
            return callback(null, true);
          }
          if (
            parsed.protocol === 'https:' &&
            (parsed.hostname.endsWith('.run.app') ||
              parsed.hostname.endsWith('.web.app') ||
              parsed.hostname.endsWith('.firebaseapp.com'))
          ) {
            return callback(null, true);
          }
        } catch {
          return callback(null, false);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  // Preserve window.opener for Firebase signInWithPopup OAuth callbacks on desktop & Android Chrome
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api') && !req.path.startsWith('/matchmake')) {
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'blockverse-multiplayer',
      timestamp: Date.now(),
      publicServers: PUBLIC_SERVERS.length,
      activeTeams: sharedTeamRegistry.getStats().activeTeams,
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

  // Authenticated Team Code System endpoints (server-authoritative atomic uniqueness & max 20 cap)
  app.get('/api/teams/me', async (req, res) => {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    res.json({ team: sharedTeamRegistry.getTeamForUser(user.uid) });
  });

  app.post('/api/teams', async (req, res) => {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    if (!teamActionLimiter.allow(user.uid)) {
      res.status(429).json({ error: 'Too many team requests. Please wait a moment.' });
      return;
    }
    try {
      const body = req.body || {};
      const team = sharedTeamRegistry.createTeam({
        creatorUid: user.uid,
        creatorUsername: resolveUsername(body.username, user.uid),
        destinationKind: body.destinationKind === 'public' ? 'public' : 'private',
        worldId: String(body.worldId || ''),
        worldName: typeof body.worldName === 'string' ? body.worldName : undefined,
        seed: body.seed,
        gameMode: body.gameMode === 'creative' ? 'creative' : 'survival',
        pvpEnabled: Boolean(body.pvpEnabled),
        difficulty: body.difficulty,
        maxPlayers: body.maxPlayers,
        ownerUid: typeof body.ownerUid === 'string' ? body.ownerUid : user.uid,
        moderatorUids: Array.isArray(body.moderatorUids) ? body.moderatorUids : undefined,
        bannedUids: Array.isArray(body.bannedUids) ? body.bannedUids : undefined,
      });
      res.status(201).json({ team });
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.post('/api/teams/join', async (req, res) => {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    if (!teamActionLimiter.allow(user.uid)) {
      res.status(429).json({ error: 'Too many join attempts. Please wait a moment.' });
      return;
    }
    try {
      const body = req.body || {};
      const result = sharedTeamRegistry.joinTeamByCode({
        uid: user.uid,
        username: resolveUsername(body.username, user.uid),
        code: body.code,
      });
      res.json(result);
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.post('/api/teams/:teamId/leave', async (req, res) => {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    try {
      const result = sharedTeamRegistry.leaveTeam(String(req.params.teamId || ''), user.uid);
      res.json(result);
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.post('/api/teams/:teamId/kick', async (req, res) => {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    try {
      const targetUid = String(req.body?.targetUid || '');
      const team = sharedTeamRegistry.kickMember(
        String(req.params.teamId || ''),
        user.uid,
        targetUid
      );
      res.json({ team });
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.post('/api/teams/:teamId/transfer', async (req, res) => {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    try {
      const targetUid = String(req.body?.targetUid || '');
      const team = sharedTeamRegistry.transferLeadership(
        String(req.params.teamId || ''),
        user.uid,
        targetUid
      );
      res.json({ team });
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.post('/api/teams/:teamId/close', async (req, res) => {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    try {
      sharedTeamRegistry.closeTeam(String(req.params.teamId || ''), user.uid);
      res.json({ closed: true });
    } catch (err) {
      sendTeamError(res, err);
    }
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
