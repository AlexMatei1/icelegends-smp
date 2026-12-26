import { Rcon } from "rcon-client";
import { env } from "../config/env.js";
import type { Role } from "../types/models.js";

const FORBIDDEN_CHARS = /[\r\n;|&`$]/;

const HARD_BLOCKED_COMMANDS = [
  "op",
  "deop",
  "stop",
  "restart",
  "reload",
  "execute",
  "eval",
];

const BASE_ALLOWED_EXACT = new Set(["list", "tps", "save-all", "whitelist list"]);

const BASE_ALLOWED_PREFIXES = [
  "say ",
  "tell ",
  "broadcast ",
  "time set ",
  "weather ",
  "icelegends ",
];

const OWNER_EXTRA_PREFIXES = ["kick ", "ban ", "pardon ", "give "];

let lastRconState: "connected" | "mock" | "disconnected" = env.RCON_HOST ? "disconnected" : "mock";

export function getRconStatus(): "connected" | "mock" | "disconnected" {
  return lastRconState;
}

export interface RconValidationResult {
  ok: boolean;
  sanitized?: string;
  code?: string;
  message?: string;
}

export function validateRconCommand(rawCommand: string, actorRole: Role): RconValidationResult {
  const trimmed = rawCommand.trim();
  if (trimmed.length === 0 || trimmed.length > 160) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Comanda RCON trebuie să aibă între 1 și 160 de caractere.",
    };
  }

  if (FORBIDDEN_CHARS.test(trimmed)) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Comanda conține caractere interzise (metacaractere shell/linie nouă).",
    };
  }

  const normalized = trimmed.replace(/^\/+/, "");
  const lower = normalized.toLowerCase();
  const firstToken = lower.split(/\s+/)[0] ?? "";

  if (HARD_BLOCKED_COMMANDS.includes(firstToken)) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: `Comanda '${firstToken}' este blocată permanent din motive de securitate.`,
    };
  }

  const allowedExact = BASE_ALLOWED_EXACT.has(lower);
  const allowedBasePrefix = BASE_ALLOWED_PREFIXES.some((p) => lower.startsWith(p));
  const allowedOwnerPrefix =
    actorRole === "owner" && OWNER_EXTRA_PREFIXES.some((p) => lower.startsWith(p));

  if (!allowedExact && !allowedBasePrefix && !allowedOwnerPrefix) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Comanda nu se află în lista permisă pentru rolul tău.",
    };
  }

  return { ok: true, sanitized: normalized };
}

function buildMockOutput(command: string): string {
  const lower = command.toLowerCase();
  if (lower === "list") {
    return "[MOCK] There are 14 of a max of 200 players online: FrostKnight, AuroraRO, CryoMiner, Borealis";
  }
  if (lower === "tps") {
    return "[MOCK] TPS from last 1m, 5m, 15m: *20.0, *20.0, *19.98";
  }
  if (lower === "save-all") {
    return "[MOCK] Saved the game (world, world_nether, world_polar).";
  }
  if (lower === "whitelist list") {
    return "[MOCK] Whitelist is currently disabled (public SMP mode).";
  }
  return `[MOCK] Executed: /${command}`;
}

export interface RconExecResult {
  output: string;
  mock: boolean;
}

export async function executeRconCommand(
  rawCommand: string,
  actorRole: Role
): Promise<RconExecResult> {
  const check = validateRconCommand(rawCommand, actorRole);
  if (!check.ok || !check.sanitized) {
    const err = new Error(check.message ?? "Comandă RCON respinsă.");
    (err as Error & { code?: string }).code = check.code ?? "FORBIDDEN";
    throw err;
  }

  const sanitized = check.sanitized;

  if (!env.RCON_HOST || !env.RCON_PASSWORD) {
    lastRconState = "mock";
    return {
      output: buildMockOutput(sanitized),
      mock: true,
    };
  }

  let client: Rcon | null = null;
  try {
    client = await Rcon.connect({
      host: env.RCON_HOST,
      port: env.RCON_PORT,
      password: env.RCON_PASSWORD,
      timeout: 4000,
    });
    lastRconState = "connected";
    const response = await client.send(sanitized);
    return {
      output: response && response.trim().length > 0 ? response : `(OK) /${sanitized}`,
      mock: false,
    };
  } catch {
    lastRconState = "mock";
    return {
      output: buildMockOutput(sanitized),
      mock: true,
    };
  } finally {
    if (client) {
      try {
        await client.end();
      } catch {
        // Ignore disconnect error.
      }
    }
  }
}
