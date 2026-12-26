import React, { useEffect, useState } from 'react';
import {
  Gavel,
  Moon,
  NotebookPen,
  ScrollText,
  Sun,
  Trophy,
  Vote,
  X,
} from 'lucide-react';
import { PlayerSyncedView, PublicPlayerSeat } from '../../types/game';
import { ScenarioDefinition } from '../../types/scenario';
import { getBaseBreakdown } from '../../scenarios/breakdown';
import { getRoleIcon, getScenarioRolesMap } from '../../scenarios/registry';

interface PlayerNoteEntry {
  claimedRoleId?: string;
  note?: string;
}

interface PlayerTownSquareTabProps {
  view: PlayerSyncedView;
  scenario: ScenarioDefinition;
  onCastVote: (vote: boolean) => void;
}

export const PlayerTownSquareTab: React.FC<PlayerTownSquareTabProps> = ({
  view,
  scenario,
  onCastVote,
}) => {
  const storageKey = `botc_notes_${view.roomCode}_${view.me.id}`;
  const [notesBySeat, setNotesBySeat] = useState<Record<string, PlayerNoteEntry>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [editingSeat, setEditingSeat] = useState<PublicPlayerSeat | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(notesBySeat));
    } catch {
      // ignore
    }
  }, [notesBySeat, storageKey]);

  const rolesMap = getScenarioRolesMap(scenario);
  const seats = view.seats;
  const total = seats.length;
  const aliveCount = seats.filter((s) => s.alive).length;
  const nonTravellerCount = seats.filter((s) => !s.isTraveller).length;
  const majority = Math.max(1, Math.ceil(aliveCount / 2));
  const baseBreakdown = getBaseBreakdown(Math.max(5, nonTravellerCount));

  const activeNom = view.dayTrack.activeNomination;
  const nomNominator = activeNom
    ? seats.find((s) => s.id === activeNom.nominatorId)
    : null;
  const nomNominee = activeNom
    ? seats.find((s) => s.id === activeNom.nomineeId)
    : null;
  const iVoted = activeNom ? activeNom.votesFor.includes(view.me.id) : false;
  const canIVote = view.me.alive || view.me.ghostVoteAvailable || iVoted;

  const aboutToDieSeat = view.dayTrack.aboutToDiePlayerId
    ? seats.find((s) => s.id === view.dayTrack.aboutToDiePlayerId)
    : null;

  const radiusPercent = total <= 6 ? 35 : total <= 12 ? 39 : 42;

  return (
    <div className="space-y-4 pb-8">
      {/* En-tête Place du Village : Phase + Répartition de base */}
      <div className="rounded-2xl bg-[#181126] border border-amber-500/35 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {view.phase === 'day' ? (
              <Sun className="w-5 h-5 text-amber-400" />
            ) : view.phase === 'ended' ? (
              <Trophy className="w-5 h-5 text-emerald-400" />
            ) : (
              <Moon className="w-5 h-5 text-indigo-300" />
            )}
            <div>
              <h3 className="font-serif-gothic font-bold text-sm text-amber-200">
                {view.phase === 'lobby' && 'Salon d’attente'}
                {view.phase === 'firstNight' && 'Première Nuit — Fermez les yeux'}
                {view.phase === 'day' && `Place du Village — Jour ${view.dayNumber}`}
                {view.phase === 'otherNight' && `Nuit ${view.dayNumber} — Fermez les yeux`}
                {view.phase === 'ended' && 'Partie terminée'}
              </h3>
              <p className="text-[11px] text-stone-400">
                Survivants : <strong className="text-stone-100">{aliveCount}/{total}</strong> •
                Majorité exécution : <strong className="text-amber-300">{majority} voix</strong>
              </p>
            </div>
          </div>
        </div>

        {/* Répartition standard publique (sans révéler le Baron !) */}
        {nonTravellerCount >= 5 && (
          <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] pt-1 border-t border-white/10">
            <div className="py-1 rounded bg-sky-950/50 text-sky-300 font-semibold">
              {baseBreakdown.townsfolk} Villageois
            </div>
            <div className="py-1 rounded bg-cyan-950/50 text-cyan-300 font-semibold">
              {baseBreakdown.outsider} Marginaux
            </div>
            <div className="py-1 rounded bg-rose-950/50 text-rose-300 font-semibold">
              {baseBreakdown.minion} Sbires
            </div>
            <div className="py-1 rounded bg-red-950/60 text-red-400 font-semibold">
              {baseBreakdown.demon} Démon
            </div>
          </div>
        )}
      </div>

      {/* Bannière interactive de Vote lorsqu'une nomination est ouverte ! */}
      {activeNom && nomNominator && nomNominee && (
        <div className="p-4 rounded-2xl bg-amber-950/60 border-2 border-amber-400 space-y-3 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-200 font-bold text-sm">
              <Gavel className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {nomNominator.name} nomine {nomNominee.name}
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-black font-black text-xs">
              {activeNom.votesFor.length} / {majority} voix
            </span>
          </div>

          <button
            type="button"
            disabled={!canIVote}
            onClick={() => onCastVote(!iVoted)}
            className={`w-full py-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 transition ${
              iVoted
                ? 'bg-emerald-500 text-black shadow-lg'
                : !canIVote
                ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                : 'bg-amber-500 hover:bg-amber-400 text-black shadow'
            }`}
          >
            <Vote className="w-4 h-4" />
            {iVoted
              ? 'Main levée : Vous votez POUR (toucher pour baisser)'
              : !canIVote
              ? 'Vote fantôme déjà utilisé'
              : view.me.alive
              ? 'Lever la main : Voter POUR l’exécution'
              : 'Utiliser mon UNIQUE vote fantôme POUR'}
          </button>
        </div>
      )}

      {aboutToDieSeat && !view.dayTrack.executedTodayPlayerId && (
        <div className="px-3 py-2 rounded-xl bg-red-950/60 border border-red-500/40 text-xs text-red-200 font-semibold text-center">
          ⚖️ Sur la sellette : <strong>{aboutToDieSeat.name}</strong> (
          {view.dayTrack.highestVoteCount} voix)
        </div>
      )}

      {/* Cercle public de la Place du Village + Prise de notes privée sur chaque joueur */}
      {total > 0 && (
        <div className="relative w-full aspect-square max-w-[420px] mx-auto rounded-3xl grimoire-velvet border border-amber-500/30 shadow-xl overflow-hidden">
          <div className="absolute inset-[15%] rounded-full border border-amber-500/15 pointer-events-none" />
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-14 text-center">
            <NotebookPen className="w-5 h-5 text-amber-400/60 mb-1" />
            <span className="font-serif-gothic text-xs text-amber-200/80 font-bold">
              Place du Village
            </span>
            <span className="text-[10px] text-stone-400">
              Touchez un joueur pour noter vos hypothèses secrètes
            </span>
          </div>

          {seats.map((s, idx) => {
            const angleRad = (2 * Math.PI * idx) / total - Math.PI / 2;
            const leftPct = 50 + radiusPercent * Math.cos(angleRad);
            const topPct = 50 + radiusPercent * Math.sin(angleRad);
            const isMe = s.id === view.me.id;
            const myNote = notesBySeat[s.id];
            const claimedRole = s.publicTravellerRoleId
              ? rolesMap[s.publicTravellerRoleId]
              : myNote?.claimedRoleId
              ? rolesMap[myNote.claimedRoleId]
              : undefined;

            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setEditingSeat(s)}
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10 focus:outline-none active:scale-95 transition"
              >
                <div
                  className={`relative w-13 h-13 rounded-full flex items-center justify-center ${
                    s.alive ? 'token-parchment' : 'token-parchment-dead'
                  } ${
                    isMe
                      ? 'ring-3 ring-amber-400'
                      : s.isTraveller
                      ? 'ring-2 ring-amber-300'
                      : 'ring-1 ring-stone-400/60'
                  }`}
                >
                  {claimedRole ? (
                    <img
                      src={getRoleIcon(claimedRole)}
                      alt={claimedRole.name}
                      className={`w-10 h-10 object-contain ${s.alive ? '' : 'opacity-45'}`}
                    />
                  ) : (
                    <span
                      className={`font-serif-gothic font-bold text-sm ${
                        s.alive ? 'text-stone-800' : 'text-stone-300'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                  )}

                  {!s.alive && (
                    <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-xs">
                      💀
                    </span>
                  )}

                  {!s.alive && (
                    <span
                      className={`absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full text-[9px] font-bold flex items-center justify-center border ${
                        s.ghostVoteAvailable
                          ? 'bg-violet-600 border-violet-200 text-white'
                          : 'bg-zinc-900 border-zinc-600 text-zinc-500 line-through'
                      }`}
                    >
                      V
                    </span>
                  )}
                </div>

                <span
                  className={`mt-1 text-[10px] font-bold px-1.5 py-0.5 rounded max-w-[84px] truncate ${
                    isMe
                      ? 'bg-amber-500 text-black'
                      : s.alive
                      ? 'bg-black/75 text-stone-100'
                      : 'bg-zinc-900/90 text-zinc-400 line-through'
                  }`}
                >
                  {s.name}
                </span>
                {(claimedRole || myNote?.note) && (
                  <span className="text-[9px] text-amber-300 truncate max-w-[84px]">
                    {claimedRole ? `${s.isTraveller ? '' : '?'}${claimedRole.name}` : myNote?.note}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Journal public du village */}
      <div className="rounded-2xl bg-[#181126] border border-white/10 p-3.5 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-serif-gothic font-bold text-amber-200">
          <ScrollText className="w-4 h-4 text-amber-400" />
          Chronique de Ravenswood Bluff
        </div>
        <div className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
          {[...view.publicLog].reverse().map((entry) => (
            <div
              key={entry.id}
              className={`px-2.5 py-1.5 rounded-lg border ${
                entry.type === 'death' || entry.type === 'execution'
                  ? 'bg-red-950/40 border-red-500/30 text-red-200'
                  : entry.type === 'victory'
                  ? 'bg-amber-950/50 border-amber-400/50 text-amber-200 font-bold'
                  : 'bg-black/30 border-white/5 text-stone-300'
              }`}
            >
              {entry.text}
            </div>
          ))}
        </div>
      </div>

      {/* Modal Carnet d'enquête personnel du joueur */}
      {editingSeat && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-[#181126] border border-amber-500/40 p-4 space-y-3 text-xs pb-safe">
            <div className="flex items-center justify-between">
              <h4 className="font-serif-gothic font-bold text-sm text-amber-200">
                Mes notes secrètes sur #{editingSeat.seatIndex + 1} {editingSeat.name}
              </h4>
              <button
                type="button"
                onClick={() => setEditingSeat(null)}
                className="p-1 text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-stone-400 mb-1">
                Rôle suspecté / revendiqué (visible uniquement par vous) :
              </label>
              <div className="grid grid-cols-4 gap-1.5 max-h-48 overflow-y-auto p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setNotesBySeat((prev) => ({
                      ...prev,
                      [editingSeat.id]: { ...prev[editingSeat.id], claimedRoleId: undefined },
                    }))
                  }
                  className="p-2 rounded-xl bg-black/40 border border-white/10 text-stone-400 font-semibold"
                >
                  Aucun
                </button>
                {scenario.roles.map((r) => {
                  const active = notesBySeat[editingSeat.id]?.claimedRoleId === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        setNotesBySeat((prev) => ({
                          ...prev,
                          [editingSeat.id]: { ...prev[editingSeat.id], claimedRoleId: r.id },
                        }))
                      }
                      className={`p-1.5 rounded-xl border flex flex-col items-center gap-0.5 ${
                        active
                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                          : 'bg-black/30 border-white/5 text-stone-300'
                      }`}
                    >
                      <img src={getRoleIcon(r)} alt="" className="w-7 h-7 object-contain" />
                      <span className="text-[9px] truncate w-full text-center">{r.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <input
              type="text"
              value={notesBySeat[editingSeat.id]?.note ?? ''}
              onChange={(e) =>
                setNotesBySeat((prev) => ({
                  ...prev,
                  [editingSeat.id]: { ...prev[editingSeat.id], note: e.target.value },
                }))
              }
              placeholder="Note libre (ex: Se dit Lavandière sur Bob/Alice…)"
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-stone-100"
            />

            <button
              type="button"
              onClick={() => setEditingSeat(null)}
              className="w-full py-2.5 rounded-xl bg-amber-500 text-black font-extrabold"
            >
              Enregistrer ma note
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
