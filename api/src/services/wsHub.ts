import http from 'http';
import jwt from 'jsonwebtoken';
import { WebSocketServer, WebSocket } from 'ws';
import { env } from '../config/env';
import { getDb } from '../db/database';
import { hasMinRole, Role } from '../middleware/auth';
import { rcon, sanitizeMcArg } from './rcon';

interface LiveClient {
  ws: WebSocket;
  accountId: number;
  username: string;
  role: Role;
  channels: Set<string>;
}

class WsHub {
  private liveServer: WebSocketServer | null = null;
  private clients = new Set<LiveClient>();

  public attach(server: http.Server): void {
    this.liveServer = new WebSocketServer({ server, path: '/ws/live' });

    this.liveServer.on('connection', (ws, req) => {
      const url = new URL(req.url || '/', 'http://localhost');
      const authHeader = req.headers.authorization || '';
      const cookieHeader = req.headers.cookie || '';
      const cookieMatch = cookieHeader.match(/(?:^|;\s*)icl_access=([^;]+)/);
      const token =
        (authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null) ||
        (cookieMatch ? decodeURIComponent(cookieMatch[1]) : null) ||
        url.searchParams.get('token');

      let client: LiveClient | null = null;
      if (token) {
        try {
          const payload = jwt.verify(token, env.jwtSecret) as unknown as {
            sub: number;
            username: string;
            role: Role;
          };
          client = {
            ws,
            accountId: payload.sub,
            username: payload.username,
            role: payload.role,
            channels: new Set(['global', `user:${payload.sub}`]),
          };
          this.clients.add(client);
          ws.send(JSON.stringify({ type: 'connected', username: payload.username, role: payload.role }));
        } catch {
          ws.close(4001, 'Token invalid');
          return;
        }
      } else {
        // Guest read-only stream for public live events / polar auction
        client = {
          ws,
          accountId: 0,
          username: 'guest',
          role: 'player',
          channels: new Set(['global']),
        };
        this.clients.add(client);
        ws.send(JSON.stringify({ type: 'connected', username: 'guest', role: 'guest' }));
      }

      ws.on('message', async (raw) => {
        if (!client) return;
        try {
          const msg = JSON.parse(raw.toString()) as { type?: string; cmd?: string; channel?: string };
          if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
            return;
          }
          if (msg.type === 'console_cmd' && msg.cmd) {
            if (!hasMinRole(client.role, 'admin')) {
              ws.send(JSON.stringify({ type: 'console_error', text: 'Doar admin/owner pot executa comenzi RCON.' }));
              return;
            }
            const clean = sanitizeMcArg(msg.cmd, 400);
            const base = clean.replace(/^\/+/, '').split(/\s+/)[0].split(':').pop()?.toLowerCase() || '';
            const restricted = ['stop', 'restart', 'reload', 'op', 'deop'];
            if (restricted.includes(base) && client.role !== 'owner') {
              ws.send(JSON.stringify({ type: 'console_error', text: 'Comandă rezervată Owner-ului.' }));
              return;
            }
            getDb()
              .prepare('INSERT INTO audit_log (admin, action, detail) VALUES (?, ?, ?)')
              .run(client.username, 'ws_console', clean);
            try {
              const out = await rcon.send(clean);
              ws.send(JSON.stringify({ type: 'console_out', text: `> ${clean}\n${out || '(ok)'}` }));
            } catch (e) {
              ws.send(JSON.stringify({ type: 'console_error', text: (e as Error).message }));
            }
          }
        } catch {
          // ignore malformed JSON frames
        }
      });

      ws.on('close', () => {
        if (client) this.clients.delete(client);
      });
    });
  }

  public broadcast(eventType: string, payload: unknown, channel = 'global'): void {
    const frame = JSON.stringify({ type: eventType, data: payload, ts: Date.now() });
    for (const c of this.clients) {
      if (c.ws.readyState === WebSocket.OPEN && c.channels.has(channel)) {
        c.ws.send(frame);
      }
    }
  }

  public sendToUser(accountId: number, eventType: string, payload: unknown): void {
    this.broadcast(eventType, payload, `user:${accountId}`);
  }
}

export const wsHub = new WsHub();
