import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, Check, Copy, RefreshCw, Share2, Wifi, X } from 'lucide-react';
import { ConnectionStatus } from '../../services/peerNetwork';
import {
  fetchLocalServerInfo,
  isLocalOfflineServerMode,
  LocalServerInfo,
} from '../../services/localServerBridge';

interface QrJoinModalProps {
  roomCode: string;
  connectionStatus: ConnectionStatus;
  statusDetail?: string;
  onClose: () => void;
}

export const QrJoinModal: React.FC<QrJoinModalProps> = ({
  roomCode,
  connectionStatus,
  statusDetail,
  onClose,
}) => {
  const isLocalMode = isLocalOfflineServerMode();
  const [localInfo, setLocalInfo] = useState<LocalServerInfo | null>(null);
  const [selectedIp, setSelectedIp] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const refreshLocalIp = useCallback(async () => {
    if (!isLocalMode) return;
    const info = await fetchLocalServerInfo();
    if (!info) return;
    setLocalInfo(info);
    setSelectedIp((prev) => {
      if (prev && info.ips.some((entry) => entry.ip === prev)) return prev;
      return info.ips[0]?.ip ?? '';
    });
  }, [isLocalMode]);

  useEffect(() => {
    if (!isLocalMode) return;
    refreshLocalIp();
    const timer = setInterval(refreshLocalIp, 2500);
    return () => clearInterval(timer);
  }, [isLocalMode, refreshLocalIp]);

  const joinUrl = isLocalMode
    ? selectedIp && localInfo
      ? `http://${selectedIp}:${localInfo.port}/?join=${encodeURIComponent(roomCode)}`
      : ''
    : `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(
        roomCode
      )}`;

  useEffect(() => {
    if (!joinUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(joinUrl, {
      width: 260,
      margin: 2,
      color: {
        dark: '#120b1e',
        light: '#f7eedc',
      },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [joinUrl]);

  const handleCopy = async () => {
    if (!joinUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(joinUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = joinUrl;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleShare = async () => {
    if (!joinUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Rejoindre Blood on the Clocktower',
          text: `Rejoins ma partie Blood on the Clocktower ! Code salon : ${roomCode}`,
          url: joinUrl,
        });
      } catch {
        // user cancelled
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-[#181126] border border-amber-500/40 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/30">
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-amber-400" />
            <h3 className="font-serif-gothic font-bold text-amber-200">
              {isLocalMode ? 'Inviter en Wi-Fi Hors-Ligne' : 'Inviter les joueurs'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col items-center text-center space-y-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-stone-400">
              Code de la partie
            </p>
            <p className="mt-1 text-3xl font-mono font-black tracking-[0.25em] text-amber-300 bg-black/40 px-4 py-2 rounded-xl border border-amber-500/30 select-all">
              {roomCode}
            </p>
          </div>

          {isLocalMode && (
            <div className="w-full space-y-2">
              {localInfo && localInfo.ips.length > 0 ? (
                <>
                  {localInfo.ips.length > 1 && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {localInfo.ips.map((entry) => (
                        <button
                          key={entry.ip}
                          type="button"
                          onClick={() => setSelectedIp(entry.ip)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                            selectedIp === entry.ip
                              ? 'bg-amber-500 text-black border-amber-300'
                              : 'bg-black/40 text-stone-300 border-white/10'
                          }`}
                        >
                          {entry.label} ({entry.ip})
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="px-3 py-2 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200 font-mono break-all select-all">
                    http://{selectedIp}:{localInfo.port}
                  </div>
                </>
              ) : (
                <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-400/60 text-xs text-amber-100 space-y-2 text-left">
                  <div className="font-bold flex items-center gap-1.5 text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Point d’accès Wi-Fi non détecté
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Activez votre <strong>Point d’accès Wi-Fi / Partage de connexion</strong> dans
                    les réglages Android (aucune donnée mobile ni Internet n’est requis) ou
                    connectez-vous à un Wi-Fi local. Le QR code apparaîtra automatiquement.
                  </p>
                  <button
                    type="button"
                    onClick={refreshLocalIp}
                    className="w-full py-1.5 rounded-lg bg-amber-500 text-black font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Rafraîchir l’adresse IP
                  </button>
                </div>
              )}
            </div>
          )}

          {qrDataUrl && (
            <div className="p-2.5 rounded-xl bg-[#f7eedc] shadow-lg border-2 border-amber-500/60">
              <img
                src={qrDataUrl}
                alt={`QR Code salon ${roomCode}`}
                className="w-52 h-52 rounded-lg"
              />
            </div>
          )}

          <p className="text-xs text-stone-300 leading-relaxed">
            {isLocalMode ? (
              <>
                1. Les joueurs se connectent à votre <strong>Wi-Fi / Partage de connexion</strong>.
                <br />
                2. Ils scannent ce QR code (aucune installation ni Internet requis).
              </>
            ) : (
              <>
                Les joueurs scannent ce QR code avec leur téléphone ou ouvrent l’application et
                entrent le code <strong className="text-amber-300">{roomCode}</strong>.
              </>
            )}
          </p>

          {joinUrl && (
            <div className="w-full flex gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-stone-100 transition"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    Copié !
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-amber-300" />
                    Copier l’adresse
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-sm font-bold text-black transition"
              >
                <Share2 className="w-4 h-4" />
                Partager
              </button>
            </div>
          )}

          <div className="w-full pt-2 border-t border-white/10 flex items-center justify-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                connectionStatus === 'online'
                  ? 'bg-emerald-400'
                  : connectionStatus === 'connecting' || connectionStatus === 'reconnecting'
                  ? 'bg-amber-400 animate-ping'
                  : 'bg-red-400'
              }`}
            />
            <span className="text-stone-400">
              {connectionStatus === 'online'
                ? statusDetail || 'Hôte prêt à recevoir les joueurs'
                : statusDetail || 'Connexion au relais…'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
