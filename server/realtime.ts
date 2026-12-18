import crypto from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

export type RealtimeEventType =
  | 'order:created'
  | 'order:updated'
  | 'menu:updated'
  | 'wallet:updated'
  | 'card:updated'
  | 'notification:created'
  | 'state:refresh';

export interface RealtimeMessage {
  eventId: string;
  type: RealtimeEventType;
  payload?: Record<string, unknown>;
  at: string;
}

interface ClientMeta {
  profileId: string | null;
  role: 'student' | 'staff' | 'admin' | null;
  alive: boolean;
}

type TokenResolver = (token: string) => Promise<{ id: string; role: 'student' | 'staff' | 'admin' } | null>;

const clients = new Map<WebSocket, ClientMeta>();
let wss: WebSocketServer | null = null;

export function attachRealtimeServer(server: HttpServer, resolveToken: TokenResolver): void {
  if (wss) return;
  wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = request.url ?? '';
    if (!url.startsWith('/ws')) {
      return;
    }
    wss?.handleUpgrade(request, socket, head, (ws) => {
      wss?.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    clients.set(ws, { profileId: null, role: null, alive: true });

    ws.on('pong', () => {
      const meta = clients.get(ws);
      if (meta) meta.alive = true;
    });

    ws.on('message', async (raw) => {
      try {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        if (text.length > 8192) return;
        const parsed = JSON.parse(text) as { type?: string; token?: string };
        if (parsed.type === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', at: new Date().toISOString() }));
          }
          return;
        }
        if (parsed.type === 'auth') {
          if (typeof parsed.token === 'string' && parsed.token.trim().length > 0) {
            const actor = await resolveToken(parsed.token.trim());
            const meta = clients.get(ws);
            if (meta && actor) {
              meta.profileId = actor.id;
              meta.role = actor.role;
              ws.send(JSON.stringify({ type: 'auth:ok', role: actor.role }));
              return;
            }
          }
          ws.send(JSON.stringify({ type: 'auth:guest' }));
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
    });

    ws.on('error', () => {
      clients.delete(ws);
    });
  });

  const interval = setInterval(() => {
    for (const [ws, meta] of clients.entries()) {
      if (!meta.alive) {
        clients.delete(ws);
        ws.terminate();
        continue;
      }
      meta.alive = false;
      ws.ping();
    }
  }, 30_000);
  interval.unref();
}

export interface BroadcastTarget {
  public?: boolean;
  roles?: Array<'student' | 'staff' | 'admin'>;
  userIds?: string[];
}

export function broadcastEvent(
  type: RealtimeEventType,
  target: BroadcastTarget,
  payload?: Record<string, unknown>,
): void {
  if (clients.size === 0) return;
  const msg: RealtimeMessage = {
    eventId: crypto.randomUUID(),
    type,
    payload,
    at: new Date().toISOString(),
  };
  const encoded = JSON.stringify(msg);
  const roleSet = target.roles ? new Set(target.roles) : null;
  const userSet = target.userIds ? new Set(target.userIds.filter(Boolean)) : null;

  for (const [ws, meta] of clients.entries()) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    const match =
      Boolean(target.public) ||
      (roleSet && meta.role && roleSet.has(meta.role)) ||
      (userSet && meta.profileId && userSet.has(meta.profileId));
    if (match) {
      try {
        ws.send(encoded);
      } catch {
        // Drop closed socket on next sweep
      }
    }
  }
}
