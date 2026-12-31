import { createServer, type Server } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import cors, { type CorsOptions } from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { WebSocket, WebSocketServer } from 'ws';
import {
  createAuth,
  createRateLimiter,
  resolveJwtSecret,
  type RateLimitOptions,
} from './auth.js';
import {
  bootstrapOwnerIfConfigured,
  createDb,
  type BootstrapOwnerConfig,
} from './db.js';
import { createIntegrationRouter, type RawBodyRequest } from './integration.js';
import { RconService, type RconConfig } from './rcon.js';
import { createRouter, type WsEvent } from './routes.js';

export interface CreateAppOptions {
  dbPath?: string;
  jwtSecret?: string;
  rconConfig?: RconConfig;
  integrationSecret?: string | null;
  bootstrapOwner?: BootstrapOwnerConfig;
  rateLimit?: RateLimitOptions;
}

export interface AppInstance {
  app: Express;
  server: Server;
  wss: WebSocketServer;
  db: DatabaseSync;
  rcon: RconService;
  broadcastWs: (event: WsEvent) => void;
  close: () => Promise<void>;
}

function resolveCorsOrigin(): CorsOptions['origin'] {
  const configured = process.env.CORS_ORIGIN?.split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (configured && configured.length > 0) {
    return configured;
  }
  return process.env.NODE_ENV === 'production' ? false : true;
}

function resolveIntegrationSecret(optionSecret?: string | null): string | null {
  if (optionSecret !== undefined) {
    const trimmed = optionSecret?.trim();
    return trimmed ? trimmed : null;
  }
  const envSecret = process.env.ICELEGENDS_CORE_SECRET?.trim();
  return envSecret ? envSecret : null;
}

export function createApp(options: CreateAppOptions = {}): AppInstance {
  const db = createDb(options.dbPath ?? process.env.DB_PATH ?? './data/icelegends.sqlite');
  bootstrapOwnerIfConfigured(db, options.bootstrapOwner);

  const auth = createAuth(db, options.jwtSecret ?? resolveJwtSecret());
  const integrationSecret = resolveIntegrationSecret(options.integrationSecret);

  const rcon = new RconService(
    options.rconConfig ?? {
      host: process.env.RCON_HOST,
      port: process.env.RCON_PORT ? Number(process.env.RCON_PORT) : undefined,
      password: process.env.RCON_PASSWORD,
      allowRaw: process.env.RCON_ALLOW_RAW === 'true',
    },
  );

  const authRateLimiter = createRateLimiter({
    enabled: options.rateLimit?.enabled ?? true,
    windowMs: options.rateLimit?.windowMs ?? 60_000,
    maxRequests: options.rateLimit?.maxRequests ?? 20,
  });

  const linkRateLimiter = createRateLimiter({
    enabled: options.rateLimit?.enabled ?? true,
    windowMs: options.rateLimit?.windowMs ?? 60_000,
    maxRequests: options.rateLimit?.maxRequests ?? 10,
  });

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: resolveCorsOrigin(), credentials: true }));
  app.use(
    express.json({
      limit: '128kb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    }),
  );

  const server = createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    socket.on('error', () => {
      // ignore individual client socket errors
    });
  });

  const broadcastWs = (event: WsEvent): void => {
    const payload = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  };

  app.use(
    '/api/integration/v1',
    createIntegrationRouter({
      db,
      secret: integrationSecret,
      broadcastWs,
    }),
  );

  app.use(
    '/api',
    createRouter({
      db,
      auth,
      rcon,
      broadcastWs,
      integrationSecretConfigured: Boolean(integrationSecret),
      authRateLimiter,
      linkRateLimiter,
    }),
  );

  app.use((req: Request, res: Response) => {
    if (req.path.startsWith('/api')) {
      res.status(404).json({ error: 'Ruta solicitată nu există.' });
      return;
    }
    res.status(404).json({ error: 'Resursa solicitată nu a fost găsită.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400
    ) {
      res.status(400).json({ error: 'Corpul cererii nu este un JSON valid.' });
      return;
    }
    console.error('[api] unhandled error:', err);
    res.status(500).json({ error: 'A apărut o eroare internă a serverului.' });
  });

  const close = async (): Promise<void> => {
    for (const client of wss.clients) {
      client.terminate();
    }
    await new Promise<void>((resolve) => {
      wss.close(() => resolve());
    });
    if (server.listening) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      });
    }
    await rcon.close();
    db.close();
  };

  return { app, server, wss, db, rcon, broadcastWs, close };
}
