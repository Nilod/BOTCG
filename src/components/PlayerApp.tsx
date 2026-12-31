import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  LogOut,
  MessageSquare,
  Pause,
  RefreshCw,
  Shield,
  Timer,
} from 'lucide-react';
import {
  NightInfoCardPayload,
  PlayerSyncedView,
  PublicDayTimerView,
} from '../types/game';
import { DEFAULT_SCENARIO_ID, getScenarioById } from '../scenarios/registry';
import { ConnectionStatus, PlayerPeerClient } from '../services/peerNetwork';
import { formatTimerMmSs } from '../state/gameEngine';
import { APP_VERSION } from '../version';
import { PlayerRoleTab } from './player/PlayerRoleTab';
import { PlayerTownSquareTab } from './player/PlayerTownSquareTab';
import { PlayerChatTab } from './chat/PlayerChatTab';
import { RulesReferenceView } from './shared/RulesReferenceView';
import { FullscreenInfoCardModal } from './shared/InfoCardSystem';

type PlayerTab = 'role' | 'village' | 'chat' | 'rules';

interface PlayerAppProps {
  roomCode: string;
  playerId: string;
  playerName: string;
  onExitToMenu: () => void;
}

const PlayerDayTimerBanner: React.FC<{
  timer: PublicDayTimerView;
  lastSyncLocalMs: number;
}> = ({ timer, lastSyncLocalMs }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (timer.status !== 'running') return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(interval);
  }, [timer.status, timer.remainingMs, lastSyncLocalMs]);

  const displayMs =
    timer.status === 'running'
      ? Math.max(0, timer.remainingMs - Math.max(0, nowMs - lastSyncLocalMs))
      : Math.max(0, timer.remainingMs);

  const expired = timer.status === 'running' && displayMs === 0;
  const low = timer.status === 'running' && displayMs > 0 && displayMs <= 60_000;
  const totalMs = Math.max(1000, timer.durationSeconds * 1000);
  const progressPct = Math.max(0, Math.min(100, (displayMs / totalMs) * 100));

  return (
    <div
      className={`border-b transition ${
        expired
          ? 'bg-red-950/95 border-red-500/60 text-red-100'
          : low
          ? 'bg-amber-950/90 border-amber-500/50 text-amber-100'
          : timer.status === 'paused'
          ? 'bg-[#1a1429] border-amber-500/35 text-amber-200'
          : 'bg-[#171128] border-indigo-400/35 text-stone-100'
      }`}
    >
      <div className="max-w-xl mx-auto px-3.5 py-1.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold">
          {timer.status === 'paused' ? (
            <Pause className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          ) : (
            <Timer
              className={`w-3.5 h-3.5 shrink-0 ${
                expired
                  ? 'text-red-300 animate-bounce'
                  : low
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
            />
          )}
          <span>
            {expired
              ? 'Temps de journée écoulé !'
              : timer.status === 'paused'
              ? 'Minuteur en pause'
              : low
              ? 'Fin de journée proche'
              : 'Temps de journée'}
          </span>
        </div>

        <span
          className={`font-mono text-sm font-black tracking-wider px-2 py-0.5 rounded-lg bg-black/40 border ${
            expired
              ? 'border-red-400 text-red-200 animate-pulse'
              : low
              ? 'border-amber-400/70 text-amber-200'
              : 'border-white/10 text-amber-200'
          }`}
        >
          {formatTimerMmSs(displayMs)}
        </span>
      </div>
      <div className="h-1 w-full bg-black/40">
        <div
          className={`h-full transition-all duration-300 ${
            expired
              ? 'bg-red-500'
              : low
              ? 'bg-amber-400'
              : timer.status === 'paused'
              ? 'bg-amber-500/70'
              : 'bg-emerald-400'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
};

export const PlayerApp: React.FC<PlayerAppProps> = ({
  roomCode,
  playerId,
  playerName,
  onExitToMenu,
}) => {
  const viewCacheKey = `botc_player_view_${roomCode}_${playerId}`;
  const syncTsCacheKey = `botc_player_syncts_${roomCode}_${playerId}`;
  const [view, setView] = useState<PlayerSyncedView | null>(() => {
    try {
      const raw = sessionStorage.getItem(viewCacheKey) || localStorage.getItem(viewCacheKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [lastSyncLocalMs, setLastSyncLocalMs] = useState<number>(() => {
    try {
      const raw =
        sessionStorage.getItem(syncTsCacheKey) || localStorage.getItem(syncTsCacheKey);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) ? parsed : Date.now();
    } catch {
      return Date.now();
    }
  });
  const [activeTab, setActiveTab] = useState<PlayerTab>('role');
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [statusDetail, setStatusDetail] = useState<string | undefined>();
  const [kickedReason, setKickedReason] = useState<string | null>(null);
  const [openedNightCard, setOpenedNightCard] = useState<NightInfoCardPayload | null>(
    null
  );
  const [seenNightCardCount, setSeenNightCardCount] = useState(0);

  const clientRef = useRef<PlayerPeerClient | null>(null);

  useEffect(() => {
    const client = new PlayerPeerClient({
      roomCode,
      playerId,
      playerName,
      onMessage: (msg) => {
        if (msg.type === 'STATE_SYNC') {
          const receivedAt = Date.now();
          setLastSyncLocalMs(receivedAt);
          setView(msg.state);
          try {
            const serialized = JSON.stringify(msg.state);
            sessionStorage.setItem(viewCacheKey, serialized);
            localStorage.setItem(viewCacheKey, serialized);
            sessionStorage.setItem(syncTsCacheKey, String(receivedAt));
            localStorage.setItem(syncTsCacheKey, String(receivedAt));
          } catch {
            // ignore
          }
        } else if (msg.type === 'KICKED') {
          setKickedReason(msg.reason);
        }
      },
      onStatusChange: (st, detail) => {
        setStatus(st);
        setStatusDetail(detail);
      },
    });
    clientRef.current = client;
    client.start();

    return () => {
      client.destroy();
      clientRef.current = null;
    };
  }, [roomCode, playerId, playerName, viewCacheKey, syncTsCacheKey]);

  const scenario = useMemo(
    () => getScenarioById(view?.scenarioId ?? DEFAULT_SCENARIO_ID),
    [view?.scenarioId]
  );

  const unreadMessages = useMemo(() => {
    if (!view) return 0;
    return view.messages.filter(
      (m) => !m.readByPlayer && m.sender !== 'player' && m.threadPlayerId !== 'all'
    ).length;
  }, [view]);

  const unreadNightCards = Math.max(
    0,
    (view?.nightCards.length ?? 0) - seenNightCardCount
  );

  useEffect(() => {
    if (activeTab === 'role' && view) {
      setSeenNightCardCount(view.nightCards.length);
    }
  }, [activeTab, view]);

  const handleMarkChatRead = useCallback(() => {
    clientRef.current?.send({
      type: 'MARK_MESSAGES_READ',
      playerId,
    });
  }, [playerId]);

  const handleSendChat = useCallback(
    (text: string) => {
      clientRef.current?.send({
        type: 'PLAYER_CHAT_MESSAGE',
        playerId,
        text,
      });
    },
    [playerId]
  );

  const handleCastVote = useCallback(
    (vote: boolean) => {
      clientRef.current?.send({
        type: 'CAST_VOTE',
        playerId,
        vote,
      });
    },
    [playerId]
  );

  if (kickedReason) {
    return (
      <div className="min-h-dvh grimoire-velvet flex items-center justify-center p-6 text-center">
        <div className="max-w-xs space-y-4 rounded-2xl bg-[#181126] border border-red-500/40 p-6">
          <p className="font-serif-gothic font-bold text-lg text-red-300">
            Session terminée
          </p>
          <p className="text-xs text-stone-300">{kickedReason}</p>
          <button
            type="button"
            onClick={onExitToMenu}
            className="w-full py-2.5 rounded-xl bg-amber-500 text-black font-extrabold text-xs"
          >
            Retour à l’accueil
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#0d0914] text-[#f2eadf]">
      {/* Barre supérieure Joueur */}
      <header className="sticky top-0 z-30 bg-[#140e21]/95 backdrop-blur-md border-b border-amber-500/25 px-3.5 py-2.5 pt-safe flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              status === 'online'
                ? 'bg-emerald-400'
                : status === 'connecting' || status === 'reconnecting'
                ? 'bg-amber-400 animate-pulse'
                : 'bg-red-400'
            }`}
          />
          <div className="truncate text-xs">
            <span className="font-bold text-stone-100">{playerName}</span>
            <span className="mx-1.5 text-stone-600">•</span>
            <span className="font-mono text-amber-300 font-bold">{roomCode}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono text-stone-500 select-none">
            v{APP_VERSION}
          </span>
          {status !== 'online' && (
            <button
              type="button"
              onClick={() => clientRef.current?.reconnectNow()}
              className="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-200 text-[11px] font-bold flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              Reconnecter
            </button>
          )}
          <button
            type="button"
            onClick={onExitToMenu}
            className="p-1.5 rounded-xl text-stone-400 hover:text-white hover:bg-white/10"
            title="Quitter vers l'accueil"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {view?.hostVersion && view.hostVersion !== APP_VERSION && (
        <div className="bg-amber-950/90 border-b border-amber-500/40 px-3.5 py-1.5 text-center text-[11px] text-amber-200">
          ⚠️ Version différente du Conteur (vous : v{APP_VERSION}, hôte : v{view.hostVersion}) —
          rafraîchissez la page.
        </div>
      )}

      {view?.dayTimer && (
        <PlayerDayTimerBanner
          timer={view.dayTimer}
          lastSyncLocalMs={lastSyncLocalMs}
        />
      )}

      {/* Contenu principal */}
      <main className="flex-1 max-w-xl w-full mx-auto px-3.5 pt-3.5 pb-20">
        {!view ? (
          <div className="rounded-3xl grimoire-velvet border border-amber-500/35 p-8 text-center space-y-4 mt-6">
            <RefreshCw className="w-8 h-8 text-amber-300 animate-spin mx-auto" />
            <div className="space-y-1">
              <h3 className="font-serif-gothic font-bold text-base text-amber-200">
                Connexion au Grimoire ({roomCode})…
              </h3>
              <p className="text-xs text-stone-400">
                {statusDetail ||
                  'Vérifiez que le téléphone du Conteur a bien la partie ouverte.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => clientRef.current?.reconnectNow()}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-amber-200"
            >
              Réessayer maintenant
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'role' && (
              <PlayerRoleTab
                view={view}
                scenario={scenario}
                onOpenNightCard={(c) => setOpenedNightCard(c)}
                onGoToChat={() => setActiveTab('chat')}
              />
            )}

            {activeTab === 'village' && (
              <PlayerTownSquareTab
                view={view}
                scenario={scenario}
                onCastVote={handleCastVote}
              />
            )}

            {activeTab === 'chat' && (
              <PlayerChatTab
                messages={view.messages}
                onSendMessage={handleSendChat}
                onMarkRead={handleMarkChatRead}
              />
            )}

            {activeTab === 'rules' && (
              <RulesReferenceView
                scenario={scenario}
                currentNonTravellerCount={
                  view.seats.filter((s) => !s.isTraveller).length
                }
              />
            )}
          </>
        )}
      </main>

      {/* Barre de navigation basse Mobile Joueur */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#140e21]/95 backdrop-blur-md border-t border-amber-500/25 pb-safe">
        <div className="max-w-xl mx-auto grid grid-cols-4">
          {(
            [
              {
                id: 'role',
                label: 'Mon Rôle',
                icon: Shield,
                badge: unreadNightCards,
              },
              {
                id: 'village',
                label: 'Village',
                icon: Compass,
                badge: view?.dayTrack.activeNomination ? 1 : 0,
              },
              {
                id: 'chat',
                label: 'Conteur',
                icon: MessageSquare,
                badge: unreadMessages,
              },
              { id: 'rules', label: 'Fiche & Règles', icon: BookOpen, badge: 0 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-2.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition ${
                  active ? 'text-amber-300' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-black text-[9px] font-black flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {openedNightCard && (
        <FullscreenInfoCardModal
          card={openedNightCard}
          scenario={scenario}
          onClose={() => setOpenedNightCard(null)}
        />
      )}
    </div>
  );
};
