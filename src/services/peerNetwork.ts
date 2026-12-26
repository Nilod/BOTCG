import Peer, { DataConnection } from 'peerjs';
import {
  ClientToHostMessage,
  HostToClientMessage,
} from '../types/game';

const PEER_ID_PREFIX = 'botc-fr-grim-v1-';

export function roomCodeToPeerId(roomCode: string): string {
  return `${PEER_ID_PREFIX}${roomCode.trim().toLowerCase()}`;
}

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'online'
  | 'reconnecting'
  | 'error';

const PEER_OPTIONS = {
  debug: 1,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  },
};

interface BroadcastEnvelope {
  target: 'host' | string; // 'host' ou playerId
  fromPlayerId?: string;
  payload: ClientToHostMessage | HostToClientMessage;
}

/**
 * Contrôleur réseau Hôte (Conteur).
 * Utilise WebRTC pair-à-pair via PeerJS pour connecter tous les téléphones des joueurs
 * sans aucun backend à héberger, doublé d'un canal BroadcastChannel local pour
 * permettre aussi le test multi-onglets hors-ligne instantané.
 */
export class HostPeerServer {
  private peer: Peer | null = null;
  private connectionsByPlayerId = new Map<string, DataConnection>();
  private pendingConnections = new Set<DataConnection>();
  private bc: BroadcastChannel | null = null;
  private destroyed = false;
  private roomCode: string;

  private onMessage: (playerId: string, msg: ClientToHostMessage) => void;
  private onDisconnect: (playerId: string) => void;
  private onStatusChange: (status: ConnectionStatus, errorMsg?: string) => void;
  private onRoomCodeCollision?: () => void;

  constructor(opts: {
    roomCode: string;
    onMessage: (playerId: string, msg: ClientToHostMessage) => void;
    onDisconnect: (playerId: string) => void;
    onStatusChange: (status: ConnectionStatus, errorMsg?: string) => void;
    onRoomCodeCollision?: () => void;
  }) {
    this.roomCode = opts.roomCode;
    this.onMessage = opts.onMessage;
    this.onDisconnect = opts.onDisconnect;
    this.onStatusChange = opts.onStatusChange;
    this.onRoomCodeCollision = opts.onRoomCodeCollision;
  }

  start(): void {
    this.destroyed = false;
    this.onStatusChange('connecting');

    // Canal local multi-onglets (utile en test local ou hors-ligne sur un même appareil)
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`botc_bc_${this.roomCode.toUpperCase()}`);
      this.bc.onmessage = (ev: MessageEvent<BroadcastEnvelope>) => {
        const data = ev.data;
        if (!data || data.target !== 'host' || !data.fromPlayerId) return;
        const msg = data.payload as ClientToHostMessage;
        if (msg.type === 'PING') {
          this.sendToPlayer(data.fromPlayerId, { type: 'PONG', timestamp: Date.now() });
          return;
        }
        this.onMessage(data.fromPlayerId, msg);
      };
    }

    try {
      const peerId = roomCodeToPeerId(this.roomCode);
      const peer = new Peer(peerId, PEER_OPTIONS);
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed) return;
        this.onStatusChange('online');
      });

      peer.on('connection', (conn) => {
        if (this.destroyed) {
          conn.close();
          return;
        }
        this.handleIncomingConnection(conn);
      });

      peer.on('disconnected', () => {
        if (this.destroyed) return;
        this.onStatusChange('reconnecting');
        setTimeout(() => {
          if (!this.destroyed && this.peer && this.peer.disconnected && !this.peer.destroyed) {
            try {
              this.peer.reconnect();
            } catch {
              // ignore
            }
          }
        }, 1500);
      });

      peer.on('error', (err: Error & { type?: string }) => {
        if (this.destroyed) return;
        if (err.type === 'unavailable-id' && this.onRoomCodeCollision) {
          this.onRoomCodeCollision();
          return;
        }
        // Si pas d'internet pour le signaling PeerJS, le canal local reste opérationnel
        this.onStatusChange(
          this.peer?.open ? 'online' : 'error',
          err.message || 'Erreur de signalisation WebRTC'
        );
      });
    } catch (e) {
      this.onStatusChange('error', e instanceof Error ? e.message : 'Erreur WebRTC');
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
  }

  private handleVisibility = () => {
    if (document.visibilityState === 'visible' && !this.destroyed) {
      if (this.peer && this.peer.disconnected && !this.peer.destroyed) {
        this.onStatusChange('reconnecting');
        try {
          this.peer.reconnect();
        } catch {
          // ignore
        }
      }
    }
  };

  private handleIncomingConnection(conn: DataConnection): void {
    this.pendingConnections.add(conn);
    let boundPlayerId: string | null = null;

    conn.on('data', (raw) => {
      const msg = raw as ClientToHostMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      const pid = msg.playerId;
      if (pid) {
        if (boundPlayerId !== pid) {
          boundPlayerId = pid;
          this.pendingConnections.delete(conn);
          const existing = this.connectionsByPlayerId.get(pid);
          if (existing && existing !== conn) {
            try {
              existing.close();
            } catch {
              // ignore
            }
          }
          this.connectionsByPlayerId.set(pid, conn);
        }
      }

      if (msg.type === 'PING' && boundPlayerId) {
        this.sendToPlayer(boundPlayerId, { type: 'PONG', timestamp: Date.now() });
        return;
      }

      if (boundPlayerId) {
        this.onMessage(boundPlayerId, msg);
      }
    });

    const cleanup = () => {
      this.pendingConnections.delete(conn);
      if (boundPlayerId && this.connectionsByPlayerId.get(boundPlayerId) === conn) {
        this.connectionsByPlayerId.delete(boundPlayerId);
        this.onDisconnect(boundPlayerId);
      }
    };

    conn.on('close', cleanup);
    conn.on('error', cleanup);
  }

  sendToPlayer(playerId: string, message: HostToClientMessage): void {
    const conn = this.connectionsByPlayerId.get(playerId);
    if (conn && conn.open) {
      try {
        conn.send(message);
      } catch {
        // fallback or wait for reconnect
      }
    }
    if (this.bc) {
      const env: BroadcastEnvelope = {
        target: playerId,
        payload: message,
      };
      this.bc.postMessage(env);
    }
  }

  kickPlayer(playerId: string, reason = 'Retiré de la partie par le Conteur.'): void {
    this.sendToPlayer(playerId, { type: 'KICKED', reason });
    const conn = this.connectionsByPlayerId.get(playerId);
    if (conn) {
      this.connectionsByPlayerId.delete(playerId);
      setTimeout(() => {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }, 150);
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibility);
    }
    for (const conn of this.connectionsByPlayerId.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    for (const conn of this.pendingConnections) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connectionsByPlayerId.clear();
    this.pendingConnections.clear();
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }
}

/**
 * Contrôleur réseau Client (Joueur).
 * Se connecte en pair-à-pair au téléphone du Conteur à partir du code de salon,
 * avec battement de cœur (heartbeat) et reconnexion automatique au déverrouillage de l'écran.
 */
export class PlayerPeerClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private bc: BroadcastChannel | null = null;
  private bcConnected = false;
  private destroyed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastPongAt = 0;

  private roomCode: string;
  private playerId: string;
  private playerName: string;
  private onMessage: (msg: HostToClientMessage) => void;
  private onStatusChange: (status: ConnectionStatus, detail?: string) => void;

  constructor(opts: {
    roomCode: string;
    playerId: string;
    playerName: string;
    onMessage: (msg: HostToClientMessage) => void;
    onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  }) {
    this.roomCode = opts.roomCode.trim().toUpperCase();
    this.playerId = opts.playerId;
    this.playerName = opts.playerName.trim();
    this.onMessage = opts.onMessage;
    this.onStatusChange = opts.onStatusChange;
  }

  start(): void {
    this.destroyed = false;
    this.onStatusChange('connecting');

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`botc_bc_${this.roomCode}`);
      this.bc.onmessage = (ev: MessageEvent<BroadcastEnvelope>) => {
        const data = ev.data;
        if (!data || data.target !== this.playerId) return;
        const msg = data.payload as HostToClientMessage;
        this.lastPongAt = Date.now();
        if (!this.bcConnected && (!this.conn || !this.conn.open)) {
          this.bcConnected = true;
          this.onStatusChange('online');
        }
        if (msg.type === 'PONG') return;
        this.onMessage(msg);
      };
      // Tenter immédiatement une jonction locale au cas où l'hôte est sur le même appareil
      this.sendViaBroadcast({
        type: 'JOIN_REQUEST',
        playerId: this.playerId,
        name: this.playerName,
      });
    }

    this.connectPeer();

    this.heartbeatTimer = setInterval(() => {
      if (this.destroyed) return;
      this.send({ type: 'PING', playerId: this.playerId });
      if (
        this.conn &&
        this.conn.open &&
        this.lastPongAt > 0 &&
        Date.now() - this.lastPongAt > 22000
      ) {
        // Connexion silencieusement figée après mise en veille mobile -> reconnecter
        this.scheduleReconnect(300);
      }
    }, 7000);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleVisibility);
    }
  }

  private handleVisibility = () => {
    if (this.destroyed) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (!this.conn || !this.conn.open) {
      this.reconnectNow();
    } else {
      this.send({
        type: 'JOIN_REQUEST',
        playerId: this.playerId,
        name: this.playerName,
      });
    }
  };

  reconnectNow(): void {
    if (this.destroyed) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.sendViaBroadcast({
      type: 'JOIN_REQUEST',
      playerId: this.playerId,
      name: this.playerName,
    });
    this.connectPeer();
  }

  private connectPeer(): void {
    if (this.destroyed) return;

    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    if (!this.bcConnected) {
      this.onStatusChange('connecting');
    }

    try {
      const peer = new Peer(PEER_OPTIONS);
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed || this.peer !== peer) return;
        const hostPeerId = roomCodeToPeerId(this.roomCode);
        const conn = peer.connect(hostPeerId, { reliable: true });
        this.conn = conn;

        conn.on('open', () => {
          if (this.destroyed) return;
          this.lastPongAt = Date.now();
          this.onStatusChange('online');
          conn.send({
            type: 'JOIN_REQUEST',
            playerId: this.playerId,
            name: this.playerName,
          } satisfies ClientToHostMessage);
        });

        conn.on('data', (raw) => {
          const msg = raw as HostToClientMessage;
          if (!msg || typeof msg !== 'object' || !('type' in msg)) return;
          this.lastPongAt = Date.now();
          if (msg.type === 'PONG') return;
          this.onMessage(msg);
        });

        conn.on('close', () => {
          if (this.destroyed) return;
          if (!this.bcConnected) {
            this.onStatusChange('reconnecting', 'Connexion interrompue, reconnexion…');
          }
          this.scheduleReconnect(2000);
        });

        conn.on('error', () => {
          if (this.destroyed) return;
          this.scheduleReconnect(2500);
        });
      });

      peer.on('error', (err: Error & { type?: string }) => {
        if (this.destroyed) return;
        if (this.bcConnected) return; // Connecté localement
        const detail =
          err.type === 'peer-unavailable'
            ? `Salon « ${this.roomCode} » introuvable ou Conteur hors-ligne.`
            : err.message || 'Erreur de connexion pair-à-pair.';
        this.onStatusChange('reconnecting', detail);
        this.scheduleReconnect(3000);
      });
    } catch (e) {
      if (!this.bcConnected) {
        this.onStatusChange('error', e instanceof Error ? e.message : 'Erreur WebRTC');
      }
      this.scheduleReconnect(3500);
    }
  }

  private scheduleReconnect(delayMs: number): void {
    if (this.destroyed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connectPeer();
    }, delayMs);
  }

  private sendViaBroadcast(message: ClientToHostMessage): void {
    if (!this.bc) return;
    const env: BroadcastEnvelope = {
      target: 'host',
      fromPlayerId: this.playerId,
      payload: message,
    };
    this.bc.postMessage(env);
  }

  send(message: ClientToHostMessage): boolean {
    let sent = false;
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(message);
        sent = true;
      } catch {
        // fallback below
      }
    }
    if (this.bc) {
      this.sendViaBroadcast(message);
      if (this.bcConnected) sent = true;
    }
    return sent;
  }

  destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibility);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleVisibility);
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }
}
