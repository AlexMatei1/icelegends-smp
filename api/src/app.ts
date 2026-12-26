import fs from 'fs';
import path from 'path';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { rcon } from './services/rcon';
import authRoutes from './modules/auth.routes';
import marketRoutes from './modules/market.routes';
import rpgRoutes from './modules/rpg.routes';
import communityRoutes from './modules/community.routes';
import adminRoutes from './modules/admin.routes';
import bridgeRoutes from './modules/bridge.routes';

export function createApp() {
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(','),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '150kb' }));
  app.use(cookieParser());

  // Health & Live Status
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'icelegends-api',
      version: '3.0.0',
      rconConnected: rcon.isConnected(),
      ts: Date.now(),
    });
  });

  // Modular API routes
  app.use('/api', authRoutes);
  app.use('/api', marketRoutes);
  app.use('/api', rpgRoutes);
  app.use('/api', communityRoutes);
  app.use('/api', adminRoutes);
  app.use('/api', bridgeRoutes);

  // Serve built React Web Panel if present
  const webDist = path.resolve(env.webDistPath);
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ws/')) {
        next();
        return;
      }
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  // Centralized error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[api] Unhandled error:', err);
    res.status(500).json({ error: 'Eroare internă de server.' });
  });

  return app;
}
