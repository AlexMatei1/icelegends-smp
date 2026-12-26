import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { createRateLimiter } from "./middleware/auth.js";
import { AppError, errorHandler, notFoundHandler } from "./middleware/errors.js";
import adminRoutes from "./modules/admin.routes.js";
import authRoutes from "./modules/auth.routes.js";
import bridgeRoutes from "./modules/bridge.routes.js";
import communityRoutes from "./modules/community.routes.js";
import marketRoutes from "./modules/market.routes.js";
import rpgRoutes from "./modules/rpg.routes.js";

export function createApp(): Express {
  const app = express();

  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser clients (iOS app, Minecraft Skript bridge, health checks)
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.corsOrigins.includes(origin) || env.corsOrigins.includes("*")) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, "FORBIDDEN", "Originea CORS nu este permisă."));
      },
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Bridge-Secret"],
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: "64kb" }));

  const globalRateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 240,
    keyPrefix: "global",
  });
  app.use(globalRateLimiter);

  app.get("/api/health", (_req, res) => {
    res.status(200).json({
      ok: true,
      version: "4.0.0",
      ts: new Date().toISOString(),
    });
  });

  app.use(authRoutes);
  app.use(marketRoutes);
  app.use(rpgRoutes);
  app.use(communityRoutes);
  app.use(adminRoutes);
  app.use(bridgeRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
