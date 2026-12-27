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
}

export type ConsoleResult =
  | { ok: true; output: string }
  | { ok: false; error: string };

export class RconService {
  private client: Rcon | null = null;
  private connected = false;
  private readonly config: RconConfig;
  private readonly getPlayersOnline: () => number;

  constructor(config: RconConfig, getPlayersOnline: () => number) {
    this.config = config;
    this.getPlayersOnline = getPlayersOnline;
  }

  isConnected(): boolean {
    return this.connected && this.client !== null;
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
    const normalized = rawCommand.trim().replace(/^\/+/, '');
    if (!normalized || normalized.length > 200 || CONTROL_CHAR_RE.test(normalized)) {
      return { ok: false, error: 'Comandă invalidă.' };
    }

    const parts = normalized.split(/\s+/);
    const base = (parts[0] ?? '').toLowerCase();
    if (!ALLOWED_CONSOLE_COMMANDS.has(base)) {
      return { ok: false, error: 'Comandă nepermisă din consola web.' };
    }

    if (/[;&|`]/.test(normalized)) {
      return { ok: false, error: 'Comanda conține caractere nepermise.' };
    }

    if (this.isConnected() && this.client) {
      try {
        const output = (await this.client.send(normalized)).trim();
        return { ok: true, output: output || 'Comandă executată fără text returnat.' };
      } catch {
        this.connected = false;
        this.client = null;
        return { ok: false, error: 'Conexiunea RCON s-a întrerupt.' };
      }
    }

    return { ok: true, output: this.mockOutput(base, normalized) };
  }

  private mockOutput(base: string, fullCommand: string): string {
    const online = this.getPlayersOnline();
    switch (base) {
      case 'tps':
        return '[MOCK RCON] TPS (1m, 5m, 15m): 19.9, 19.9, 19.8';
      case 'list':
        return `[MOCK RCON] Sunt ${online}/100 jucători online.`;
      case 'version':
        return '[MOCK RCON] IceLegends SMP — Paper 26.1.2';
      case 'status':
        return `[MOCK RCON] Server online | ${online}/100 jucători | TPS 19.9`;
      case 'help':
        return '[MOCK RCON] Comenzi disponibile: list, tps, say, give, time, weather, whitelist, version, status, kick, help';
      default:
        return `[MOCK RCON] Executat: ${fullCommand}`;
    }
  }
}
