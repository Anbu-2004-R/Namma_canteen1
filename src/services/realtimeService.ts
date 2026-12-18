import { getActiveAuthToken } from './client';

export type RealtimeEventType =
  | 'order:created'
  | 'order:updated'
  | 'menu:updated'
  | 'wallet:updated'
  | 'card:updated'
  | 'notification:created'
  | 'state:refresh';

export interface RealtimeEvent {
  eventId: string;
  type: RealtimeEventType;
  payload?: Record<string, unknown>;
  at: string;
}

type EventHandler = (event: RealtimeEvent) => void;
type ReconnectHandler = () => void;

const MAX_SEEN_EVENTS = 250;

class RealtimeClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private backoffMs = 1000;
  private disposed = false;
  private hasConnectedOnce = false;
  private seenIds = new Set<string>();
  private listeners = new Set<EventHandler>();
  private reconnectListeners = new Set<ReconnectHandler>();

  connect(): void {
    if (typeof window === 'undefined' || this.disposed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      this.ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.addEventListener('open', () => {
      const wasReconnect = this.hasConnectedOnce;
      this.hasConnectedOnce = true;
      this.backoffMs = 1000;
      void this.authenticate();
      if (wasReconnect) {
        this.reconnectListeners.forEach((cb) => cb());
      }
    });

    this.ws.addEventListener('message', (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data)) as Partial<RealtimeEvent>;
        if (!parsed.eventId || !parsed.type) return;
        if (this.seenIds.has(parsed.eventId)) return;
        this.seenIds.add(parsed.eventId);
        if (this.seenIds.size > MAX_SEEN_EVENTS) {
          const oldest = this.seenIds.values().next().value;
          if (oldest) this.seenIds.delete(oldest);
        }
        const event = parsed as RealtimeEvent;
        this.listeners.forEach((cb) => cb(event));
      } catch {
        // Ignore control / malformed frames
      }
    });

    this.ws.addEventListener('close', () => {
      this.ws = null;
      if (!this.disposed) this.scheduleReconnect();
    });

    this.ws.addEventListener('error', () => {
      // Close event handles reconnect
    });
  }

  async authenticate(): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const token = await getActiveAuthToken();
    try {
      this.ws.send(JSON.stringify({ type: 'auth', token: token ?? '' }));
    } catch {
      // Ignore send errors on closing socket
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    const delay = this.backoffMs;
    this.backoffMs = Math.min(15_000, Math.round(this.backoffMs * 1.8));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  subscribe(handler: EventHandler): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  onReconnect(handler: ReconnectHandler): () => void {
    this.reconnectListeners.add(handler);
    return () => this.reconnectListeners.delete(handler);
  }

  disconnect(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  resume(): void {
    this.disposed = false;
    this.connect();
  }
}

export const realtimeService = new RealtimeClient();
