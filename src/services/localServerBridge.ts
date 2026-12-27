export interface LocalIpEntry {
  ip: string;
  iface: string;
  label: string;
  isHotspot: boolean;
}

export interface LocalServerInfo {
  localServer: boolean;
  port: number;
  ips: LocalIpEntry[];
}

declare global {
  interface Window {
    __BOTC_LOCAL_SERVER__?: {
      isLocalServer: boolean;
      isHostDevice: boolean;
      port?: number;
    };
  }
}

/**
 * Retourne true uniquement lorsque la page est servie par l'application Android
 * Conteur hors-ligne (http://127.0.0.1:<PORT> ou http://<IP_WIFI>:<PORT>).
 * Retourne toujours false sur GitHub Pages / hébergement web statique.
 */
export function isLocalOfflineServerMode(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.__BOTC_LOCAL_SERVER__?.isLocalServer)
  );
}

/**
 * Retourne true uniquement dans la WebView du téléphone Android hôte (Conteur).
 */
export function isAndroidHostWebView(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.__BOTC_LOCAL_SERVER__?.isHostDevice)
  );
}

export async function fetchLocalServerInfo(): Promise<LocalServerInfo | null> {
  if (!isLocalOfflineServerMode()) return null;
  try {
    const res = await fetch('./api/local-info', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as LocalServerInfo;
  } catch {
    return null;
  }
}

/**
 * Transport WebSocket local direct (ws://<IP_HOTE>:<PORT>/ws) utilisé par l'hôte Android
 * et les navigateurs des joueurs connectés au même point d'accès Wi-Fi sans Internet.
 */
export class LocalWebSocketTransport {
  private ws: WebSocket | null = null;
  private connected = false;
  private destroyed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private opts: {
      roomCode: string;
      role: 'host' | 'player';
      playerId?: string;
      onEnvelope: (env: unknown) => void;
      onClientDisconnected?: (playerId: string) => void;
      onReadyChange: (ready: boolean) => void;
    }
  ) {}

  start(): void {
    this.destroyed = false;
    this.openSocket();
  }

  isReady(): boolean {
    return this.connected && this.ws?.readyState === WebSocket.OPEN;
  }

  reconnectNow(): void {
    if (this.destroyed) return;
    if (this.isReady()) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.openSocket();
  }

  sendEnvelope(env: unknown): boolean {
    if (!this.isReady() || !this.ws) return false;
    try {
      this.ws.send(
        JSON.stringify({
          type: 'ENVELOPE',
          room: this.opts.roomCode,
          env,
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  private openSocket(): void {
    if (this.destroyed) return;
    this.cleanupSocket();

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      this.scheduleReconnect(1200);
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.destroyed || this.ws !== ws) return;
      this.connected = true;
      try {
        ws.send(
          JSON.stringify({
            type: 'REGISTER',
            room: this.opts.roomCode,
            role: this.opts.role,
            playerId: this.opts.playerId ?? 'host',
          })
        );
      } catch {
        // ignore
      }
      this.startPing();
      this.opts.onReadyChange(true);
    };

    ws.onmessage = (ev: MessageEvent) => {
      if (this.destroyed || this.ws !== ws) return;
      if (typeof ev.data !== 'string') return;
      try {
        const data = JSON.parse(ev.data) as {
          type?: string;
          env?: unknown;
          playerId?: string;
        };
        if (data.type === 'ENVELOPE' && data.env) {
          this.opts.onEnvelope(data.env);
        } else if (
          data.type === 'CLIENT_DISCONNECTED' &&
          data.playerId &&
          this.opts.onClientDisconnected
        ) {
          this.opts.onClientDisconnected(data.playerId);
        }
      } catch {
        // ignore malformed frame
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      const wasConnected = this.connected;
      this.cleanupSocket();
      if (wasConnected) {
        this.opts.onReadyChange(false);
      }
      if (!this.destroyed) {
        this.scheduleReconnect(1000);
      }
    };

    ws.onerror = () => {
      // géré par onclose
    };
  }

  private startPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      if (!this.isReady() || !this.ws) return;
      try {
        this.ws.send(JSON.stringify({ type: 'WS_PING' }));
      } catch {
        // ignore
      }
    }, 8000);
  }

  private scheduleReconnect(delayMs: number): void {
    if (this.destroyed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delayMs);
  }

  private cleanupSocket(): void {
    this.connected = false;
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onclose = null;
      old.onerror = null;
      try {
        old.close();
      } catch {
        // ignore
      }
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupSocket();
  }
}
