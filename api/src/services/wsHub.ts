import crypto from "node:crypto";
import type { IncomingMessage, Server as HttpServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { z } from "zod";
import { db } from "../db/database.js";
import { verifyAccessToken } from "../middleware/auth.js";
import {
  ROLE_RANK,
  type ChatMessage,
  type NotificationItem,
  type Role,
  type ServerEvent,
} from "../types/models.js";
import { executeRconCommand } from "./rcon.js";

interface SocketMeta {
  socketId: string;
  authenticated: boolean;
  userId: string | null;
  username: string | null;
  role: Role | null;
  isAlive: boolean;
}

const clientFrameSchema = z
  .object({
    type: z.enum(["ping", "console_cmd"]),
    data: z.record(z.unknown()).optional().default({}),
  })
  .strict();

const pingDataSchema = z
  .object({
    clientTs: z.string().max(64).optional(),
  })
  .strict();

const consoleCmdDataSchema = z
  .object({
    commandId: z.string().min(1).max(64),
    command: z.string().min(1).max(160),
  })
  .strict();

class WsHub {
  private wss: WebSocketServer | null = null;
  private clients = new Map<WebSocket, SocketMeta>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  attach(server: HttpServer): void {
    this.wss = new WebSocketServer({ server, path: "/ws/live" });

    this.wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
      this.handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const [ws, meta] of this.clients.entries()) {
        if (!meta.isAlive) {
          ws.terminate();
          this.clients.delete(ws);
          continue;
        }
        meta.isAlive = false;
        ws.ping();
      }
    }, 25_000);
    this.heartbeatTimer.unref();
  }

  close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.wss) {
      for (const ws of this.clients.keys()) {
        ws.close(1001, "Server shutting down");
      }
      this.clients.clear();
      this.wss.close();
      this.wss = null;
    }
  }

  getOnlineWebUserCount(): number {
    const distinctUsers = new Set<string>();
    for (const meta of this.clients.values()) {
      if (meta.authenticated && meta.userId) {
        distinctUsers.add(meta.userId);
      }
    }
    return distinctUsers.size;
  }

  private extractToken(req: IncomingMessage): string | null {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      const t = authHeader.slice(7).trim();
      if (t.length > 0) return t;
    }
    if (req.url) {
      try {
        const parsed = new URL(req.url, "http://localhost");
        const tokenParam = parsed.searchParams.get("token");
        if (tokenParam && tokenParam.trim().length > 0) {
          return tokenParam.trim();
        }
      } catch {
        // Ignore malformed URL
      }
    }
    return null;
  }

  private handleConnection(ws: WebSocket, req: IncomingMessage): void {
    const token = this.extractToken(req);
    const socketId = `ws_${crypto.randomUUID().slice(0, 12)}`;

    let meta: SocketMeta = {
      socketId,
      authenticated: false,
      userId: null,
      username: null,
      role: null,
      isAlive: true,
    };

    if (token !== null) {
      try {
        const payload = verifyAccessToken(token);
        const session = db
          .prepare(
            `SELECT id, revoked_at, expires_at FROM sessions WHERE id = ? AND user_id = ?`
          )
          .get(payload.sid, payload.sub) as
          | { id: string; revoked_at: string | null; expires_at: string }
          | undefined;

        const user = db
          .prepare(`SELECT id, username, role, banned_until FROM users WHERE id = ?`)
          .get(payload.sub) as
          | { id: string; username: string; role: Role; banned_until: string | null }
          | undefined;

        if (
          !session ||
          session.revoked_at !== null ||
          Date.parse(session.expires_at) <= Date.now() ||
          !user ||
          (user.banned_until && Date.parse(user.banned_until) > Date.now())
        ) {
          ws.close(4401, "Unauthorized");
          return;
        }

        meta = {
          socketId,
          authenticated: true,
          userId: user.id,
          username: user.username,
          role: user.role,
          isAlive: true,
        };
      } catch {
        ws.close(4401, "Unauthorized");
        return;
      }
    }

    this.clients.set(ws, meta);

    ws.on("pong", () => {
      const m = this.clients.get(ws);
      if (m) m.isAlive = true;
    });

    ws.on("close", () => {
      this.clients.delete(ws);
    });

    ws.on("error", () => {
      this.clients.delete(ws);
    });

    ws.on("message", (raw) => {
      void this.handleMessage(ws, raw.toString("utf8"));
    });

    this.sendFrame(ws, "connected", {
      socketId: meta.socketId,
      authenticated: meta.authenticated,
      userId: meta.userId,
      role: meta.role,
      serverVersion: "4.0.0",
    });
  }

  private async handleMessage(ws: WebSocket, rawText: string): Promise<void> {
    const meta = this.clients.get(ws);
    if (!meta) return;

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      this.sendFrame(ws, "console_error", {
        commandId: null,
        code: "VALIDATION_ERROR",
        message: "Cadru JSON invalid.",
      });
      return;
    }

    const frame = clientFrameSchema.safeParse(parsedJson);
    if (!frame.success) {
      this.sendFrame(ws, "console_error", {
        commandId: null,
        code: "VALIDATION_ERROR",
        message: "Tip de comandă WebSocket necunoscut sau invalid.",
      });
      return;
    }

    if (frame.data.type === "ping") {
      const pingData = pingDataSchema.safeParse(frame.data.data);
      this.sendFrame(ws, "pong", {
        clientTs: pingData.success ? (pingData.data.clientTs ?? null) : null,
      });
      return;
    }

    if (frame.data.type === "console_cmd") {
      if (!meta.authenticated || !meta.userId) {
        this.sendFrame(ws, "console_error", {
          commandId: null,
          code: "UNAUTHORIZED",
          message: "Autentificarea de administrator este necesară.",
        });
        return;
      }

      const cmdParsed = consoleCmdDataSchema.safeParse(frame.data.data);
      if (!cmdParsed.success) {
        this.sendFrame(ws, "console_error", {
          commandId: null,
          code: "VALIDATION_ERROR",
          message: "Comanda console_cmd necesită commandId și command (1..160 caractere).",
        });
        return;
      }

      const { commandId, command } = cmdParsed.data;

      // Re-verify live DB role and ban status per command
      const liveUser = db
        .prepare(`SELECT id, username, role, banned_until FROM users WHERE id = ?`)
        .get(meta.userId) as
        | { id: string; username: string; role: Role; banned_until: string | null }
        | undefined;

      if (
        !liveUser ||
        (liveUser.banned_until && Date.parse(liveUser.banned_until) > Date.now()) ||
        ROLE_RANK[liveUser.role] < ROLE_RANK.admin
      ) {
        this.sendFrame(ws, "console_error", {
          commandId,
          code: "FORBIDDEN",
          message: "Doar administratorii și ownerii pot executa comenzi RCON.",
        });
        return;
      }

      meta.role = liveUser.role;

      try {
        const result = await executeRconCommand(command, liveUser.role);
        db.prepare(
          `INSERT INTO audit_logs (id, actor_id, actor_username, actor_role, action, target, payload_json, created_at)
           VALUES (?, ?, ?, ?, 'rcon_command', 'minecraft_server', ?, ?)`
        ).run(
          `aud_${crypto.randomUUID().slice(0, 12)}`,
          liveUser.id,
          liveUser.username,
          liveUser.role,
          JSON.stringify({ commandId, command, mock: result.mock }),
          new Date().toISOString()
        );

        this.broadcastAdmin("console_out", {
          commandId,
          command,
          output: result.output,
          mock: result.mock,
        });
      } catch (err) {
        const e = err as Error & { code?: string };
        this.sendFrame(ws, "console_error", {
          commandId,
          code: e.code ?? "FORBIDDEN",
          message: e.message || "Execuția comenzii RCON a eșuat.",
        });
      }
    }
  }

  private sendFrame(ws: WebSocket, type: string, data: unknown): void {
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type,
        ts: new Date().toISOString(),
        data,
      })
    );
  }

  broadcastPublic(type: string, data: unknown): void {
    for (const ws of this.clients.keys()) {
      this.sendFrame(ws, type, data);
    }
  }

  broadcastAdmin(type: string, data: unknown): void {
    for (const [ws, meta] of this.clients.entries()) {
      if (!meta.authenticated || !meta.userId) continue;
      const live = db
        .prepare(`SELECT role, banned_until FROM users WHERE id = ?`)
        .get(meta.userId) as { role: Role; banned_until: string | null } | undefined;
      if (
        live &&
        !(live.banned_until && Date.parse(live.banned_until) > Date.now()) &&
        ROLE_RANK[live.role] >= ROLE_RANK.admin
      ) {
        meta.role = live.role;
        this.sendFrame(ws, type, data);
      }
    }
  }

  broadcastChatMessage(message: ChatMessage, clanId: string | null): void {
    if (message.channel === "global" || message.channel === "trade") {
      this.broadcastPublic("chat_message", message);
      return;
    }

    for (const [ws, meta] of this.clients.entries()) {
      if (!meta.authenticated || !meta.userId) continue;
      const live = db
        .prepare(`SELECT role, clan_id, banned_until FROM users WHERE id = ?`)
        .get(meta.userId) as
        | { role: Role; clan_id: string | null; banned_until: string | null }
        | undefined;

      if (!live || (live.banned_until && Date.parse(live.banned_until) > Date.now())) {
        continue;
      }

      if (message.channel === "staff" && ROLE_RANK[live.role] >= ROLE_RANK.helper) {
        this.sendFrame(ws, "chat_message", message);
      } else if (message.channel === "clan" && clanId !== null && live.clan_id === clanId) {
        this.sendFrame(ws, "chat_message", message);
      }
    }
  }

  sendNotificationToUser(userId: string, notification: NotificationItem): void {
    for (const [ws, meta] of this.clients.entries()) {
      if (meta.authenticated && meta.userId === userId) {
        this.sendFrame(ws, "notification", notification);
      }
    }
  }

  broadcastEventLaunched(event: ServerEvent): void {
    this.broadcastPublic("event_launched", { event });
  }
}

export const wsHub = new WsHub();
