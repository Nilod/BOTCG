import Peer, { DataConnection } from 'peerjs';
import {
  ClientToHostMessage,
  HostToClientMessage,
} from '../types/game';
import {
  deriveRoomTopicHash,
  MultiBrokerMqttPool,
} from './mqttLite';
import {
  isLocalOfflineServerMode,
  LocalWebSocketTransport,
} from './localServerBridge';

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
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  },
};

interface WireEnvelope {
  v: 2;
  id: string;
  from: 'host' | string;
  to: 'host' | 'all' | string;
  msg: ClientToHostMessage | HostToClientMessage | { type: 'HOST_READY' };
}

function makePacketId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

class PacketDeduplicator {
  private seen = new Set<string>();
  private queue: string[] = [];
  private maxSize = 500;

  isDuplicate(id: string | undefined): boolean {
    if (!id) return false;
    if (this.seen.has(id)) return true;
    this.seen.add(id);
    this.queue.push(id);
    if (this.queue.length > this.maxSize) {
      const oldest = this.queue.shift();
      if (oldest) this.seen.delete(oldest);
    }
    return false;
  }
}

/**
 * Contrôleur réseau Hôte (Conteur) — Architecture Hybride Triple-Transport :
 * 1. Relais WebSocket TLS chiffré AES-GCM (MQTT-over-WSS multi-courtiers) :
 *    traverse 100 % des partages de connexion 4G/5G (iPhone / Android), CGNAT symétriques
 *    et pare-feux mobiles sans serveur personnel.
 * 2. WebRTC pair-à-pair direct (PeerJS) : latence minimale sur WiFi domestique.
 * 3. BroadcastChannel : instantané entre onglets d'un même appareil.
 */
export class HostPeerServer {
  private peer: Peer | null = null;
  private peerOpen = false;
  private peerEverOpened = false;
  private peerRetryTimer: ReturnType<typeof setTimeout> | null = null;

  private mqttPool: MultiBrokerMqttPool | null = null;
  private mqttReady = false;
  private localWs: LocalWebSocketTransport | null = null;
  private localWsReady = false;

  private connectionsByPlayerId = new Map<string, DataConnection>();
  private pendingConnections = new Set<DataConnection>();
  private lastSeenByPlayerId = new Map<string, number>();
  private disconnectedPlayers = new Set<string>();
  private presenceTimer: ReturnType<typeof setInterval> | null = null;

  private bc: BroadcastChannel | null = null;
  private dedup = new PacketDeduplicator();
  private destroyed = false;
  private startedAt = 0;

  private roomCode: string;
  private allowInitialCodeRotation: boolean;
  private topicHash: string;
  private hostTopic: string;
  private broadcastTopic: string;

  private onMessage: (playerId: string, msg: ClientToHostMessage) => void;
  private onDisconnect: (playerId: string) => void;
  private onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  private onRoomCodeCollision?: () => void;

  constructor(opts: {
    roomCode: string;
    allowInitialCodeRotation?: boolean;
    onMessage: (playerId: string, msg: ClientToHostMessage) => void;
    onDisconnect: (playerId: string) => void;
    onStatusChange: (status: ConnectionStatus, detail?: string) => void;
    onRoomCodeCollision?: () => void;
  }) {
    this.roomCode = opts.roomCode.trim().toUpperCase();
    this.allowInitialCodeRotation = opts.allowInitialCodeRotation ?? false;
    this.topicHash = deriveRoomTopicHash(this.roomCode);
    this.hostTopic = `botc-grim/${this.topicHash}/to-host`;
    this.broadcastTopic = `botc-grim/${this.topicHash}/to-all`;

    this.onMessage = opts.onMessage;
    this.onDisconnect = opts.onDisconnect;
    this.onStatusChange = opts.onStatusChange;
    this.onRoomCodeCollision = opts.onRoomCodeCollision;
  }

  private clientTopic(playerId: string): string {
    return `botc-grim/${this.topicHash}/to-client/${playerId}`;
  }

  start(): void {
    this.destroyed = false;
    this.startedAt = Date.now();
    this.onStatusChange('connecting', 'Ouverture du salon…');

    // 1. Canal local multi-onglets
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`botc_bc_${this.roomCode}`);
      this.bc.onmessage = (ev: MessageEvent<WireEnvelope>) => {
        const env = ev.data;
        if (!env || env.v !== 2 || env.to !== 'host') return;
        this.processIncomingEnvelope(env);
      };
    }

    if (isLocalOfflineServerMode()) {
      // Mode 100 % Hors-Ligne (Serveur local Android Wi-Fi / Partage de connexion sans Internet)
      this.localWs = new LocalWebSocketTransport({
        roomCode: this.roomCode,
        role: 'host',
        onEnvelope: (raw) => {
          const env = raw as WireEnvelope;
          if (!env || env.v !== 2 || env.to !== 'host') return;
          this.processIncomingEnvelope(env);
        },
        onClientDisconnected: (pid) => {
          if (!this.disconnectedPlayers.has(pid)) {
            this.disconnectedPlayers.add(pid);
            this.onDisconnect(pid);
          }
        },
        onReadyChange: (ready) => {
          if (this.destroyed) return;
          const becameReady = !this.localWsReady && ready;
          this.localWsReady = ready;
          this.emitAggregatedStatus();
          if (becameReady) {
            this.announceHostReady();
          }
        },
      });
      this.localWs.start();
    } else {
      // 2. Relais WebSocket TLS chiffré (passe tous les partages de connexion 4G/5G)
      this.mqttPool = new MultiBrokerMqttPool({
        roomCode: this.roomCode,
        topics: [this.hostTopic],
        onJsonMessage: (_topic, parsed) => {
          const env = parsed as WireEnvelope;
          if (!env || env.v !== 2 || env.to !== 'host') return;
          this.processIncomingEnvelope(env);
        },
        onAnyBrokerReadyChange: (ready) => {
          if (this.destroyed) return;
          const becameReady = !this.mqttReady && ready;
          this.mqttReady = ready;
          this.emitAggregatedStatus();
          if (becameReady) {
            this.announceHostReady();
          }
        },
      });
      this.mqttPool.start();

      // 3. WebRTC PeerJS en complément
      this.startPeerJs();
    }

    // 4. Surveillance de présence multi-transport & maintien en vie
    this.presenceTimer = setInterval(() => {
      if (this.destroyed) return;
      const now = Date.now();
      for (const [pid, lastSeen] of this.lastSeenByPlayerId.entries()) {
        if (now - lastSeen > 25000 && !this.disconnectedPlayers.has(pid)) {
          const rtcConn = this.connectionsByPlayerId.get(pid);
          if (!rtcConn || !rtcConn.open) {
            this.disconnectedPlayers.add(pid);
            this.onDisconnect(pid);
          }
        }
      }
      if (this.localWs) {
        this.localWs.reconnectNow();
      } else {
        // Vérification périodique des sockets hôtes après bascule réseau / partage de connexion
        this.mqttPool?.reconnectAll();
        if (!this.peerOpen) {
          this.ensurePeerJsAlive();
        }
      }
    }, 6000);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleWakeUp);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleWakeUp);
      window.addEventListener('pageshow', this.handleWakeUp);
      window.addEventListener('focus', this.handleWakeUp);
    }
  }

  private emitAggregatedStatus(): void {
    if (this.destroyed) return;
    if (this.localWsReady) {
      this.onStatusChange('online', 'Serveur Wi-Fi local hors-ligne actif');
    } else if (this.mqttReady && this.peerOpen) {
      this.onStatusChange('online', 'Prêt (Relais mobile 4G/WiFi + P2P actifs)');
    } else if (this.mqttReady) {
      this.onStatusChange('online', 'Prêt (Relais mobile 4G/Partage de connexion actif)');
    } else if (this.peerOpen) {
      this.onStatusChange('online', 'Prêt (WebRTC P2P actif)');
    } else {
      this.onStatusChange('reconnecting', 'Reconnexion au réseau…');
    }
  }

  private announceHostReady(): void {
    const env: WireEnvelope = {
      v: 2,
      id: makePacketId(),
      from: 'host',
      to: 'all',
      msg: { type: 'HOST_READY' },
    };
    this.localWs?.sendEnvelope(env);
    this.mqttPool?.publishJson(this.broadcastTopic, env);
    this.bc?.postMessage(env);
  }

  private handleWakeUp = () => {
    if (this.destroyed) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (this.localWs) {
      this.localWs.reconnectNow();
    } else {
      this.mqttPool?.reconnectAll();
      this.ensurePeerJsAlive();
    }
    setTimeout(() => {
      if (!this.destroyed) this.announceHostReady();
    }, 400);
  };

  private startPeerJs(): void {
    if (this.destroyed) return;
    if (this.peerRetryTimer) {
      clearTimeout(this.peerRetryTimer);
      this.peerRetryTimer = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.peerOpen = false;

    try {
      const peerId = roomCodeToPeerId(this.roomCode);
      const peer = new Peer(peerId, PEER_OPTIONS);
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed || this.peer !== peer) return;
        this.peerOpen = true;
        this.peerEverOpened = true;
        this.emitAggregatedStatus();
        this.announceHostReady();
      });

      peer.on('connection', (conn) => {
        if (this.destroyed) {
          conn.close();
          return;
        }
        this.handleIncomingRtcConnection(conn);
      });

      peer.on('disconnected', () => {
        if (this.destroyed || this.peer !== peer) return;
        this.peerOpen = false;
        this.emitAggregatedStatus();
        this.schedulePeerReconnect(2000);
      });

      peer.on('error', (err: Error & { type?: string }) => {
        if (this.destroyed || this.peer !== peer) return;
        this.peerOpen = false;

        // Ne changer le code salon QUE s'il s'agit d'une vraie collision à la création initiale
        // (jamais lors d'une reconnexion après verrouillage ou partage de connexion !)
        if (
          err.type === 'unavailable-id' &&
          this.allowInitialCodeRotation &&
          !this.peerEverOpened &&
          Date.now() - this.startedAt < 5000 &&
          this.lastSeenByPlayerId.size === 0 &&
          this.onRoomCodeCollision
        ) {
          this.onRoomCodeCollision();
          return;
        }

        this.emitAggregatedStatus();
        this.schedulePeerReconnect(4500);
      });
    } catch {
      this.emitAggregatedStatus();
      this.schedulePeerReconnect(5000);
    }
  }

  private ensurePeerJsAlive(): void {
    if (this.destroyed || this.peerOpen) return;
    if (this.peer && this.peer.disconnected && !this.peer.destroyed) {
      try {
        this.peer.reconnect();
        return;
      } catch {
        // recréer ci-dessous
      }
    }
    if (!this.peer || this.peer.destroyed) {
      this.startPeerJs();
    }
  }

  private schedulePeerReconnect(delayMs: number): void {
    if (this.destroyed || this.peerRetryTimer) return;
    this.peerRetryTimer = setTimeout(() => {
      this.peerRetryTimer = null;
      this.ensurePeerJsAlive();
    }, delayMs);
  }

  private handleIncomingRtcConnection(conn: DataConnection): void {
    this.pendingConnections.add(conn);
    let boundPlayerId: string | null = null;

    conn.on('data', (raw) => {
      if (!raw || typeof raw !== 'object') return;

      // Compatibilité enveloppe v2 et message brut
      let env: WireEnvelope;
      if ('v' in (raw as WireEnvelope) && (raw as WireEnvelope).v === 2) {
        env = raw as WireEnvelope;
      } else {
        const legacy = raw as ClientToHostMessage;
        if (!('type' in legacy)) return;
        env = {
          v: 2,
          id: makePacketId(),
          from: legacy.playerId,
          to: 'host',
          msg: legacy,
        };
      }

      const pid = env.from;
      if (pid && pid !== 'host' && boundPlayerId !== pid) {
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

      this.processIncomingEnvelope(env);
    });

    const cleanup = () => {
      this.pendingConnections.delete(conn);
      if (boundPlayerId && this.connectionsByPlayerId.get(boundPlayerId) === conn) {
        this.connectionsByPlayerId.delete(boundPlayerId);
        // Ne pas déconnecter immédiatement le joueur s'il communique toujours via le relais WSS !
        if (!this.mqttReady) {
          this.disconnectedPlayers.add(boundPlayerId);
          this.onDisconnect(boundPlayerId);
        }
      }
    };

    conn.on('close', cleanup);
    conn.on('error', cleanup);
  }

  private processIncomingEnvelope(env: WireEnvelope): void {
    if (this.destroyed) return;
    if (this.dedup.isDuplicate(env.id)) return;
    const msg = env.msg;
    if (!msg || msg.type === 'HOST_READY') return;

    const clientMsg = msg as ClientToHostMessage;
    const pid = clientMsg.playerId || env.from;
    if (!pid || pid === 'host') return;

    const wasDisconnected = this.disconnectedPlayers.has(pid);
    this.lastSeenByPlayerId.set(pid, Date.now());
    this.disconnectedPlayers.delete(pid);

    if (clientMsg.type === 'PING') {
      this.sendToPlayer(pid, { type: 'PONG', timestamp: Date.now() });
      // Si le joueur était marqué hors-ligne et revient via PING, notifier l'app pour rafraîchir son statut
      if (wasDisconnected && clientMsg.name) {
        this.onMessage(pid, {
          type: 'JOIN_REQUEST',
          playerId: pid,
          name: clientMsg.name,
        });
      }
      return;
    }

    this.onMessage(pid, clientMsg);
  }

  sendToPlayer(playerId: string, message: HostToClientMessage): void {
    const env: WireEnvelope = {
      v: 2,
      id: makePacketId(),
      from: 'host',
      to: playerId,
      msg: message,
    };

    // 0. Envoi direct via le serveur Wi-Fi local Android (hors-ligne)
    this.localWs?.sendEnvelope(env);

    // 1. Envoi WebRTC direct s'il est ouvert
    const conn = this.connectionsByPlayerId.get(playerId);
    if (conn && conn.open) {
      try {
        conn.send(env);
      } catch {
        // le relais WSS prend le relais
      }
    }

    // 2. Envoi via relais WSS chiffré (garantit la réception en partage de connexion 4G/5G)
    this.mqttPool?.publishJson(this.clientTopic(playerId), env);

    // 3. Envoi local multi-onglets
    this.bc?.postMessage(env);
  }

  kickPlayer(playerId: string, reason = 'Retiré de la partie par le Conteur.'): void {
    this.sendToPlayer(playerId, { type: 'KICKED', reason });
    this.lastSeenByPlayerId.delete(playerId);
    this.disconnectedPlayers.delete(playerId);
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
    if (this.peerRetryTimer) {
      clearTimeout(this.peerRetryTimer);
      this.peerRetryTimer = null;
    }
    if (this.presenceTimer) {
      clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleWakeUp);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleWakeUp);
      window.removeEventListener('pageshow', this.handleWakeUp);
      window.removeEventListener('focus', this.handleWakeUp);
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
    this.localWs?.destroy();
    this.localWs = null;
    this.mqttPool?.destroy();
    this.mqttPool = null;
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
 * Contrôleur réseau Client (Joueur) — Architecture Hybride Triple-Transport.
 * Maintient une boucle d'inscription tant que le premier STATE_SYNC n'a pas été reçu,
 * et bascule de façon transparente entre WebRTC et le relais WSS chiffré.
 */
export class PlayerPeerClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private rtcOpen = false;
  private rtcConnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  private mqttPool: MultiBrokerMqttPool | null = null;
  private mqttReady = false;
  private localWs: LocalWebSocketTransport | null = null;
  private localWsReady = false;

  private bc: BroadcastChannel | null = null;
  private bcConnected = false;

  private dedup = new PacketDeduplicator();
  private destroyed = false;
  private hasSyncedWithHost = false;
  private lastHostTrafficAt = 0;
  private joinRetryTimer: ReturnType<typeof setInterval> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  private roomCode: string;
  private playerId: string;
  private playerName: string;
  private topicHash: string;
  private hostTopic: string;
  private myTopic: string;
  private broadcastTopic: string;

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
    this.topicHash = deriveRoomTopicHash(this.roomCode);
    this.hostTopic = `botc-grim/${this.topicHash}/to-host`;
    this.myTopic = `botc-grim/${this.topicHash}/to-client/${this.playerId}`;
    this.broadcastTopic = `botc-grim/${this.topicHash}/to-all`;

    this.onMessage = opts.onMessage;
    this.onStatusChange = opts.onStatusChange;
  }

  start(): void {
    this.destroyed = false;
    this.hasSyncedWithHost = false;
    this.onStatusChange('connecting', `Recherche du salon ${this.roomCode}…`);

    // 1. BroadcastChannel local
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`botc_bc_${this.roomCode}`);
      this.bc.onmessage = (ev: MessageEvent<WireEnvelope>) => {
        const env = ev.data;
        if (!env || env.v !== 2) return;
        if (env.to !== this.playerId && env.to !== 'all') return;
        this.bcConnected = true;
        this.processIncomingEnvelope(env);
      };
      this.sendJoinRequest();
    }

    if (isLocalOfflineServerMode()) {
      // Mode 100 % Hors-Ligne (Connecté en Wi-Fi direct au téléphone Android du Conteur)
      this.localWs = new LocalWebSocketTransport({
        roomCode: this.roomCode,
        role: 'player',
        playerId: this.playerId,
        onEnvelope: (raw) => {
          const env = raw as WireEnvelope;
          if (!env || env.v !== 2) return;
          if (env.to !== this.playerId && env.to !== 'all') return;
          this.processIncomingEnvelope(env);
        },
        onReadyChange: (ready) => {
          if (this.destroyed) return;
          const becameReady = !this.localWsReady && ready;
          this.localWsReady = ready;
          this.updateStatusIndicator();
          if (becameReady) {
            this.sendJoinRequest();
          }
        },
      });
      this.localWs.start();
    } else {
      // 2. Relais WebSocket TLS chiffré (fonctionne en partage de connexion mobile 4G/5G)
      this.mqttPool = new MultiBrokerMqttPool({
        roomCode: this.roomCode,
        topics: [this.myTopic, this.broadcastTopic],
        onJsonMessage: (_topic, parsed) => {
          const env = parsed as WireEnvelope;
          if (!env || env.v !== 2) return;
          if (env.to !== this.playerId && env.to !== 'all') return;
          this.processIncomingEnvelope(env);
        },
        onAnyBrokerReadyChange: (ready) => {
          if (this.destroyed) return;
          const becameReady = !this.mqttReady && ready;
          this.mqttReady = ready;
          this.updateStatusIndicator();
          if (becameReady) {
            this.sendJoinRequest();
          }
        },
      });
      this.mqttPool.start();

      // 3. WebRTC PeerJS
      this.connectPeerJs();
    }

    // 4. Boucle rapide d'adhésion : renvoie JOIN_REQUEST toutes les 2.5s tant qu'on n'a pas reçu STATE_SYNC
    this.joinRetryTimer = setInterval(() => {
      if (this.destroyed) return;
      if (!this.hasSyncedWithHost) {
        if (this.localWs) {
          this.localWs.reconnectNow();
        } else {
          this.mqttPool?.reconnectAll();
        }
        if (this.localWsReady || this.mqttReady || this.rtcOpen || this.bc) {
          this.sendJoinRequest();
        }
      }
    }, 2500);

    // 5. Heartbeat continu une fois connecté
    this.heartbeatTimer = setInterval(() => {
      if (this.destroyed) return;
      this.send({
        type: 'PING',
        playerId: this.playerId,
        name: this.playerName,
      });

      if (
        this.hasSyncedWithHost &&
        this.lastHostTrafficAt > 0 &&
        Date.now() - this.lastHostTrafficAt > 20000
      ) {
        // Plus de réponse du Conteur depuis 20s -> relancer les transports et redemander un sync
        this.hasSyncedWithHost = false;
        this.updateStatusIndicator();
        if (this.localWs) {
          this.localWs.reconnectNow();
        } else {
          this.mqttPool?.reconnectAll();
          if (!this.rtcOpen) this.scheduleRtcReconnect(300);
        }
        this.sendJoinRequest();
      }
    }, 6000);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleWakeUp);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleWakeUp);
      window.addEventListener('pageshow', this.handleWakeUp);
      window.addEventListener('focus', this.handleWakeUp);
    }
  }

  private updateStatusIndicator(customDetail?: string): void {
    if (this.destroyed) return;
    if (
      this.hasSyncedWithHost &&
      (this.localWsReady || this.mqttReady || this.rtcOpen || this.bcConnected)
    ) {
      this.onStatusChange('online');
      return;
    }
    if (this.localWsReady || this.mqttReady || this.rtcOpen) {
      this.onStatusChange(
        'connecting',
        customDetail ||
          `Connecté au serveur — en attente du salon « ${this.roomCode} » (vérifiez le code affiché par le Conteur)…`
      );
      return;
    }
    this.onStatusChange(
      'reconnecting',
      customDetail || 'Connexion au réseau Wi-Fi…'
    );
  }

  private handleWakeUp = () => {
    if (this.destroyed) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (this.localWs) {
      this.localWs.reconnectNow();
    } else {
      this.mqttPool?.reconnectAll();
      if (!this.rtcOpen) {
        this.connectPeerJs();
      }
    }
    this.sendJoinRequest();
  };

  reconnectNow(): void {
    if (this.destroyed) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.localWs) {
      this.localWs.reconnectNow();
    } else {
      this.mqttPool?.reconnectAll();
      this.connectPeerJs();
    }
    this.sendJoinRequest();
  }

  private sendJoinRequest(): void {
    this.send({
      type: 'JOIN_REQUEST',
      playerId: this.playerId,
      name: this.playerName,
    });
  }

  private processIncomingEnvelope(env: WireEnvelope): void {
    if (this.destroyed) return;
    if (this.dedup.isDuplicate(env.id)) return;
    const msg = env.msg;
    if (!msg) return;

    this.lastHostTrafficAt = Date.now();

    if (msg.type === 'HOST_READY') {
      // Le Conteur vient d'ouvrir ou réveiller son salon : répondre immédiatement !
      this.sendJoinRequest();
      return;
    }

    if (msg.type === 'PONG') {
      if (this.hasSyncedWithHost) {
        this.onStatusChange('online');
      }
      return;
    }

    if (msg.type === 'STATE_SYNC') {
      this.hasSyncedWithHost = true;
      this.onStatusChange('online');
    }

    this.onMessage(msg as HostToClientMessage);
  }

  private connectPeerJs(): void {
    if (this.destroyed) return;
    if (this.rtcConnectTimeout) {
      clearTimeout(this.rtcConnectTimeout);
      this.rtcConnectTimeout = null;
    }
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
    this.rtcOpen = false;

    try {
      const peer = new Peer(PEER_OPTIONS);
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed || this.peer !== peer) return;
        const hostPeerId = roomCodeToPeerId(this.roomCode);
        // serialization: 'json' évite les incompatibilités binaires Firefox <-> Chrome sur RTCDataChannel
        const conn = peer.connect(hostPeerId, {
          reliable: true,
          serialization: 'json',
        });
        this.conn = conn;

        // Timeout si ICE WebRTC est bloqué par le CGNAT 4G / partage de connexion
        this.rtcConnectTimeout = setTimeout(() => {
          if (!this.rtcOpen && this.conn === conn) {
            try {
              conn.close();
            } catch {
              // ignore
            }
            this.scheduleRtcReconnect(6000);
          }
        }, 8000);

        conn.on('open', () => {
          if (this.destroyed || this.conn !== conn) return;
          if (this.rtcConnectTimeout) {
            clearTimeout(this.rtcConnectTimeout);
            this.rtcConnectTimeout = null;
          }
          this.rtcOpen = true;
          this.updateStatusIndicator();
          this.sendJoinRequest();
        });

        conn.on('data', (raw) => {
          if (!raw || typeof raw !== 'object') return;
          if ('v' in (raw as WireEnvelope) && (raw as WireEnvelope).v === 2) {
            this.processIncomingEnvelope(raw as WireEnvelope);
          } else if ('type' in (raw as HostToClientMessage)) {
            this.processIncomingEnvelope({
              v: 2,
              id: makePacketId(),
              from: 'host',
              to: this.playerId,
              msg: raw as HostToClientMessage,
            });
          }
        });

        conn.on('close', () => {
          if (this.destroyed) return;
          this.rtcOpen = false;
          this.updateStatusIndicator();
          this.scheduleRtcReconnect(4500);
        });

        conn.on('error', () => {
          if (this.destroyed) return;
          this.rtcOpen = false;
          this.scheduleRtcReconnect(5000);
        });
      });

      peer.on('error', () => {
        if (this.destroyed) return;
        this.rtcOpen = false;
        this.updateStatusIndicator();
        this.scheduleRtcReconnect(6000);
      });
    } catch {
      this.scheduleRtcReconnect(6000);
    }
  }

  private scheduleRtcReconnect(delayMs: number): void {
    if (this.destroyed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.rtcOpen) {
        this.connectPeerJs();
      }
    }, delayMs);
  }

  send(message: ClientToHostMessage): boolean {
    const env: WireEnvelope = {
      v: 2,
      id: makePacketId(),
      from: this.playerId,
      to: 'host',
      msg: message,
    };

    let sent = false;

    if (this.localWs && this.localWsReady) {
      if (this.localWs.sendEnvelope(env)) {
        sent = true;
      }
    }

    if (this.conn && this.conn.open && this.rtcOpen) {
      try {
        this.conn.send(env);
        sent = true;
      } catch {
        // fallback WSS
      }
    }

    if (this.mqttPool && this.mqttReady) {
      this.mqttPool.publishJson(this.hostTopic, env);
      sent = true;
    }

    if (this.bc) {
      this.bc.postMessage(env);
      if (this.bcConnected) sent = true;
    }

    return sent;
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rtcConnectTimeout) {
      clearTimeout(this.rtcConnectTimeout);
      this.rtcConnectTimeout = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.joinRetryTimer) {
      clearInterval(this.joinRetryTimer);
      this.joinRetryTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleWakeUp);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleWakeUp);
      window.removeEventListener('pageshow', this.handleWakeUp);
      window.removeEventListener('focus', this.handleWakeUp);
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    this.localWs?.destroy();
    this.localWs = null;
    this.mqttPool?.destroy();
    this.mqttPool = null;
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
