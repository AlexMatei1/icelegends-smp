import http from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { closeDatabase } from "./db/database.js";
import { initSchema } from "./db/schema.js";
import { seedDatabase } from "./db/seed.js";
import { runMarketTick } from "./services/economy.js";
import { wsHub } from "./services/wsHub.js";

initSchema();
seedDatabase();

const app = createApp();
const server = http.createServer(app);
wsHub.attach(server);

const marketTickInterval = setInterval(() => {
  void runMarketTick().catch((err) => {
    console.error("[market-tick] Error:", err);
  });
}, 10_000);
marketTickInterval.unref();

server.listen(env.PORT, () => {
  console.log(
    `[IceLegends v4 API] Listening on http://localhost:${env.PORT} (env=${env.NODE_ENV}, ws=/ws/live)`
  );
});

function shutdown(signal: string): void {
  console.log(`[IceLegends v4 API] Received ${signal}, shutting down...`);
  clearInterval(marketTickInterval);
  wsHub.close();
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
