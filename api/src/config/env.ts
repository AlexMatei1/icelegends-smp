import { z } from "zod";

const isProd = process.env.NODE_ENV === "production";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DB_PATH: z.string().min(1).default("./data/icelegends.sqlite"),
  JWT_SECRET: z
    .string()
    .min(isProd ? 32 : 16)
    .default("icelegends-v4-dev-jwt-secret-change-in-prod-2026"),
  BRIDGE_SECRET: z
    .string()
    .min(isProd ? 24 : 12)
    .default("icelegends-v4-dev-bridge-secret-2026"),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"),
  RCON_HOST: z.string().optional().default(""),
  RCON_PORT: z.coerce.number().int().min(1).max(65535).default(25575),
  RCON_PASSWORD: z.string().optional().default(""),
  OWNER_BOOTSTRAP_USERNAME: z.string().optional().default("ArchonOwner"),
  OWNER_BOOTSTRAP_EMAIL: z.string().email().optional().default("owner@icelegends.ro"),
  OWNER_BOOTSTRAP_PASSWORD: z.string().min(8).optional().default("IceLegends2026!"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("[env] Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

export const env = {
  ...raw,
  corsOrigins: raw.CORS_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0),
  isProd: raw.NODE_ENV === "production",
} as const;
