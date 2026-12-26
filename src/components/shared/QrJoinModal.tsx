import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Share2, Wifi, X } from 'lucide-react';
import { ConnectionStatus } from '../../services/peerNetwork';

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
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const joinUrl = `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(
    roomCode
  )}`;

  useEffect(() => {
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
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleShare = async () => {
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
      <div className="w-full max-w-sm rounded-2xl bg-[#181126] border border-amber-500/40 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/30">
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-amber-400" />
            <h3 className="font-serif-gothic font-bold text-amber-200">
              Inviter les joueurs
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

        <div className="p-5 flex flex-col items-center text-center space-y-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-stone-400">
              Code de la partie
            </p>
            <p className="mt-1 text-4xl font-mono font-black tracking-[0.25em] text-amber-300 bg-black/40 px-4 py-2 rounded-xl border border-amber-500/30 select-all">
              {roomCode}
            </p>
          </div>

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
            Les joueurs scannent ce QR code avec leur téléphone ou ouvrent l’application et
            entrent le code <strong className="text-amber-300">{roomCode}</strong>.
          </p>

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
                  Copier le lien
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
                ? 'Hôte WebRTC prêt à recevoir les joueurs'
                : statusDetail || 'Connexion au relais de signalisation…'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
