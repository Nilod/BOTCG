package com.grimoire.clocktower.host;

import android.content.res.AssetManager;
import android.util.Base64;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Serveur HTTP/1.1 + WebSocket (RFC 6455) embarqué 100 % autonome (zéro dépendance externe).
 * - Sert l'application web statique depuis assets/web/ aux joueurs connectés au Wi-Fi de l'hôte.
 * - Expose GET /api/local-info pour générer le QR code http://<IP>:<PORT>/?join=<CODE>.
 * - Route en temps réel (< 2 ms) tous les messages WebSocket /ws entre le Conteur et les Joueurs.
 */
public final class EmbeddedGrimoireServer {

    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final int PREFERRED_PORT = 8080;
    private static final int MAX_WS_FRAME_BYTES = 4 * 1024 * 1024;

    private final AssetManager assets;
    private final Map<String, byte[]> assetCache = new ConcurrentHashMap<>();
    private final Set<WsClient> wsClients = new CopyOnWriteArraySet<>();
    private final ExecutorService executor = Executors.newCachedThreadPool();

    private volatile ServerSocket serverSocket;
    private volatile boolean running = false;
    private volatile int boundPort = PREFERRED_PORT;

    private static final class WsClient {
        final Socket socket;
        final OutputStream out;
        final Object writeLock = new Object();
        volatile String room = "";
        volatile String role = ""; // "host" ou "player"
        volatile String playerId = "";
        volatile boolean closed = false;

        WsClient(Socket socket, OutputStream out) {
            this.socket = socket;
            this.out = out;
        }

        void sendText(String text) {
            if (closed) return;
            byte[] payload = text.getBytes(StandardCharsets.UTF_8);
            synchronized (writeLock) {
                if (closed) return;
                try {
                    out.write(0x81); // FIN + opcode TEXT
                    int len = payload.length;
                    if (len <= 125) {
                        out.write(len);
                    } else if (len <= 65535) {
                        out.write(126);
                        out.write((len >> 8) & 0xFF);
                        out.write(len & 0xFF);
                    } else {
                        out.write(127);
                        long l = len;
                        for (int shift = 56; shift >= 0; shift -= 8) {
                            out.write((int) ((l >> shift) & 0xFF));
                        }
                    }
                    out.write(payload);
                    out.flush();
                } catch (IOException e) {
                    closeQuietly();
                }
            }
        }

        void sendControlFrame(int opcode, byte[] payload) {
            if (closed) return;
            synchronized (writeLock) {
                if (closed) return;
                try {
                    int len = Math.min(payload.length, 125);
                    out.write(0x80 | (opcode & 0x0F));
                    out.write(len);
                    if (len > 0) {
                        out.write(payload, 0, len);
                    }
                    out.flush();
                } catch (IOException e) {
                    closeQuietly();
                }
            }
        }

        void closeQuietly() {
            closed = true;
            try {
                socket.close();
            } catch (IOException ignored) {
            }
        }
    }

    public EmbeddedGrimoireServer(AssetManager assets) {
        this.assets = assets;
    }

    public synchronized int start() throws IOException {
        if (running && serverSocket != null && !serverSocket.isClosed()) {
            return boundPort;
        }

        IOException lastErr = null;
        ServerSocket ss = null;
        for (int candidatePort = PREFERRED_PORT; candidatePort <= PREFERRED_PORT + 15; candidatePort++) {
            try {
                ServerSocket attempt = new ServerSocket();
                attempt.setReuseAddress(true);
                attempt.bind(new InetSocketAddress("0.0.0.0", candidatePort), 64);
                ss = attempt;
                boundPort = candidatePort;
                break;
            } catch (IOException e) {
                lastErr = e;
            }
        }

        if (ss == null) {
            throw lastErr != null ? lastErr : new IOException("Impossible d'ouvrir un port local");
        }

        this.serverSocket = ss;
        this.running = true;

        final ServerSocket activeServer = ss;
        executor.execute(() -> {
            while (running && !activeServer.isClosed()) {
                try {
                    Socket client = activeServer.accept();
                    client.setTcpNoDelay(true);
                    executor.execute(() -> handleConnection(client));
                } catch (IOException e) {
                    if (!running) break;
                }
            }
        });

        return boundPort;
    }

    public int getPort() {
        return boundPort;
    }

    public boolean isRunning() {
        return running && serverSocket != null && !serverSocket.isClosed();
    }

    public synchronized void stop() {
        running = false;
        for (WsClient client : wsClients) {
            client.closeQuietly();
        }
        wsClients.clear();
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
            }
            serverSocket = null;
        }
        executor.shutdownNow();
    }

    private void handleConnection(Socket socket) {
        try {
            socket.setSoTimeout(15000);
            InputStream in = new BufferedInputStream(socket.getInputStream());
            OutputStream out = new BufferedOutputStream(socket.getOutputStream());

            String requestLine = readAsciiLine(in);
            if (requestLine == null || requestLine.isEmpty()) {
                socket.close();
                return;
            }

            String[] parts = requestLine.split(" ");
            if (parts.length < 2) {
                socket.close();
                return;
            }

            String method = parts[0].toUpperCase(Locale.ROOT);
            String rawTarget = parts[1];

            Map<String, String> headers = new HashMap<>();
            String headerLine;
            while ((headerLine = readAsciiLine(in)) != null && !headerLine.isEmpty()) {
                int colon = headerLine.indexOf(':');
                if (colon > 0) {
                    String k = headerLine.substring(0, colon).trim().toLowerCase(Locale.ROOT);
                    String v = headerLine.substring(colon + 1).trim();
                    headers.put(k, v);
                }
            }

            String rawPath = rawTarget;
            int qIdx = rawPath.indexOf('?');
            if (qIdx >= 0) {
                rawPath = rawPath.substring(0, qIdx);
            }

            // 1. Upgrade WebSocket (/ws)
            String upgrade = headers.get("upgrade");
            if (upgrade != null && "websocket".equalsIgnoreCase(upgrade)) {
                handleWebSocketUpgrade(socket, in, out, headers);
                return;
            }

            if ("OPTIONS".equals(method)) {
                writeHttpResponse(out, "204 No Content", "text/plain", new byte[0], true);
                socket.close();
                return;
            }

            // 2. Endpoint JSON d'informations IP locales pour le QR code
            if ("/api/local-info".equals(rawPath)) {
                List<NetworkIpDetector.IpCandidate> ips = NetworkIpDetector.detectLocalIps();
                JSONObject json = new JSONObject();
                json.put("localServer", true);
                json.put("port", boundPort);
                json.put("ips", NetworkIpDetector.toJsonArray(ips));
                byte[] body = json.toString().getBytes(StandardCharsets.UTF_8);
                writeHttpResponse(out, "200 OK", "application/json; charset=utf-8", body, false);
                socket.close();
                return;
            }

            // 3. Fichiers statiques de la PWA embarquée (assets/web/...)
            boolean isLoopback = socket.getInetAddress() != null && socket.getInetAddress().isLoopbackAddress();
            serveStaticAsset(out, method, rawPath, isLoopback);
            socket.close();
        } catch (Exception e) {
            try {
                socket.close();
            } catch (IOException ignored) {
            }
        }
    }

    private void serveStaticAsset(OutputStream out, String method, String rawPath, boolean isHostDevice) throws IOException {
        String relPath = rawPath;
        if (relPath == null || relPath.isEmpty() || "/".equals(relPath)) {
            relPath = "index.html";
        } else {
            while (relPath.startsWith("/")) {
                relPath = relPath.substring(1);
            }
        }

        if (relPath.contains("..")) {
            writeHttpResponse(out, "403 Forbidden", "text/plain; charset=utf-8",
                    "Forbidden".getBytes(StandardCharsets.UTF_8), false);
            return;
        }

        byte[] content;
        boolean cacheable = relPath.startsWith("assets/") || relPath.startsWith("icons/");

        if ("index.html".equals(relPath)) {
            byte[] rawHtmlBytes = loadAssetBytes("web/index.html", false);
            if (rawHtmlBytes == null) {
                writeHttpResponse(out, "404 Not Found", "text/plain; charset=utf-8",
                        "index.html introuvable".getBytes(StandardCharsets.UTF_8), false);
                return;
            }
            String html = new String(rawHtmlBytes, StandardCharsets.UTF_8);
            String injectedScript = "<script>window.__BOTC_LOCAL_SERVER__={isLocalServer:true,isHostDevice:"
                    + isHostDevice + ",port:" + boundPort + "};</script>";
            int headClose = html.indexOf("</head>");
            if (headClose >= 0) {
                html = html.substring(0, headClose) + injectedScript + html.substring(headClose);
            } else {
                html = injectedScript + html;
            }
            content = html.getBytes(StandardCharsets.UTF_8);
            cacheable = false;
        } else {
            content = loadAssetBytes("web/" + relPath, cacheable);
            if (content == null) {
                writeHttpResponse(out, "404 Not Found", "text/plain; charset=utf-8",
                        "Not Found".getBytes(StandardCharsets.UTF_8), false);
                return;
            }
        }

        String mime = guessMimeType(relPath);
        byte[] bodyToSend = "HEAD".equals(method) ? new byte[0] : content;
        writeHttpHeaders(out, "200 OK", mime, content.length, cacheable);
        if (bodyToSend.length > 0) {
            out.write(bodyToSend);
        }
        out.flush();
    }

    private byte[] loadAssetBytes(String assetPath, boolean useMemoryCache) {
        if (useMemoryCache) {
            byte[] cached = assetCache.get(assetPath);
            if (cached != null) return cached;
        }
        try (InputStream is = assets.open(assetPath)) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            int n;
            while ((n = is.read(chunk)) != -1) {
                buffer.write(chunk, 0, n);
            }
            byte[] data = buffer.toByteArray();
            if (useMemoryCache && data.length <= 1024 * 1024) {
                assetCache.put(assetPath, data);
            }
            return data;
        } catch (IOException e) {
            return null;
        }
    }

    private static void writeHttpResponse(OutputStream out, String status, String contentType,
                                          byte[] body, boolean cacheable) throws IOException {
        writeHttpHeaders(out, status, contentType, body.length, cacheable);
        if (body.length > 0) {
            out.write(body);
        }
        out.flush();
    }

    private static void writeHttpHeaders(OutputStream out, String status, String contentType,
                                         int contentLength, boolean cacheable) throws IOException {
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(status).append("\r\n");
        sb.append("Content-Type: ").append(contentType).append("\r\n");
        sb.append("Content-Length: ").append(contentLength).append("\r\n");
        sb.append("Connection: close\r\n");
        sb.append("Access-Control-Allow-Origin: *\r\n");
        if (cacheable) {
            sb.append("Cache-Control: public, max-age=3600\r\n");
        } else {
            sb.append("Cache-Control: no-store, no-cache, must-revalidate\r\n");
        }
        sb.append("\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));
    }

    private static String guessMimeType(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json; charset=utf-8";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    // ==================== SERVEUR WEBSOCKET RFC 6455 ====================

    private void handleWebSocketUpgrade(Socket socket, InputStream in, OutputStream out,
                                        Map<String, String> headers) throws Exception {
        String wsKey = headers.get("sec-websocket-key");
        if (wsKey == null || wsKey.isEmpty()) {
            socket.close();
            return;
        }

        MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
        byte[] digest = sha1.digest((wsKey.trim() + WS_GUID).getBytes(StandardCharsets.US_ASCII));
        String acceptKey = Base64.encodeToString(digest, Base64.NO_WRAP);

        String handshake = "HTTP/1.1 101 Switching Protocols\r\n"
                + "Upgrade: websocket\r\n"
                + "Connection: Upgrade\r\n"
                + "Sec-WebSocket-Accept: " + acceptKey + "\r\n\r\n";
        out.write(handshake.getBytes(StandardCharsets.US_ASCII));
        out.flush();

        socket.setSoTimeout(0); // Connexion persistante
        WsClient client = new WsClient(socket, out);
        wsClients.add(client);

        ByteArrayOutputStream fragmentAccumulator = new ByteArrayOutputStream();
        int fragmentedOpcode = -1;

        try {
            while (running && !client.closed) {
                int b0 = in.read();
                if (b0 == -1) break;
                int b1 = in.read();
                if (b1 == -1) break;

                boolean fin = (b0 & 0x80) != 0;
                int opcode = b0 & 0x0F;
                boolean masked = (b1 & 0x80) != 0;
                long payloadLen = b1 & 0x7F;

                if (payloadLen == 126) {
                    byte[] ext = readExact(in, 2);
                    payloadLen = ((ext[0] & 0xFF) << 8) | (ext[1] & 0xFF);
                } else if (payloadLen == 127) {
                    byte[] ext = readExact(in, 8);
                    payloadLen = 0;
                    for (int i = 0; i < 8; i++) {
                        payloadLen = (payloadLen << 8) | (ext[i] & 0xFF);
                    }
                }

                if (payloadLen < 0 || payloadLen > MAX_WS_FRAME_BYTES) {
                    break;
                }

                byte[] maskKey = masked ? readExact(in, 4) : null;
                byte[] payload = readExact(in, (int) payloadLen);
                if (masked && maskKey != null) {
                    for (int i = 0; i < payload.length; i++) {
                        payload[i] ^= maskKey[i & 3];
                    }
                }

                // Trames de contrôle (peuvent arriver au milieu d'un message fragmenté)
                if (opcode == 0x8) {
                    // CLOSE
                    client.sendControlFrame(0x8, new byte[0]);
                    break;
                } else if (opcode == 0x9) {
                    // PING -> PONG
                    client.sendControlFrame(0xA, payload);
                    continue;
                } else if (opcode == 0xA) {
                    // PONG
                    continue;
                }

                if (opcode == 0x1 || opcode == 0x2) {
                    if (fin) {
                        if (opcode == 0x1) {
                            onWebSocketTextMessage(client, new String(payload, StandardCharsets.UTF_8));
                        }
                    } else {
                        fragmentedOpcode = opcode;
                        fragmentAccumulator.reset();
                        fragmentAccumulator.write(payload);
                    }
                } else if (opcode == 0x0 && fragmentedOpcode != -1) {
                    if (fragmentAccumulator.size() + payload.length > MAX_WS_FRAME_BYTES) {
                        break;
                    }
                    fragmentAccumulator.write(payload);
                    if (fin) {
                        if (fragmentedOpcode == 0x1) {
                            String fullText = new String(fragmentAccumulator.toByteArray(), StandardCharsets.UTF_8);
                            onWebSocketTextMessage(client, fullText);
                        }
                        fragmentAccumulator.reset();
                        fragmentedOpcode = -1;
                    }
                }
            }
        } catch (IOException ignored) {
        } finally {
            wsClients.remove(client);
            client.closeQuietly();
            notifyHostIfPlayerDisconnected(client);
        }
    }

    private void onWebSocketTextMessage(WsClient sender, String text) {
        try {
            JSONObject json = new JSONObject(text);
            String type = json.optString("type", "");

            if ("WS_PING".equals(type)) {
                sender.sendText("{\"type\":\"WS_PONG\"}");
                return;
            }

            if ("REGISTER".equals(type)) {
                sender.room = json.optString("room", "").trim().toUpperCase(Locale.ROOT);
                sender.role = json.optString("role", "");
                sender.playerId = json.optString("playerId", "");

                // Si le Conteur s'enregistre, prévenir tous les joueurs en attente dans ce salon
                if ("host".equals(sender.role) && !sender.room.isEmpty()) {
                    JSONObject readyEnv = new JSONObject();
                    readyEnv.put("v", 2);
                    readyEnv.put("id", "hr_" + System.currentTimeMillis());
                    readyEnv.put("from", "host");
                    readyEnv.put("to", "all");
                    JSONObject readyMsg = new JSONObject();
                    readyMsg.put("type", "HOST_READY");
                    readyEnv.put("msg", readyMsg);

                    JSONObject wrapper = new JSONObject();
                    wrapper.put("type", "ENVELOPE");
                    wrapper.put("env", readyEnv);
                    String frame = wrapper.toString();

                    for (WsClient other : wsClients) {
                        if (other != sender && sender.room.equals(other.room) && "player".equals(other.role)) {
                            other.sendText(frame);
                        }
                    }
                }
                return;
            }

            if ("ENVELOPE".equals(type)) {
                String room = json.optString("room", sender.room).trim().toUpperCase(Locale.ROOT);
                JSONObject env = json.optJSONObject("env");
                if (room.isEmpty() || env == null) return;

                String target = env.optString("to", "");
                JSONObject outbound = new JSONObject();
                outbound.put("type", "ENVELOPE");
                outbound.put("env", env);
                String serialized = outbound.toString();

                for (WsClient dest : wsClients) {
                    if (dest == sender || dest.closed || !room.equals(dest.room)) {
                        continue;
                    }
                    if ("host".equals(target) && "host".equals(dest.role)) {
                        dest.sendText(serialized);
                    } else if ("all".equals(target) && "player".equals(dest.role)) {
                        dest.sendText(serialized);
                    } else if (!target.isEmpty() && target.equals(dest.playerId)) {
                        dest.sendText(serialized);
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void notifyHostIfPlayerDisconnected(WsClient closedClient) {
        if (!"player".equals(closedClient.role)
                || closedClient.room.isEmpty()
                || closedClient.playerId.isEmpty()) {
            return;
        }
        // Vérifier qu'aucune nouvelle connexion active pour ce même playerId n'a pris le relais
        for (WsClient c : wsClients) {
            if (!c.closed
                    && closedClient.room.equals(c.room)
                    && closedClient.playerId.equals(c.playerId)) {
                return;
            }
        }
        try {
            JSONObject notice = new JSONObject();
            notice.put("type", "CLIENT_DISCONNECTED");
            notice.put("playerId", closedClient.playerId);
            String frame = notice.toString();
            for (WsClient c : wsClients) {
                if (!c.closed && closedClient.room.equals(c.room) && "host".equals(c.role)) {
                    c.sendText(frame);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static byte[] readExact(InputStream in, int len) throws IOException {
        byte[] buf = new byte[len];
        int offset = 0;
        while (offset < len) {
            int n = in.read(buf, offset, len - offset);
            if (n == -1) {
                throw new EOFException("Fin de flux inattendue");
            }
            offset += n;
        }
        return buf;
    }

    private static String readAsciiLine(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream(128);
        int prev = -1;
        while (true) {
            int b = in.read();
            if (b == -1) {
                return buf.size() == 0 ? null : new String(buf.toByteArray(), StandardCharsets.US_ASCII);
            }
            if (b == '\n') {
                byte[] arr = buf.toByteArray();
                int len = (prev == '\r' && arr.length > 0) ? arr.length - 1 : arr.length;
                return new String(arr, 0, len, StandardCharsets.US_ASCII);
            }
            buf.write(b);
            prev = b;
            if (buf.size() > 8192) {
                throw new IOException("En-tête HTTP trop long");
            }
        }
    }
}
