import { Rcon } from 'rcon-client';
import { env } from '../config/env';

class RconManager {
  private client: Rcon | null = null;
  private ready = false;
  private connecting = false;
  private retryTimer: NodeJS.Timeout | null = null;

  public start(): void {
    if (!env.rconPassword) {
      console.log('[rcon] RCON_PASSWORD not set — running in standalone/offline mode.');
      return;
    }
    this.connect();
  }

  private async connect(): Promise<void> {
    if (this.connecting || this.ready) return;
    this.connecting = true;
    try {
      const rcon = new Rcon({
        host: env.rconHost,
        port: env.rconPort,
        password: env.rconPassword,
        timeout: 5000,
      });
      rcon.on('error', (err) => {
        this.ready = false;
        console.warn('[rcon] Socket error:', err.message);
      });
      rcon.on('end', () => {
        this.ready = false;
        this.scheduleReconnect(5000);
      });
      await rcon.connect();
      this.client = rcon;
      this.ready = true;
      console.log(`[rcon] Connected to ${env.rconHost}:${env.rconPort}`);
    } catch (err) {
      this.ready = false;
      console.warn('[rcon] Connection failed:', (err as Error).message);
      this.scheduleReconnect(10000);
    } finally {
      this.connecting = false;
    }
  }

  private scheduleReconnect(delayMs: number): void {
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delayMs);
    this.retryTimer.unref();
  }

  public isConnected(): boolean {
    return this.ready;
  }

  public async send(rawCommand: string): Promise<string> {
    const clean = rawCommand.replace(/[\r\n\x00-\x1f]/g, '').trim();
    if (!clean) return '';
    if (!this.ready || !this.client) {
      throw new Error('Serverul Minecraft nu este conectat prin RCON.');
    }
    return this.client.send(clean);
  }

  public async sendSafe(rawCommand: string): Promise<string | null> {
    try {
      return await this.send(rawCommand);
    } catch {
      return null;
    }
  }

  public stop(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.client) {
      this.client.end().catch(() => {});
      this.client = null;
    }
    this.ready = false;
  }
}

export const rcon = new RconManager();

export function sanitizeMcArg(input: string, maxLen = 200): string {
  return input.replace(/[\r\n\x00-\x1f§]/g, '').trim().slice(0, maxLen);
}
