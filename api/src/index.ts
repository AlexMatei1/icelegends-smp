import http from 'http';
import { env } from './config/env';
import { initDatabase } from './db/database';
import { applySchema } from './db/schema';
import { seedInitialData } from './db/seed';
import { createApp } from './app';
import { rcon } from './services/rcon';
import { wsHub } from './services/wsHub';

const db = initDatabase();
applySchema(db);
seedInitialData(db);

rcon.start();

const app = createApp();
const server = http.createServer(app);
wsHub.attach(server);

server.listen(env.port, () => {
  console.log(`[icelegends-api v3] Listening on http://0.0.0.0:${env.port} (${env.nodeEnv})`);
});
