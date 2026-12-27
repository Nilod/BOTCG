package com.grimoire.clocktower.host;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;

/**
 * Détecte en temps réel les adresses IPv4 locales du téléphone (Point d'accès Wi-Fi / Partage
 * de connexion sans données mobiles, ou réseau Wi-Fi local), en excluant les interfaces 4G/5G.
 */
public final class NetworkIpDetector {

    public static final class IpCandidate {
        public final String ip;
        public final String iface;
        public final String label;
        public final boolean isHotspot;
        public final int priority;

        public IpCandidate(String ip, String iface, String label, boolean isHotspot, int priority) {
            this.ip = ip;
            this.iface = iface;
            this.label = label;
            this.isHotspot = isHotspot;
            this.priority = priority;
        }
    }

    private NetworkIpDetector() {}

    public static List<IpCandidate> detectLocalIps() {
        List<IpCandidate> results = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            if (interfaces == null) return results;

            while (interfaces.hasMoreElements()) {
                NetworkInterface nif = interfaces.nextElement();
                if (nif == null || !nif.isUp() || nif.isLoopback() || nif.isVirtual()) {
                    continue;
                }

                String name = nif.getName() != null ? nif.getName().toLowerCase(Locale.ROOT) : "";
                if (isCellularOrTunnelInterface(name)) {
                    continue;
                }

                Enumeration<InetAddress> addrs = nif.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (!(addr instanceof Inet4Address) || addr.isLoopbackAddress()) {
                        continue;
                    }
                    String ip = addr.getHostAddress();
                    if (ip == null || ip.startsWith("127.") || ip.startsWith("169.254.")) {
                        continue;
                    }
                    if (!addr.isSiteLocalAddress()) {
                        continue;
                    }

                    boolean hotspot = isLikelyHotspot(name, ip);
                    String label;
                    int priority;
                    if (hotspot) {
                        label = "Partage Wi-Fi";
                        priority = 1;
                    } else if (name.startsWith("wlan")) {
                        label = "Wi-Fi";
                        priority = 2;
                    } else if (name.startsWith("rndis") || name.startsWith("ncm") || name.startsWith("eth")) {
                        label = "Réseau local (" + name + ")";
                        priority = 3;
                    } else {
                        label = "LAN (" + name + ")";
                        priority = 4;
                    }

                    results.add(new IpCandidate(ip, name, label, hotspot, priority));
                }
            }
        } catch (Exception ignored) {
        }

        Collections.sort(results, Comparator.comparingInt(a -> a.priority));
        return results;
    }

    private static boolean isCellularOrTunnelInterface(String name) {
        return name.startsWith("rmnet")
                || name.startsWith("ccmni")
                || name.startsWith("pdp")
                || name.startsWith("wwan")
                || name.startsWith("clat")
                || name.startsWith("tun")
                || name.startsWith("tap")
                || name.startsWith("ppp")
                || name.startsWith("dummy")
                || name.startsWith("epdg")
                || name.startsWith("v4-rmnet");
    }

    private static boolean isLikelyHotspot(String ifaceName, String ip) {
        if (ifaceName.startsWith("ap")
                || ifaceName.startsWith("swlan")
                || ifaceName.startsWith("softap")
                || ifaceName.contains("tether")
                || ifaceName.equals("wlan1")
                || ifaceName.equals("wlan2")) {
            return true;
        }
        // Plages classiques du partage de connexion Android (AOSP / Samsung / Pixel / Xiaomi)
        return ip.startsWith("192.168.43.")
                || ip.startsWith("192.168.49.")
                || ip.startsWith("192.168.137.")
                || ip.startsWith("10.42.0.");
    }

    public static JSONArray toJsonArray(List<IpCandidate> list) {
        JSONArray arr = new JSONArray();
        for (IpCandidate c : list) {
            try {
                JSONObject obj = new JSONObject();
                obj.put("ip", c.ip);
                obj.put("iface", c.iface);
                obj.put("label", c.label);
                obj.put("isHotspot", c.isHotspot);
                arr.put(obj);
            } catch (JSONException ignored) {
            }
        }
        return arr;
    }
}
