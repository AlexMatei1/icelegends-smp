export interface EnvConfig {
  port: number;
  nodeEnv: string;
  isProd: boolean;
  jwtSecret: string;
  jwtRefreshSecret: string;
  dbPath: string;
  corsOrigin: string;
  rconHost: string;
  rconPort: number;
  rconPassword: string;
  mcDataPath: string;
  mcLogPath: string;
  ownerUsername: string;
  bridgeSecret: string;
  webDistPath: string;
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const jwtSecret = process.env.JWT_SECRET || (isProd ? '' : 'dev-icelegends-v3-secret-change-in-prod');
if (!jwtSecret || jwtSecret.length < 16) {
  console.error('[api] FATAL: JWT_SECRET must be set (min 16 chars) in production.');
  process.exit(1);
}

export const env: EnvConfig = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv,
  isProd,
  jwtSecret,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || `${jwtSecret}_refresh`,
  dbPath: process.env.PANEL_DB_PATH || './data/icelegends.db',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  rconHost: process.env.RCON_HOST || 'mc',
  rconPort: parseInt(process.env.RCON_PORT || '25575', 10),
  rconPassword: process.env.RCON_PASSWORD || '',
  mcDataPath: process.env.MC_DATA_PATH || '/mc-data',
  mcLogPath: process.env.MC_LOG_PATH || '/mc-logs/latest.log',
  ownerUsername: (process.env.OWNER_USERNAME || '').trim(),
  bridgeSecret: process.env.BRIDGE_SECRET || `${jwtSecret}_bridge`,
  webDistPath: process.env.WEB_DIST_PATH || '../web/dist',
};
