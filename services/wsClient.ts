import { getAuthToken } from './api';

export type WsHandler = (payload: unknown) => void;

class MalikWsClient {
  private ws: WebSocket | null = null;
  private listeners = new Map<string, Set<WsHandler>>();
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private hasConnectedOnce = false;
  private manualClose = false;
  private pendingQueue: string[] = [];
  private lifecycleBound = false;

  private bindLifecycle() {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;
    const ensureLive = () => {
      if (this.manualClose || !getAuthToken()) return;
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
        this.connect();
      } else if (this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ event: 'ws:ping', payload: { ts: Date.now() } }));
        } catch {
          try {
            this.ws.close();
          } catch {
            // ignore
          }
          this.ws = null;
          this.connect();
        }
      }
    };
    window.addEventListener('online', ensureLive);
    window.addEventListener('focus', ensureLive);
    window.addEventListener('pageshow', ensureLive);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          ensureLive();
        }
      });
    }
  }

  private startHeartbeat(socket: WebSocket) {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        try {
          socket.send(JSON.stringify({ event: 'ws:ping', payload: { ts: Date.now() } }));
        } catch {
          try {
            socket.close();
          } catch {
            // ignore
          }
        }
      }
    }, 10_000);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  connect() {
    this.bindLifecycle();
    const token = getAuthToken();
    if (!token) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.manualClose = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      if (!this.manualClose && getAuthToken()) {
        if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.connect(), 1800);
      }
      return;
    }

    socket.onopen = () => {
      const reconnected = this.hasConnectedOnce;
      this.hasConnectedOnce = true;
      this.startHeartbeat(socket);
      while (this.pendingQueue.length > 0 && socket.readyState === WebSocket.OPEN) {
        const msg = this.pendingQueue.shift();
        if (msg) socket.send(msg);
      }
      const openListeners = this.listeners.get('ws:open');
      if (openListeners) {
        openListeners.forEach((cb) => cb({ reconnected }));
      }
    };

    socket.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data)) as { event: string; payload: unknown };
        if (parsed.event === 'ws:pong') return;
        const set = this.listeners.get(parsed.event);
        if (set) {
          set.forEach((cb) => cb(parsed.payload));
        }
      } catch {
        // ignore malformed packets
      }
    };

    socket.onerror = () => {
      // onclose will trigger clean reconnect
    };

    socket.onclose = () => {
      this.stopHeartbeat();
      if (this.ws === socket) {
        this.ws = null;
      }
      if (!this.manualClose && getAuthToken()) {
        if (this.reconnectTimer) {
          window.clearTimeout(this.reconnectTimer);
        }
        this.reconnectTimer = window.setTimeout(() => this.connect(), 1500);
      }
    };

    this.ws = socket;
  }

  disconnect() {
    this.manualClose = true;
    this.hasConnectedOnce = false;
    this.pendingQueue = [];
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  send(event: string, payload: Record<string, unknown> = {}) {
    const serialized = JSON.stringify({ event, payload });
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(serialized);
        return;
      } catch {
        // fall through to queue & reconnect
      }
    }
    if (this.pendingQueue.length > 60) {
      this.pendingQueue = this.pendingQueue.slice(-30);
    }
    this.pendingQueue.push(serialized);
    this.connect();
  }

  /**
   * Real-time low-latency send for live voice frames:
   * - Never queues stale audio into pendingQueue on disconnect (prevents reconnect bursts)
   * - Guards against TCP uplink saturation via bufferedAmount so voice stays smooth on 3G/4G
   */
  sendRealtime(event: string, payload: Record<string, unknown> = {}): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    if (this.ws.bufferedAmount > 64_000) {
      return false;
    }
    try {
      this.ws.send(JSON.stringify({ event, payload }));
      return true;
    } catch {
      return false;
    }
  }

  on(event: string, handler: WsHandler) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }
}

export const wsClient = new MalikWsClient();
