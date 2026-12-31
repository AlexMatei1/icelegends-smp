import { Rcon } from 'rcon-client';

const SAFE_USERNAME_RE = /^[a-zA-Z0-9_]{3,16}$/;
const SAFE_MC_ITEM_RE = /^[a-z0-9_]{1,48}$/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const ALLOWED_CONSOLE_COMMANDS = new Set([
  'list',
  'tps',
  'say',
  'give',
  'time',
  'weather',
  'whitelist',
  'help',
  'version',
  'status',
  'kick',
]);

export interface RconConfig {
  host?: string;
  port?: number;
  password?: string;
  allowRaw?: boolean;
}

export type ConsoleResult =
  | { ok: true; output: string }
  | { ok: false; error: string; statusCode?: number };

export class RconService {
  private client: Rcon | null = null;
  private connected = false;
  private readonly config: RconConfig;

  constructor(config: RconConfig) {
    this.config = config;
  }

  isConfigured(): boolean {
    return Boolean(this.config.host && this.config.password);
  }

  isConnected(): boolean {
    return this.connected && this.client !== null;
  }

  isRawAllowed(): boolean {
    if (this.config.allowRaw !== undefined) {
      return this.config.allowRaw;
    }
    return process.env.RCON_ALLOW_RAW === 'true';
  }

  async connect(): Promise<void> {
    if (!this.config.host || !this.config.password) {
      return;
    }

    const port = this.config.port ?? 25575;
    try {
      const client = await Rcon.connect({
        host: this.config.host,
        port,
        password: this.config.password,
        timeout: 4000,
      });
      client.on('end', () => {
        this.connected = false;
        this.client = null;
      });
      client.on('error', (err) => {
        console.warn('[rcon] connection error:', err instanceof Error ? err.message : String(err));
        this.connected = false;
        this.client = null;
      });
      this.client = client;
      this.connected = true;
      console.log(`[rcon] connected to ${this.config.host}:${port}`);
    } catch (err) {
      console.warn(
        '[rcon] offline mode:',
        err instanceof Error ? err.message : String(err),
      );
      this.client = null;
      this.connected = false;
    }
  }

  async close(): Promise<void> {
    const active = this.client;
    this.client = null;
    this.connected = false;
    if (active) {
      try {
        await active.end();
      } catch {
        // ignore close errors during shutdown
      }
    }
  }

  async deliverItems(
    username: string,
    items: Array<{ mcItem: string; quantity: number }>,
  ): Promise<number> {
    if (!this.isConnected() || !this.client) return 0;
    if (!SAFE_USERNAME_RE.test(username)) return 0;

    let delivered = 0;
    for (const item of items) {
      if (!SAFE_MC_ITEM_RE.test(item.mcItem)) continue;
      const qty = Math.floor(item.quantity);
      if (qty < 1 || qty > 64) continue;
      try {
        await this.client.send(`give ${username} minecraft:${item.mcItem} ${qty}`);
        delivered += qty;
      } catch {
        this.connected = false;
        break;
      }
    }
    return delivered;
  }

  async broadcast(message: string): Promise<boolean> {
    if (!this.isConnected() || !this.client) return false;
    const sanitized = message.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 200);
    if (!sanitized) return false;
    try {
      await this.client.send(`say [IceLegends] ${sanitized}`);
      return true;
    } catch {
      this.connected = false;
      return false;
    }
  }

  async executeConsole(rawCommand: string): Promise<ConsoleResult> {
    if (!this.isRawAllowed()) {
      return {
        ok: false,
        statusCode: 503,
        error: 'Comenzile brute în consolă sunt dezactivate (RCON_ALLOW_RAW nu este activat).',
      };
    }

    if (!this.isConnected() || !this.client) {
      return {
        ok: false,
        statusCode: 503,
        error: 'Conexiunea RCON nu este activă. Nu se pot executa comenzi pe server.',
      };
    }

    const normalized = rawCommand.trim().replace(/^\/+/, '');
    if (!normalized || normalized.length > 200 || CONTROL_CHAR_RE.test(normalized)) {
      return { ok: false, statusCode: 400, error: 'Comandă invalidă.' };
    }

    const parts = normalized.split(/\s+/);
    const base = (parts[0] ?? '').toLowerCase();
    if (!ALLOWED_CONSOLE_COMMANDS.has(base)) {
      return { ok: false, statusCode: 400, error: 'Comandă nepermisă din consola web.' };
    }

    if (/[;&|`]/.test(normalized)) {
      return { ok: false, statusCode: 400, error: 'Comanda conține caractere nepermise.' };
    }

    try {
      const output = (await this.client.send(normalized)).trim();
      return { ok: true, output: output || 'Comandă executată fără text returnat.' };
    } catch {
      this.connected = false;
      this.client = null;
      return { ok: false, statusCode: 503, error: 'Conexiunea RCON s-a întrerupt.' };
    }
  }
}
