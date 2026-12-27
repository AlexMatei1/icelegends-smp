import { createServer, type Server } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import cors, { type CorsOptions } from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { WebSocket, WebSocketServer } from 'ws';
import { createAuth, resolveJwtSecret } from './auth.js';
import { createDb } from './db.js';
import { RconService, type RconConfig } from './rcon.js';
import { createRouter, type WsEvent } from './routes.js';

export interface CreateAppOptions {
  dbPath?: string;
  jwtSecret?: string;
  rconConfig?: RconConfig;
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

export function createApp(options: CreateAppOptions = {}): AppInstance {
  const db = createDb(options.dbPath ?? process.env.DB_PATH ?? './data/icelegends.sqlite');
  const auth = createAuth(db, options.jwtSecret ?? resolveJwtSecret());
  const rcon = new RconService(
    options.rconConfig ?? {
      host: process.env.RCON_HOST,
      port: process.env.RCON_PORT ? Number(process.env.RCON_PORT) : undefined,
      password: process.env.RCON_PASSWORD,
    },
    () => {
      const row = db.prepare('SELECT COUNT(*) AS count FROM users WHERE online = 1').get() as {
        count: number;
      };
      return row.count;
    },
  );

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: resolveCorsOrigin(), credentials: true }));
  app.use(express.json({ limit: '64kb' }));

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

  app.use('/api', createRouter({ db, auth, rcon, broadcastWs }));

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
