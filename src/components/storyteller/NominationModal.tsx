import React, { useState } from 'react';
import { AlertTriangle, Crown, Gavel, RotateCcw, Trophy, Vote, X } from 'lucide-react';
import { HostGameState } from '../../types/game';
import { Alignment, ScenarioDefinition } from '../../types/scenario';
import { getScenarioRolesMap } from '../../scenarios/registry';
import {
  computeGrimoireInsights,
  isPlayerDrunk,
  isPlayerPoisoned,
} from '../../state/gameEngine';

export const NominationModal: React.FC<{
  state: HostGameState;
  scenario: ScenarioDefinition;
  onOpenNomination: (nominatorId: string, nomineeId: string) => void;
  onToggleVote: (voterId: string) => void;
  onResolveNomination: () => void;
  onCancelNomination: () => void;
  onExecutePlayer: (playerId: string) => void;
  onClose: () => void;
}> = ({
  state,
  scenario,
  onOpenNomination,
  onToggleVote,
  onResolveNomination,
  onCancelNomination,
  onExecutePlayer,
  onClose,
}) => {
  const rolesMap = getScenarioRolesMap(scenario);
  const insights = computeGrimoireInsights(state);
  const ordered = insights.ordered;
  const alivePlayers = ordered.filter((p) => p.alive);

  const [nominatorId, setNominatorId] = useState(
    alivePlayers.find((p) => !state.dayTrack.nominatorsUsed.includes(p.id))?.id ??
      alivePlayers[0]?.id ??
      ''
  );
  const [nomineeId, setNomineeId] = useState(
    ordered.find((p) => !state.dayTrack.nomineesUsed.includes(p.id))?.id ??
      ordered[0]?.id ??
      ''
  );

  const activeNom = state.dayTrack.activeNomination;
  const nominee = activeNom ? ordered.find((p) => p.id === activeNom.nomineeId) : null;
  const nominator = activeNom ? ordered.find((p) => p.id === activeNom.nominatorId) : null;

  // Vérification automatique de l'Immaculée (Virgin) pour aider le Conteur !
  const nomineeIsVirginFirstTime =
    nominee &&
    nominee.trueRoleId === 'virgin' &&
    !nominee.reminders.some((r) => r.label.toLowerCase().includes('sans capacité'));

  const nominatorTrueTeam = nominator?.trueRoleId
    ? rolesMap[nominator.trueRoleId]?.team
    : undefined;

  const aboutToDie = state.dayTrack.aboutToDiePlayerId
    ? ordered.find((p) => p.id === state.dayTrack.aboutToDiePlayerId)
    : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#181126] border border-amber-500/40 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/35">
          <div className="flex items-center gap-2">
            <Gavel className="w-4 h-4 text-amber-400" />
            <h3 className="font-serif-gothic font-bold text-sm text-amber-200">
              Nominations & Votes — Jour {state.dayNumber}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* État actuel de la sellette */}
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="text-stone-400">
                Majorité requise :{' '}
                <strong className="text-amber-300">
                  {insights.voteMajorityThreshold} voix
                </strong>{' '}
                ({insights.aliveCount} vivants)
              </div>
              <div className="mt-0.5 text-stone-200">
                {state.dayTrack.executedTodayPlayerId ? (
                  <span className="text-red-300 font-bold">
                    Exécution du jour déjà effectuée.
                  </span>
                ) : aboutToDie ? (
                  <span>
                    Sur la sellette :{' '}
                    <strong className="text-amber-300">
                      {aboutToDie.name} ({state.dayTrack.highestVoteCount} voix)
                    </strong>
                  </span>
                ) : state.dayTrack.isTied ? (
                  <span className="text-amber-200">
                    Égalité à {state.dayTrack.highestVoteCount} voix : personne sur la sellette (il
                    faut {state.dayTrack.highestVoteCount + 1}+ voix).
                  </span>
                ) : (
                  'Personne sur la sellette pour le moment.'
                )}
              </div>
            </div>

            {aboutToDie && !state.dayTrack.executedTodayPlayerId && (
              <button
                type="button"
                onClick={() => {
                  onExecutePlayer(aboutToDie.id);
                  onClose();
                }}
                className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold shrink-0"
              >
                Exécuter {aboutToDie.name}
              </button>
            )}
          </div>

          {/* Soit une nomination est en cours de vote, soit on en ouvre une nouvelle */}
          {!activeNom ? (
            <div className="space-y-3 p-3.5 rounded-xl bg-black/30 border border-white/10">
              <div className="font-bold text-stone-200">Nouvelle nomination</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">
                    Nominateur (vivant)
                  </label>
                  <select
                    value={nominatorId}
                    onChange={(e) => setNominatorId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/60 border border-white/15 text-stone-100"
                  >
                    {alivePlayers.map((p) => {
                      const used = state.dayTrack.nominatorsUsed.includes(p.id);
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} {used ? '(déjà nominé)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">
                    Nominé (accusé)
                  </label>
                  <select
                    value={nomineeId}
                    onChange={(e) => setNomineeId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/60 border border-white/15 text-stone-100"
                  >
                    {ordered.map((p) => {
                      const used = state.dayTrack.nomineesUsed.includes(p.id);
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} {used ? '(déjà accusé)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={!nominatorId || !nomineeId}
                onClick={() => onOpenNomination(nominatorId, nomineeId)}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold"
              >
                Lancer l’appel aux votes
              </button>
            </div>
          ) : (
            <div className="space-y-3 p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/40">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-200 text-sm">
                  {nominator?.name} nomine {nominee?.name}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-500 text-black font-extrabold">
                  {activeNom.votesFor.length} voix
                </span>
              </div>

              {/* Alerte spéciale Immaculée (Virgin) */}
              {nomineeIsVirginFirstTime && nominator && nominee && (
                <div className="p-2.5 rounded-xl bg-purple-950 border border-purple-400/60 text-purple-100 space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                    Première nomination de l’Immaculée ({nominee.name}) !
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {isPlayerPoisoned(nominee) || isPlayerDrunk(nominee) ? (
                      <>
                        L’Immaculée est <strong>empoisonnée / ivre</strong> : rien ne se passe (mais
                        elle perd quand même sa capacité — ajoutez-lui « Sans capacité »).
                      </>
                    ) : nominatorTrueTeam === 'townsfolk' ? (
                      <>
                        <strong>{nominator.name} est un vrai Villageois !</strong> Il/elle doit être{' '}
                        <strong>exécuté(e) immédiatement</strong> et la journée prend fin !
                      </>
                    ) : nominator.trueRoleId === 'spy' ? (
                      <>
                        <strong>{nominator.name} est l’Espionne</strong> : vous pouvez choisir de
                        l’enregistrer comme Villageois (exécution immédiate) ou non !
                      </>
                    ) : (
                      <>
                        <strong>{nominator.name} n’est PAS un Villageois</strong> (vrai rôle :{' '}
                        {rolesMap[nominator.trueRoleId ?? '']?.name}). Le vote continue normalement
                        et l’Immaculée perd sa capacité.
                      </>
                    )}
                  </p>
                  {!isPlayerPoisoned(nominee) &&
                    !isPlayerDrunk(nominee) &&
                    (nominatorTrueTeam === 'townsfolk' || nominator.trueRoleId === 'spy') && (
                      <button
                        type="button"
                        onClick={() => {
                          onCancelNomination();
                          onExecutePlayer(nominator.id);
                          onClose();
                        }}
                        className="w-full py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold"
                      >
                        Déclencher l’Immaculée : Exécuter {nominator.name} immédiatement
                      </button>
                    )}
                </div>
              )}

              <p className="text-[11px] text-stone-400">
                Touchez les joueurs qui lèvent la main (les joueurs peuvent aussi voter depuis leur
                téléphone) :
              </p>

              <div className="grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto">
                {ordered.map((p) => {
                  const voted = activeNom.votesFor.includes(p.id);
                  const canVote = p.alive || p.ghostVoteAvailable || voted;
                  const butlerMaster = p.trueRoleId === 'butler'
                    ? ordered.find((m) => m.reminders.some((r) => r.sourceRoleId === 'butler'))
                    : null;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!canVote}
                      onClick={() => onToggleVote(p.id)}
                      className={`p-2 rounded-xl border text-left flex items-center justify-between transition ${
                        voted
                          ? 'bg-amber-500 text-black border-amber-300 font-bold'
                          : !canVote
                          ? 'bg-black/20 border-white/5 text-zinc-600 cursor-not-allowed'
                          : 'bg-black/40 border-white/10 text-stone-200 hover:border-white/25'
                      }`}
                    >
                      <div className="truncate">
                        <span>
                          #{p.seatIndex + 1} {p.name}
                        </span>
                        {!p.alive && (
                          <span className="block text-[9px] opacity-80">
                            💀 Vote fantôme
                          </span>
                        )}
                        {butlerMaster && (
                          <span className="block text-[9px] opacity-80">
                            Majordome (Maître: {butlerMaster.name})
                          </span>
                        )}
                      </div>
                      <Vote className="w-4 h-4 shrink-0" />
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCancelNomination}
                  className="px-3 py-2 rounded-xl bg-white/10 text-stone-300 font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={onResolveNomination}
                  className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold"
                >
                  Valider le décompte ({activeNom.votesFor.length} voix)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const VictoryModal: React.FC<{
  state: HostGameState;
  onDeclareVictory: (team: Alignment, reason: string) => void;
  onResetToLobby: () => void;
  onClose: () => void;
}> = ({ state, onDeclareVictory, onResetToLobby, onClose }) => {
  const [reason, setReason] = useState(
    state.winner?.reason ?? 'Le Démon a été exécuté par le village !'
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-[#181126] border border-amber-500/40 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/35">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-400" />
            <h3 className="font-serif-gothic font-bold text-sm text-amber-200">
              Fin de partie & Nouvelle manche
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <p className="text-stone-300 leading-relaxed">
            Déclarer la victoire révèle le Grimoire complet sur les téléphones de tous les joueurs :
          </p>

          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motif de fin de partie…"
            className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-stone-100"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onDeclareVictory('good', reason || 'Victoire de l’équipe du Bien !');
                onClose();
              }}
              className="py-3 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold flex flex-col items-center gap-1"
            >
              <Trophy className="w-5 h-5" />
              Victoire du Bien
            </button>
            <button
              type="button"
              onClick={() => {
                onDeclareVictory('evil', reason || 'Victoire de l’équipe du Mal !');
                onClose();
              }}
              className="py-3 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold flex flex-col items-center gap-1"
            >
              <Trophy className="w-5 h-5" />
              Victoire du Mal
            </button>
          </div>

          <div className="pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                onResetToLobby();
                onClose();
              }}
              className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-amber-200 font-bold flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              Nouvelle manche (garder les joueurs connectés)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
