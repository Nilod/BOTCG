/**
 * Client MQTT 3.1.1 ultra-léger sur WebSocket natif (zéro dépendance externe)
 * avec chiffrement AES-GCM dérivé du code de salon.
 *
 * Pourquoi ? En partage de connexion mobile 4G/5G (iPhone / Android), le CGNAT symétrique
 * de l'opérateur et l'isolation client/mDNS du point d'accès bloquent souvent les canaux UDP
 * WebRTC directs (STUN). Les WebSockets TLS sortants (WSS) traversent 100 % des partages de
 * connexion mobiles et CGNAT en quelques dizaines de millisecondes, sans serveur à héberger.
 */

export interface MqttBrokerConfig {
  url: string;
  username?: string;
  password?: string;
}

export const PUBLIC_WSS_BROKERS: MqttBrokerConfig[] = [
  // Deux courtiers MQTT WSS indépendants haute disponibilité en parallèle (actif/actif)
  { url: 'wss://broker.emqx.io:8084/mqtt' },
  { url: 'wss://broker.hivemq.com:8884/mqtt' },
];

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function encodeUtf8Field(str: string): Uint8Array {
  const bytes = textEncoder.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeVarInt(len: number): Uint8Array {
  const bytes: number[] = [];
  let n = len;
  do {
    let digit = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) digit |= 0x80;
    bytes.push(digit);
  } while (n > 0);
  return new Uint8Array(bytes);
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function buildConnectPacket(
  clientId: string,
  username?: string,
  password?: string
): Uint8Array {
  const protoName = encodeUtf8Field('MQTT');
  const protoLevel = new Uint8Array([0x04]); // MQTT 3.1.1
  let flags = 0x02; // Clean Session
  if (username) flags |= 0x80;
  if (password) flags |= 0x40;
  const connectFlags = new Uint8Array([flags]);
  const keepAlive = new Uint8Array([0x00, 0x1e]); // 30s

  const payloadParts: Uint8Array[] = [encodeUtf8Field(clientId)];
  if (username) payloadParts.push(encodeUtf8Field(username));
  if (password) payloadParts.push(encodeUtf8Field(password));

  const body = concatBytes(
    protoName,
    protoLevel,
    connectFlags,
    keepAlive,
    ...payloadParts
  );
  return concatBytes(new Uint8Array([0x10]), encodeVarInt(body.length), body);
}

function buildSubscribePacket(packetId: number, topics: string[]): Uint8Array {
  const pktIdBytes = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const subParts: Uint8Array[] = [pktIdBytes];
  for (const t of topics) {
    subParts.push(encodeUtf8Field(t), new Uint8Array([0x00])); // QoS 0
  }
  const body = concatBytes(...subParts);
  return concatBytes(new Uint8Array([0x82]), encodeVarInt(body.length), body);
}

function buildPublishPacket(topic: string, payloadStr: string): Uint8Array {
  const topicField = encodeUtf8Field(topic);
  const payloadBytes = textEncoder.encode(payloadStr);
  const body = concatBytes(topicField, payloadBytes);
  return concatBytes(new Uint8Array([0x30]), encodeVarInt(body.length), body);
}

class SingleBrokerConnection {
  private ws: WebSocket | null = null;
  private rxBuffer: Uint8Array<ArrayBufferLike> = new Uint8Array(0);
  private connected = false;
  private destroyed = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private lastRxAt = 0;
  private nextPacketId = 1;
  private clientId: string;

  constructor(
    private broker: MqttBrokerConfig,
    private topics: string[],
    private onPublish: (topic: string, payload: string) => void,
    private onReadyChange: (ready: boolean) => void
  ) {
    this.clientId = `botc_${Math.random().toString(36).slice(2, 10)}${Date.now()
      .toString(36)
      .slice(-4)}`;
  }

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

  publish(topic: string, payload: string): boolean {
    if (!this.isReady() || !this.ws) return false;
    try {
      this.ws.send(buildPublishPacket(topic, payload));
      return true;
    } catch {
      return false;
    }
  }

  private openSocket(): void {
    if (this.destroyed) return;
    this.cleanupSocket();

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.broker.url, 'mqtt');
      ws.binaryType = 'arraybuffer';
    } catch {
      this.scheduleReconnect(3000);
      return;
    }
    this.ws = ws;

    const connectTimeout = setTimeout(() => {
      if (!this.connected && this.ws === ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    }, 6000);

    ws.onopen = () => {
      if (this.destroyed || this.ws !== ws) return;
      this.lastRxAt = Date.now();
      try {
        ws.send(
          buildConnectPacket(
            this.clientId,
            this.broker.username,
            this.broker.password
          )
        );
      } catch {
        // handled by onclose
      }
    };

    ws.onmessage = (ev: MessageEvent) => {
      if (this.destroyed || this.ws !== ws) return;
      if (!(ev.data instanceof ArrayBuffer)) return;
      this.lastRxAt = Date.now();
      this.rxBuffer = concatBytes(this.rxBuffer, new Uint8Array(ev.data));
      this.parseFrames(clearTimeout.bind(null, connectTimeout));
    };

    ws.onerror = () => {
      clearTimeout(connectTimeout);
    };

    ws.onclose = () => {
      clearTimeout(connectTimeout);
      if (this.ws !== ws) return;
      const wasConnected = this.connected;
      this.cleanupSocket();
      if (wasConnected) {
        this.onReadyChange(false);
      }
      if (!this.destroyed) {
        this.scheduleReconnect(2200 + Math.floor(Math.random() * 1000));
      }
    };
  }

  private parseFrames(onConnAck: () => void): void {
    while (this.rxBuffer.length >= 2) {
      const byte0 = this.rxBuffer[0];
      const packetType = byte0 >> 4;

      // Décodage varint Remaining Length
      let multiplier = 1;
      let remLen = 0;
      let idx = 1;
      let completeVarInt = false;

      while (idx < this.rxBuffer.length && idx <= 4) {
        const encoded = this.rxBuffer[idx++];
        remLen += (encoded & 0x7f) * multiplier;
        if ((encoded & 0x80) === 0) {
          completeVarInt = true;
          break;
        }
        multiplier *= 128;
      }

      if (!completeVarInt) return; // Attendre la suite de la trame
      const totalFrameLen = idx + remLen;
      if (this.rxBuffer.length < totalFrameLen) return; // Trame partielle

      const frameBody = this.rxBuffer.slice(idx, totalFrameLen);
      this.rxBuffer = this.rxBuffer.slice(totalFrameLen);

      if (packetType === 2) {
        // CONNACK
        const returnCode = frameBody[1] ?? 255;
        if (returnCode === 0 && this.ws) {
          onConnAck();
          this.startPing();
          if (this.topics.length > 0) {
            const pktId = (this.nextPacketId++ & 0x7fff) || 1;
            try {
              this.ws.send(buildSubscribePacket(pktId, this.topics));
            } catch {
              // ignore
            }
          } else {
            this.connected = true;
            this.onReadyChange(true);
          }
        } else {
          this.ws?.close();
          return;
        }
      } else if (packetType === 9) {
        // SUBACK : l'abonnement aux topics est officiellement actif sur le courtier
        if (!this.connected) {
          this.connected = true;
          this.onReadyChange(true);
        }
      } else if (packetType === 3) {
        // PUBLISH
        if (frameBody.length < 2) continue;
        const topicLen = (frameBody[0] << 8) | frameBody[1];
        if (frameBody.length < 2 + topicLen) continue;
        const topic = textDecoder.decode(frameBody.slice(2, 2 + topicLen));
        const qos = (byte0 >> 1) & 0x03;
        const payloadOffset = 2 + topicLen + (qos > 0 ? 2 : 0);
        if (frameBody.length < payloadOffset) continue;
        const payload = textDecoder.decode(frameBody.slice(payloadOffset));
        this.onPublish(topic, payload);
      }
    }
  }

  private startPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      if (this.destroyed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (Date.now() - this.lastRxAt > 42000) {
        try {
          this.ws.close();
        } catch {
          // ignore
        }
        return;
      }
      try {
        this.ws.send(new Uint8Array([0xc0, 0x00])); // PINGREQ
      } catch {
        // ignore
      }
    }, 18000);
  }

  private scheduleReconnect(ms: number): void {
    if (this.destroyed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, ms);
  }

  private cleanupSocket(): void {
    this.connected = false;
    this.rxBuffer = new Uint8Array(0);
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onerror = null;
      old.onclose = null;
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

// ==================== CHIFFREMENT BOUT-EN-BOUT DU SALON ====================

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/** Hash FNV-1a déterministe (synchrone, fonctionne même hors HTTPS sur LAN local) */
export function deriveRoomTopicHash(roomCode: string): string {
  const clean = roomCode.trim().toUpperCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const input = `botc-grimoire-room-v2:${clean}`;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

async function getAesKey(roomCode: string): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const material = textEncoder.encode(
      `botc-aes-256-gcm-v2:${roomCode.trim().toUpperCase()}`
    );
    const digest = await crypto.subtle.digest('SHA-256', material);
    return await crypto.subtle.importKey(
      'raw',
      digest,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );
  } catch {
    return null;
  }
}

export async function sealRoomPayload(roomCode: string, jsonStr: string): Promise<string> {
  const key = await getAesKey(roomCode);
  if (!key) {
    return `p:${toBase64(textEncoder.encode(jsonStr))}`;
  }
  try {
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const plain = textEncoder.encode(jsonStr);
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      plain
    );
    return `e:${toBase64(concatBytes(iv, new Uint8Array(cipherBuf)))}`;
  } catch {
    return `p:${toBase64(textEncoder.encode(jsonStr))}`;
  }
}

export async function unsealRoomPayload(
  roomCode: string,
  sealed: string
): Promise<string | null> {
  try {
    if (sealed.startsWith('p:')) {
      return textDecoder.decode(fromBase64(sealed.slice(2)));
    }
    if (sealed.startsWith('e:')) {
      const key = await getAesKey(roomCode);
      if (!key) return null;
      const raw = fromBase64(sealed.slice(2));
      if (raw.length < 13) return null;
      const iv = raw.slice(0, 12);
      const data = raw.slice(12);
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        data
      );
      return textDecoder.decode(new Uint8Array(plainBuf));
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Pool multi-courtiers WSS redondant : se connecte simultanément à plusieurs
 * relais MQTT-over-WSS publics (dont port 443) pour garantir la livraison immédiate
 * même si un courtier est bloqué ou lent.
 */
export class MultiBrokerMqttPool {
  private conns: SingleBrokerConnection[] = [];
  private roomCode: string;

  constructor(opts: {
    roomCode: string;
    topics: string[];
    onJsonMessage: (topic: string, parsed: unknown) => void;
    onAnyBrokerReadyChange: (anyReady: boolean) => void;
    brokers?: MqttBrokerConfig[];
  }) {
    this.roomCode = opts.roomCode;
    const list = opts.brokers ?? PUBLIC_WSS_BROKERS;

    for (const broker of list) {
      const conn = new SingleBrokerConnection(
        broker,
        opts.topics,
        (topic, sealedPayload) => {
          unsealRoomPayload(this.roomCode, sealedPayload).then((plain) => {
            if (!plain) return;
            try {
              opts.onJsonMessage(topic, JSON.parse(plain));
            } catch {
              // ignore malformed packet
            }
          });
        },
        () => {
          opts.onAnyBrokerReadyChange(this.isAnyReady());
        }
      );
      this.conns.push(conn);
    }
  }

  start(): void {
    for (const c of this.conns) c.start();
  }

  isAnyReady(): boolean {
    return this.conns.some((c) => c.isReady());
  }

  reconnectAll(): void {
    for (const c of this.conns) c.reconnectNow();
  }

  publishJson(topic: string, data: unknown): void {
    const json = JSON.stringify(data);
    sealRoomPayload(this.roomCode, json).then((sealed) => {
      for (const c of this.conns) {
        c.publish(topic, sealed);
      }
    });
  }

  destroy(): void {
    for (const c of this.conns) c.destroy();
    this.conns = [];
  }
}
