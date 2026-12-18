import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, matchMaker } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import firebaseConfig from '../../../firebase-applet-config.json' with { type: 'json' };
import {
  AppError,
  createLogger,
  type HealthCheckResponse,
  type LogLevel,
  type MatchListingInfo,
} from '../../../packages/shared/src/index.ts';
import { HealthCheckRoom } from './rooms/HealthCheckRoom.ts';
import { KotaMatchRoom } from './rooms/KotaMatchRoom.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../..');

const logLevel = (process.env.LOG_LEVEL as LogLevel | undefined) ?? 'info';
const log = createLogger('game-server', logLevel);

export async function startGameServer(): Promise<void> {
  const port = Number(process.env.PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer();

  const gameServer = new Server({
    greet: false,
    transport: new WebSocketTransport({
      server: httpServer,
      pingInterval: 5000,
      pingMaxRetries: 3,
    }),
    express: async (app: express.Application) => {
      app.use(express.json({ limit: '64kb' }));

      app.get('/api/health', async (_req: Request, res: Response, next: NextFunction) => {
        try {
          const [healthRooms, matchRooms] = await Promise.all([
            matchMaker.query({ name: 'kota_health' }),
            matchMaker.query({ name: 'kota_match' }),
          ]);
          const allRooms = [...healthRooms, ...matchRooms];
          const activePlayers = allRooms.reduce((sum, r) => sum + (r.clients || 0), 0);

          const payload: HealthCheckResponse = {
            status: 'ok',
            service: 'kota-game-server',
            version: '0.1.0',
            environment: isProduction ? 'production' : 'development',
            uptimeSeconds: Math.round(process.uptime()),
            colyseus: {
              transport: 'ws',
              activeRooms: allRooms.length,
              activePlayers,
            },
            database: {
              provider: 'firestore',
              configured: Boolean(firebaseConfig.projectId && firebaseConfig.firestoreDatabaseId),
            },
            timestamp: new Date().toISOString(),
          };

          res.status(200).json(payload);
        } catch (error) {
          next(error);
        }
      });

      app.get('/api/matches', async (_req: Request, res: Response, next: NextFunction) => {
        try {
          const rooms = await matchMaker.query({ name: 'kota_match' });
          const listings: MatchListingInfo[] = rooms.map((room) => {
            const meta = (room.metadata ?? {}) as Partial<MatchListingInfo>;
            return {
              roomId: room.roomId,
              matchId: meta.matchId ?? `KOTA-${room.roomId.toUpperCase()}`,
              phase: meta.phase ?? 'waiting',
              clients: room.clients ?? 0,
              maxClients: room.maxClients ?? 50,
              minPlayers: meta.minPlayers ?? 30,
              allowSmallLobby: Boolean(meta.allowSmallLobby),
              matchTimeRemaining: meta.matchTimeRemaining ?? 1800,
            };
          });
          res.status(200).json({ matches: listings });
        } catch (error) {
          next(error);
        }
      });

      app.use('/api/*', (_req: Request, _res: Response, next: NextFunction) => {
        next(new AppError('API route not found', 404, 'NOT_FOUND'));
      });

      if (!isProduction) {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
          root: ROOT_DIR,
          server: { middlewareMode: true, hmr: false },
          appType: 'spa',
        });
        app.use(vite.middlewares);
      } else {
        const distDir = path.join(ROOT_DIR, 'dist');
        app.use(express.static(distDir));
        app.get('*', (_req: Request, res: Response) => {
          res.sendFile(path.join(distDir, 'index.html'));
        });
      }

      // Express global error middleware
      app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
        if (err instanceof AppError) {
          log.warn('Handled application error', {
            code: err.code,
            statusCode: err.statusCode,
            message: err.message,
          });
          res.status(err.statusCode).json({ error: err.message, code: err.code });
          return;
        }
        const message = err instanceof Error ? err.message : 'Unexpected server error';
        log.error('Unhandled server route error', { message });
        res.status(500).json({
          error: isProduction ? 'Internal server error' : message,
          code: 'INTERNAL_ERROR',
        });
      });
    },
  });

  gameServer.define('kota_health', HealthCheckRoom);
  gameServer.define('kota_match', KotaMatchRoom);

  await gameServer.listen(port, '0.0.0.0');
  log.info('Kota game server started', {
    port,
    mode: isProduction ? 'production' : 'development',
  });
}

process.on('unhandledRejection', (reason) => {
  log.error('Unhandled promise rejection', {
    reason: reason instanceof Error ? reason.message : String(reason),
  });
});

process.on('uncaughtException', (error) => {
  log.error('Uncaught exception', { message: error.message });
  process.exit(1);
});
