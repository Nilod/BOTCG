package com.grimoire.clocktower.host;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Binder;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import java.io.IOException;
import java.util.List;

/**
 * Service de premier plan (Foreground Service) qui maintient le serveur HTTP + WebSocket local
 * actif même lorsque l'écran du téléphone du Conteur est verrouillé pendant la journée.
 */
public final class LocalHostService extends Service {

    public static final String ACTION_STOP_SERVER = "com.grimoire.clocktower.host.ACTION_STOP_SERVER";
    public static final String ACTION_SERVER_STOPPED_BROADCAST = "com.grimoire.clocktower.host.SERVER_STOPPED";

    private static final String CHANNEL_ID = "grimoire_local_server";
    private static final int NOTIFICATION_ID = 1042;

    private final IBinder binder = new LocalBinder();
    private EmbeddedGrimoireServer server;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private int activePort = 8080;

    public final class LocalBinder extends Binder {
        public LocalHostService getService() {
            return LocalHostService.this;
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        acquireLocks();
        ensureServerStarted();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP_SERVER.equals(intent.getAction())) {
            sendBroadcast(new Intent(ACTION_SERVER_STOPPED_BROADCAST).setPackage(getPackageName()));
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        ensureServerStarted();
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        return START_STICKY;
    }

    public synchronized int ensureServerStarted() {
        if (server == null) {
            server = new EmbeddedGrimoireServer(getAssets());
        }
        if (!server.isRunning()) {
            try {
                activePort = server.start();
            } catch (IOException e) {
                activePort = 8080;
            }
        }
        return activePort;
    }

    public int getActivePort() {
        return activePort;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Serveur Grimoire Wi-Fi Local",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Maintient la connexion Wi-Fi locale avec les joueurs pendant la partie.");
            channel.setShowBadge(false);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification() {
        List<NetworkIpDetector.IpCandidate> ips = NetworkIpDetector.detectLocalIps();
        String urlText = ips.isEmpty()
                ? "Port local " + activePort + " actif (activez le partage Wi-Fi)"
                : "En ligne sur http://" + ips.get(0).ip + ":" + activePort;

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, LocalHostService.class);
        stopIntent.setAction(ACTION_STOP_SERVER);
        PendingIntent stopPending = PendingIntent.getService(
                this,
                1,
                stopIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Action stopAction = new Notification.Action.Builder(
                android.R.drawable.ic_menu_close_clear_cancel,
                "Arrêter le serveur",
                stopPending
        ).build();

        return new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("Grimoire Conteur (Hors-Ligne)")
                .setContentText(urlText)
                .setContentIntent(openPending)
                .setOngoing(true)
                .addAction(stopAction)
                .build();
    }

    @SuppressWarnings("deprecation")
    private void acquireLocks() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && wakeLock == null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "GrimoireHost::ServerWakeLock");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire();
            }
        } catch (Exception ignored) {
        }

        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null && wifiLock == null) {
                int lockMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                        : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wm.createWifiLock(lockMode, "GrimoireHost::WifiLock");
                wifiLock.setReferenceCounted(false);
                wifiLock.acquire();
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseLocks() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
        wakeLock = null;

        if (wifiLock != null && wifiLock.isHeld()) {
            try {
                wifiLock.release();
            } catch (Exception ignored) {
            }
        }
        wifiLock = null;
    }

    @Override
    public void onDestroy() {
        if (server != null) {
            server.stop();
            server = null;
        }
        releaseLocks();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return binder;
    }
}
