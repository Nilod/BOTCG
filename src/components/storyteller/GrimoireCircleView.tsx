import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CircleDot,
  Crown,
  Eye,
  EyeOff,
  Gavel,
  LayoutList,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Sun,
  Timer,
  Trophy,
} from 'lucide-react';
import { HostGameState, PlayerSeat } from '../../types/game';
import { ScenarioDefinition } from '../../types/scenario';
import { getRoleIcon, getScenarioRolesMap } from '../../scenarios/registry';
import {
  computeGrimoireInsights,
  createDefaultDayTimer,
  formatTimerMmSs,
} from '../../state/gameEngine';
import { RoleToken } from '../shared/RoleToken';

interface GrimoireCircleViewProps {
  state: HostGameState;
  scenario: ScenarioDefinition;
  unreadByPlayer: Record<string, number>;
  onSelectPlayer: (player: PlayerSeat) => void;
  onStartDay: () => void;
  onStartNextNight: () => void;
  onStartFirstNight: () => void;
  onOpenNominationModal: () => void;
  onOpenInfoComposer: () => void;
  onOpenVictoryModal: () => void;
  onTimerStartOrResume: () => void;
  onTimerPause: () => void;
  onTimerStop: () => void;
  onTimerSetDuration: (seconds: number) => void;
  onTimerAdjustSeconds: (deltaSeconds: number) => void;
  onTimerToggleVisibility: () => void;
}

const TIMER_PRESETS_MINUTES = [1, 2, 3, 5, 7, 10, 15];

export const GrimoireCircleView: React.FC<GrimoireCircleViewProps> = ({
  state,
  scenario,
  unreadByPlayer,
  onSelectPlayer,
  onStartDay,
  onStartNextNight,
  onStartFirstNight,
  onOpenNominationModal,
  onOpenInfoComposer,
  onOpenVictoryModal,
  onTimerStartOrResume,
  onTimerPause,
  onTimerStop,
  onTimerSetDuration,
  onTimerAdjustSeconds,
  onTimerToggleVisibility,
}) => {
  const [viewMode, setViewMode] = useState<'circle' | 'list'>('circle');
  const [showTimerSettings, setShowTimerSettings] = useState(false);
  const [customMinutesInput, setCustomMinutesInput] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const dayTimer = state.dayTimer ?? createDefaultDayTimer();
  const vibratedOnZeroRef = useRef(false);

  useEffect(() => {
    if (dayTimer.status !== 'running') {
      vibratedOnZeroRef.current = false;
      return;
    }
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(interval);
  }, [dayTimer.status, dayTimer.endsAtHostMs]);

  const timerDisplayMs =
    dayTimer.status === 'running' && dayTimer.endsAtHostMs !== null
      ? Math.max(0, dayTimer.endsAtHostMs - nowMs)
      : Math.max(0, dayTimer.remainingMs);

  const timerExpired = dayTimer.status === 'running' && timerDisplayMs === 0;
  const timerLow =
    dayTimer.status === 'running' && timerDisplayMs > 0 && timerDisplayMs <= 60_000;
  const timerTotalMs = Math.max(1000, dayTimer.durationSeconds * 1000);
  const timerProgressPct = Math.max(
    0,
    Math.min(100, (timerDisplayMs / timerTotalMs) * 100)
  );

  useEffect(() => {
    if (timerExpired && !vibratedOnZeroRef.current) {
      vibratedOnZeroRef.current = true;
      try {
        navigator.vibrate?.([200, 100, 200]);
      } catch {
        // non critique
      }
    } else if (!timerExpired) {
      vibratedOnZeroRef.current = false;
    }
  }, [timerExpired]);

  const handleApplyCustomMinutes = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(customMinutesInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onTimerSetDuration(Math.round(parsed * 60));
    setCustomMinutesInput('');
  };
  const rolesMap = getScenarioRolesMap(scenario);
  const insights = computeGrimoireInsights(state);
  const players = insights.ordered;
  const total = players.length;

  const tokenSize = total <= 8 ? 'md' : total <= 13 ? 'sm' : 'xs';
  const radiusPercent = total <= 6 ? 35 : total <= 12 ? 39 : 42;

  const aboutToDiePlayer = state.dayTrack.aboutToDiePlayerId
    ? players.find((p) => p.id === state.dayTrack.aboutToDiePlayerId)
    : null;

  return (
    <div className="space-y-3 pb-8">
      {/* Barre supérieure du Grimoire : Phase, Survivants, Majorité, Bascule Cercle/Liste */}
      <div className="rounded-2xl bg-[#181126] border border-amber-500/35 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
              state.phase === 'day'
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : state.phase === 'firstNight' || state.phase === 'otherNight'
                ? 'bg-indigo-950 border-indigo-400/50 text-indigo-300'
                : state.phase === 'ended'
                ? 'bg-emerald-950 border-emerald-400/50 text-emerald-300'
                : 'bg-zinc-900 border-white/15 text-stone-300'
            }`}
          >
            {state.phase === 'day' ? (
              <Sun className="w-5 h-5" />
            ) : state.phase === 'ended' ? (
              <Trophy className="w-5 h-5" />
            ) : (
              <Moon className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="font-serif-gothic font-bold text-sm text-amber-200">
              {state.phase === 'lobby' && 'Mise en place'}
              {state.phase === 'firstNight' && 'Première Nuit'}
              {state.phase === 'day' && `Jour ${state.dayNumber}`}
              {state.phase === 'otherNight' && `Nuit ${state.dayNumber}`}
              {state.phase === 'ended' &&
                `Partie terminée — Victoire du ${
                  state.winner?.team === 'good' ? 'Bien' : 'Mal'
                }`}
            </div>
            <div className="text-[11px] text-stone-400">
              Vivants : <strong className="text-stone-100">{insights.aliveCount}/{total}</strong> •
              Majorité vote :{' '}
              <strong className="text-amber-300">{insights.voteMajorityThreshold}</strong>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenInfoComposer}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-amber-200 text-xs font-semibold flex items-center gap-1"
            title="Montrer ou envoyer une carte d'information"
          >
            <Eye className="w-4 h-4" />
            <span className="hidden sm:inline">Carte Info</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'circle' ? 'list' : 'circle')}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-stone-200"
            title="Basculer entre vue cercle et vue liste"
          >
            {viewMode === 'circle' ? (
              <LayoutList className="w-4 h-4" />
            ) : (
              <CircleDot className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Minuteur de journée (contrôlable à tout moment + bouton de visibilité sur les téléphones joueurs) */}
      <div
        className={`rounded-2xl border p-3 space-y-2.5 transition ${
          timerExpired
            ? 'bg-red-950/75 border-red-400 shadow-lg'
            : timerLow
            ? 'bg-amber-950/55 border-amber-400/70'
            : dayTimer.status === 'running'
            ? 'bg-[#1b1330] border-indigo-400/50'
            : dayTimer.status === 'paused'
            ? 'bg-[#1a1428] border-amber-500/45'
            : 'bg-[#181126] border-white/10'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Affichage MM:SS + bouton réglage durée */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTimerSettings((v) => !v)}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-black/40 hover:bg-black/55 border border-white/10 transition"
              title="Modifier la durée du minuteur"
            >
              <Timer
                className={`w-4 h-4 shrink-0 ${
                  timerExpired
                    ? 'text-red-300 animate-bounce'
                    : timerLow
                    ? 'text-amber-300'
                    : dayTimer.status === 'running'
                    ? 'text-emerald-300'
                    : 'text-stone-300'
                }`}
              />
              <span
                className={`font-mono text-lg font-black tracking-wider ${
                  timerExpired
                    ? 'text-red-200 animate-pulse'
                    : timerLow
                    ? 'text-amber-200'
                    : 'text-stone-100'
                }`}
              >
                {formatTimerMmSs(timerDisplayMs)}
              </span>
              {showTimerSettings ? (
                <ChevronUp className="w-3.5 h-3.5 text-stone-400" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
              )}
            </button>

            <div className="text-[11px] leading-tight">
              <div className="font-bold text-stone-200">
                {timerExpired
                  ? 'Temps écoulé !'
                  : dayTimer.status === 'running'
                  ? 'En cours'
                  : dayTimer.status === 'paused'
                  ? 'En pause'
                  : 'Minuteur'}
              </div>
              <button
                type="button"
                onClick={() => setShowTimerSettings((v) => !v)}
                className="text-[10px] text-amber-300/90 hover:underline"
              >
                {showTimerSettings ? 'Masquer durées' : 'Changer durée'}
              </button>
            </div>
          </div>

          {/* Boutons d'action : Lancer / Pause / Arrêter + Visibilité Joueurs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {dayTimer.status === 'stopped' && (
              <button
                type="button"
                onClick={onTimerStartOrResume}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center gap-1 shadow"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Lancer
              </button>
            )}

            {dayTimer.status === 'running' && !timerExpired && (
              <button
                type="button"
                onClick={onTimerPause}
                className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center gap-1 shadow"
              >
                <Pause className="w-3.5 h-3.5 fill-current" />
                Pause
              </button>
            )}

            {dayTimer.status === 'paused' && (
              <button
                type="button"
                onClick={onTimerStartOrResume}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center gap-1 shadow"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Reprendre
              </button>
            )}

            {timerExpired && (
              <button
                type="button"
                onClick={onTimerStartOrResume}
                className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center gap-1 shadow"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Relancer
              </button>
            )}

            {dayTimer.status !== 'stopped' && (
              <button
                type="button"
                onClick={onTimerStop}
                className="px-2.5 py-1.5 rounded-xl bg-red-950/90 hover:bg-red-900 border border-red-400/50 text-red-100 font-bold text-xs flex items-center gap-1"
                title="Arrêter et réinitialiser le minuteur"
              >
                <Square className="w-3 h-3 fill-current" />
                Arrêter
              </button>
            )}

            <button
              type="button"
              onClick={onTimerToggleVisibility}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition ${
                dayTimer.visibleToPlayers
                  ? 'bg-sky-950/85 hover:bg-sky-900 border-sky-400/60 text-sky-200'
                  : 'bg-zinc-900/80 hover:bg-zinc-800 border-white/15 text-stone-400'
              }`}
              title={
                dayTimer.visibleToPlayers
                  ? 'Le minuteur est affiché sur le téléphone des joueurs (cliquer pour masquer)'
                  : 'Le minuteur est masqué chez les joueurs (cliquer pour afficher)'
              }
            >
              {dayTimer.visibleToPlayers ? (
                <>
                  <Eye className="w-3.5 h-3.5 text-sky-300" />
                  <span>Joueurs : Oui</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-stone-400" />
                  <span>Joueurs : Non</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Barre de progression visuelle quand le minuteur est lancé ou en pause */}
        {dayTimer.status !== 'stopped' && (
          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-black/50 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  timerExpired
                    ? 'bg-red-500'
                    : timerLow
                    ? 'bg-amber-400'
                    : dayTimer.status === 'paused'
                    ? 'bg-amber-500/70'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${timerProgressPct}%` }}
              />
            </div>

            {/* Ajustements rapides en direct (-1m / -30s / +30s / +1m) */}
            {!showTimerSettings && (
              <div className="flex items-center justify-between gap-1.5 text-[10px]">
                <span className="text-stone-400">Ajuster en direct :</span>
                <div className="flex items-center gap-1">
                  {[
                    { label: '-1m', delta: -60 },
                    { label: '-30s', delta: -30 },
                    { label: '+30s', delta: 30 },
                    { label: '+1m', delta: 60 },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => onTimerAdjustSeconds(btn.delta)}
                      className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/15 text-stone-200 font-bold"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tiroir de choix et personnalisation de la durée */}
        {showTimerSettings && (
          <div className="pt-2 border-t border-white/10 space-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-stone-400 font-semibold mr-1">
                Durées rapides :
              </span>
              {TIMER_PRESETS_MINUTES.map((mins) => {
                const secs = mins * 60;
                const isCurrent =
                  dayTimer.durationSeconds === secs && dayTimer.status === 'stopped';
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onTimerSetDuration(secs)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                      isCurrent
                        ? 'bg-amber-500 text-black border-amber-300'
                        : 'bg-black/40 hover:bg-white/10 border-white/10 text-stone-200'
                    }`}
                  >
                    {mins} min
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {[
                  { label: '-1m', delta: -60 },
                  { label: '-30s', delta: -30 },
                  { label: '+30s', delta: 30 },
                  { label: '+1m', delta: 60 },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => onTimerAdjustSeconds(btn.delta)}
                    className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-stone-200"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleApplyCustomMinutes} className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0.25"
                  max="60"
                  step="0.5"
                  value={customMinutesInput}
                  onChange={(e) => setCustomMinutesInput(e.target.value)}
                  placeholder="Min. perso…"
                  className="w-24 px-2.5 py-1 rounded-lg bg-black/50 border border-white/15 text-[11px] text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-extrabold"
                >
                  OK
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Alertes intelligentes du Conteur (Femme écarlate, Maire, Sur la sellette, Victoire 2 survivants) */}
      <div className="flex flex-wrap gap-1.5">
        {insights.scarletWomanEligible && (
          <span className="text-[11px] px-2.5 py-1 rounded-lg bg-rose-950/90 border border-rose-500/50 text-rose-200 font-medium">
            🔥 Femme écarlate active ({insights.aliveNonTravellersCount} vivants ≥ 5)
          </span>
        )}
        {insights.aliveCount === 3 &&
          players.some((p) => p.trueRoleId === 'mayor' && p.alive) && (
            <span className="text-[11px] px-2.5 py-1 rounded-lg bg-sky-950/90 border border-sky-400/50 text-sky-200 font-medium">
              🏛 3 survivants avec Maire en vie : sans exécution ce soir, le Bien gagne !
            </span>
          )}
        {insights.aliveNonTravellersCount <= 2 &&
          state.rolesDistributed &&
          state.phase !== 'ended' &&
          players.some((p) => rolesMap[p.trueRoleId ?? '']?.team === 'demon' && p.alive) && (
            <span className="text-[11px] px-2.5 py-1 rounded-lg bg-red-950 border border-red-400 text-red-200 font-bold">
              ⚠️ Il ne reste que {insights.aliveNonTravellersCount} joueurs vivants avec le Démon en vie : le Mal gagne !
            </span>
          )}
        {aboutToDiePlayer && (
          <span className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-950 border border-amber-400 text-amber-200 font-bold">
            ⚖️ Sur la sellette : {aboutToDiePlayer.name} ({state.dayTrack.highestVoteCount} voix)
          </span>
        )}
      </div>

      {/* Plateau du Grimoire : Vue Cercle ou Vue Liste */}
      {total === 0 ? (
        <div className="rounded-2xl grimoire-velvet border border-amber-500/30 p-8 text-center text-sm text-stone-400">
          Aucun joueur assis dans le Grimoire. Rendez-vous dans l’onglet{' '}
          <strong className="text-amber-300">Salon & Rôles</strong> pour inviter les joueurs.
        </div>
      ) : viewMode === 'circle' ? (
        <div className="relative w-full aspect-square max-w-[440px] mx-auto rounded-3xl grimoire-velvet border-2 border-amber-600/35 shadow-2xl overflow-hidden">
          {/* Ornements concentriques subtils du plateau */}
          <div className="absolute inset-[13%] rounded-full border border-amber-500/15 pointer-events-none" />
          <div className="absolute inset-[28%] rounded-full border border-dashed border-amber-500/15 pointer-events-none" />

          {/* Centre du cercle : mémo rapide Conteur */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-12 text-center">
            <span className="font-serif-gothic text-[11px] uppercase tracking-widest text-amber-400/70">
              Grimoire secret
            </span>
            <span className="text-[10px] text-stone-400 mt-0.5">
              Touchez un joueur pour modifier ses états
            </span>
            {state.demonBluffRoleIds.length > 0 && (
              <div className="mt-2 flex items-center gap-1 bg-black/55 px-2 py-1 rounded-full border border-red-500/30">
                <span className="text-[9px] text-red-300 font-semibold mr-0.5">Bluffs:</span>
                {state.demonBluffRoleIds.map((bid) => {
                  const br = rolesMap[bid];
                  if (!br) return null;
                  return (
                    <img
                      key={bid}
                      src={getRoleIcon(br)}
                      alt={br.name}
                      title={br.name}
                      className="w-4 h-4 object-contain"
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Jetons des joueurs disposés en cercle horaire */}
          {players.map((p, idx) => {
            const angleRad = (2 * Math.PI * idx) / total - Math.PI / 2;
            const leftPct = 50 + radiusPercent * Math.cos(angleRad);
            const topPct = 50 + radiusPercent * Math.sin(angleRad);
            const trueRole = p.trueRoleId ? rolesMap[p.trueRoleId] : undefined;
            const disguiseRole =
              p.trueRoleId === 'drunk' && p.perceivedRoleId
                ? rolesMap[p.perceivedRoleId]
                : undefined;

            return (
              <div
                key={p.id}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
              >
                <RoleToken
                  role={trueRole}
                  rolesMap={rolesMap}
                  disguiseRole={disguiseRole}
                  alignment={p.alignment}
                  alive={p.alive}
                  ghostVoteAvailable={p.ghostVoteAvailable}
                  isTraveller={p.isTraveller}
                  size={tokenSize}
                  playerName={p.name}
                  seatNumber={idx + 1}
                  connected={p.connected || Boolean(p.isLocalOnly)}
                  unreadCount={unreadByPlayer[p.id] ?? 0}
                  reminders={p.reminders}
                  selected={state.dayTrack.aboutToDiePlayerId === p.id}
                  onClick={() => onSelectPlayer(p)}
                />
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-1.5">
          {players.map((p, idx) => {
            const trueRole = p.trueRoleId ? rolesMap[p.trueRoleId] : undefined;
            const disguiseRole =
              p.trueRoleId === 'drunk' && p.perceivedRoleId
                ? rolesMap[p.perceivedRoleId]
                : undefined;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPlayer(p)}
                className="w-full p-2.5 rounded-xl bg-[#181126] hover:bg-[#211734] border border-white/10 flex items-center justify-between gap-3 text-left transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <RoleToken
                    role={trueRole}
                    rolesMap={rolesMap}
                    disguiseRole={disguiseRole}
                    alignment={p.alignment}
                    alive={p.alive}
                    ghostVoteAvailable={p.ghostVoteAvailable}
                    isTraveller={p.isTraveller}
                    size="sm"
                    showRoleName={false}
                    seatNumber={idx + 1}
                    connected={p.connected || Boolean(p.isLocalOnly)}
                    unreadCount={unreadByPlayer[p.id] ?? 0}
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-stone-100 truncate">
                      {p.name}{' '}
                      {!p.alive && (
                        <span className="text-xs text-red-400">
                          (Mort • Vote: {p.ghostVoteAvailable ? 'Oui' : 'Épuisé'})
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-amber-300 truncate">
                      {trueRole ? trueRole.name : 'Sans rôle'}
                      {disguiseRole ? ` (croit être : ${disguiseRole.name})` : ''}
                    </div>
                    {p.storytellerNote && (
                      <div className="text-[11px] text-stone-400 italic truncate">
                        Note : {p.storytellerNote}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-1 max-w-[42%]">
                  {p.reminders.map((r) => {
                    const srcRole = rolesMap[r.sourceRoleId];
                    return (
                      <span
                        key={r.id}
                        title={srcRole ? `${srcRole.name} : ${r.label}` : r.label}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-purple-950 text-purple-200 border border-purple-500/40 inline-flex items-center gap-1"
                      >
                        {srcRole && (
                          <span className="w-4 h-4 rounded-full token-parchment inline-flex items-center justify-center shrink-0">
                            <img
                              src={getRoleIcon(srcRole)}
                              alt={srcRole.name}
                              className="w-3.5 h-3.5 object-contain"
                            />
                          </span>
                        )}
                        <span>{r.label}</span>
                      </span>
                    );
                  })}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Bluffs du Démon en rappel rapide sous le cercle */}
      {state.demonBluffRoleIds.length > 0 && (
        <div className="rounded-xl bg-black/35 border border-red-500/25 px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-stone-400 font-medium">Bluffs du Démon :</span>
          <div className="flex flex-wrap gap-2">
            {state.demonBluffRoleIds.map((bid) => {
              const r = rolesMap[bid];
              if (!r) return null;
              return (
                <span key={bid} className="flex items-center gap-1 text-red-200 font-semibold">
                  <img src={getRoleIcon(r)} alt="" className="w-4 h-4 object-contain" />
                  {r.name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Contrôles d'action de phase du Conteur */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        {state.phase === 'lobby' && (
          <button
            type="button"
            onClick={onStartFirstNight}
            disabled={!state.rolesDistributed}
            className="col-span-2 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
          >
            <Moon className="w-4 h-4" />
            Commencer la Première Nuit
          </button>
        )}

        {(state.phase === 'firstNight' || state.phase === 'otherNight') && (
          <button
            type="button"
            onClick={onStartDay}
            className="col-span-2 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
          >
            <Sun className="w-4 h-4" />
            Lever l’Aube & Annoncer les morts ({state.pendingNightDeathIds.length})
          </button>
        )}

        {state.phase === 'day' && (
          <>
            <button
              type="button"
              onClick={onOpenNominationModal}
              className="py-3 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
            >
              <Gavel className="w-4 h-4" />
              Nominations & Vote
            </button>
            <button
              type="button"
              onClick={onStartNextNight}
              className="py-3 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
            >
              <Moon className="w-4 h-4" />
              Passer à la Nuit {state.dayNumber + 1}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onOpenInfoComposer}
          className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-stone-200 font-bold text-xs flex items-center justify-center gap-1.5"
        >
          <Sparkles className="w-4 h-4 text-amber-300" />
          Montrer / Envoyer Info
        </button>

        <button
          type="button"
          onClick={onOpenVictoryModal}
          className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5"
        >
          <Crown className="w-4 h-4 text-amber-400" />
          Fin de partie / Victoire
        </button>
      </div>
    </div>
  );
};
