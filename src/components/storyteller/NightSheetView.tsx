import React, { useState } from 'react';
import {
  AlertTriangle,
  Beer,
  CheckCircle2,
  Circle,
  Eye,
  Moon,
  Send,
  Shield,
  Skull,
  Sun,
} from 'lucide-react';
import {
  HostGameState,
  NightInfoCardPayload,
  PlayerSeat,
} from '../../types/game';
import { META_NIGHT_STEPS, ScenarioDefinition } from '../../types/scenario';
import { getRoleIcon, getScenarioRolesMap } from '../../scenarios/registry';
import {
  computeGrimoireInsights,
  createSpyGrimoireCard,
  isPlayerDrunk,
  isPlayerPoisoned,
  isPlayerProtectedByMonk,
  uid,
} from '../../state/gameEngine';

interface NightSheetViewProps {
  state: HostGameState;
  scenario: ScenarioDefinition;
  onToggleStepDone: (stepKey: string) => void;
  onPlaceUniqueReminder: (params: {
    targetPlayerId: string;
    sourceRoleId: string;
    label: string;
  }) => void;
  onKillPlayerAtNight: (playerId: string) => void;
  onShowFullscreenCard: (card: NightInfoCardPayload) => void;
  onSendNightCard: (playerId: string, card: NightInfoCardPayload) => void;
  onOpenCustomInfoForPlayer: (playerId: string, presetTitle?: string) => void;
  onStartDay: () => void;
}

export const NightSheetView: React.FC<NightSheetViewProps> = ({
  state,
  scenario,
  onToggleStepDone,
  onPlaceUniqueReminder,
  onKillPlayerAtNight,
  onShowFullscreenCard,
  onSendNightCard,
  onOpenCustomInfoForPlayer,
  onStartDay,
}) => {
  const defaultSheet =
    state.phase === 'firstNight' || state.dayNumber <= 1 ? 'first' : 'other';
  const [sheetMode, setSheetMode] = useState<'first' | 'other'>(defaultSheet);
  const [impTargetWarning, setImpTargetWarning] = useState<string | null>(null);

  const rolesMap = getScenarioRolesMap(scenario);
  const insights = computeGrimoireInsights(state);
  const nonTravellerCount = state.players.filter((p) => !p.isTraveller).length;
  const orderList =
    sheetMode === 'first' ? scenario.firstNightOrder : scenario.otherNightOrder;

  const minions = state.players.filter(
    (p) => rolesMap[p.trueRoleId ?? '']?.team === 'minion'
  );
  const demons = state.players.filter(
    (p) => rolesMap[p.trueRoleId ?? '']?.team === 'demon'
  );

  // Détermine quels joueurs correspondent à une étape de rôle (vrai rôle OU faux rôle cru par l'Ivrogne !)
  const getActingPlayersForRole = (roleId: string): PlayerSeat[] =>
    state.players.filter(
      (p) => p.trueRoleId === roleId || (p.trueRoleId === 'drunk' && p.perceivedRoleId === roleId)
    );

  const handleImpAttack = (imp: PlayerSeat, target: PlayerSeat) => {
    setImpTargetWarning(null);
    if (isPlayerPoisoned(imp) || isPlayerDrunk(imp)) {
      setImpTargetWarning(
        `⚠️ ${imp.name} (Diablotin) est empoisonné/ivre : son attaque n'a aucun effet, personne ne meurt !`
      );
      return;
    }
    if (!target.alive) {
      setImpTargetWarning(
        `ℹ️ ${target.name} est déjà mort(e) : un joueur mort ne peut pas mourir deux fois (aucun mort annoncé à l'aube).`
      );
      return;
    }
    if (isPlayerProtectedByMonk(target, state.players)) {
      setImpTargetWarning(
        `🛡 ${target.name} est protégé(e) par le Moine (sobre) : l'attaque échoue, personne ne meurt cette nuit !`
      );
      return;
    }
    if (
      target.trueRoleId === 'soldier' &&
      !isPlayerPoisoned(target) &&
      !isPlayerDrunk(target)
    ) {
      setImpTargetWarning(
        `🛡 ${target.name} est le Soldat (sobre et sain) : immunisé contre le Démon, personne ne meurt !`
      );
      return;
    }
    if (
      target.trueRoleId === 'mayor' &&
      !isPlayerPoisoned(target) &&
      !isPlayerDrunk(target)
    ) {
      setImpTargetWarning(
        `🏛 ${target.name} est le Maire ! Vous pouvez soit le laisser mourir, soit cliquer sur un autre joueur ci-dessous pour faire rebondir la mort.`
      );
    }
    if (target.id === imp.id) {
      setImpTargetWarning(
        `🔥 Auto-sacrifice du Diablotin (Star-pass) ! ${imp.name} meurt : n'oubliez pas de transformer un Sbire vivant (Femme écarlate en priorité si ≥5 vivants) en nouveau Diablotin via le Grimoire.`
      );
    }
    onKillPlayerAtNight(target.id);
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Sélecteur Première Nuit / Autres Nuits */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#181126] border border-indigo-400/30 p-2.5">
        <div className="flex items-center gap-2 pl-1">
          <Moon className="w-4 h-4 text-indigo-300" />
          <span className="font-serif-gothic font-bold text-sm text-indigo-200">
            Feuille de Nuit
          </span>
        </div>
        <div className="flex rounded-xl bg-black/45 p-0.5 border border-white/10 text-xs">
          <button
            type="button"
            onClick={() => setSheetMode('first')}
            className={`px-3 py-1.5 rounded-lg font-bold transition ${
              sheetMode === 'first'
                ? 'bg-indigo-600 text-white'
                : 'text-stone-400 hover:text-white'
            }`}
          >
            1ère Nuit
          </button>
          <button
            type="button"
            onClick={() => setSheetMode('other')}
            className={`px-3 py-1.5 rounded-lg font-bold transition ${
              sheetMode === 'other'
                ? 'bg-indigo-600 text-white'
                : 'text-stone-400 hover:text-white'
            }`}
          >
            Autres Nuits
          </button>
        </div>
      </div>

      {/* Résumé des morts en attente pour l'Aube */}
      {state.pendingNightDeathIds.length > 0 && (
        <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-xs text-red-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Skull className="w-4 h-4 text-red-400 shrink-0" />
            <span>
              Morts cette nuit (annoncés à l’aube) :{' '}
              <strong>
                {state.pendingNightDeathIds
                  .map((id) => state.players.find((p) => p.id === id)?.name)
                  .filter(Boolean)
                  .join(', ')}
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* Liste ordonnée des étapes de la nuit */}
      <div className="space-y-2.5">
        {orderList.map((stepId) => {
          // 1) Étapes méta (Crépuscule, Info Sbires, Info Démon, Aube)
          if (stepId in META_NIGHT_STEPS) {
            const meta = META_NIGHT_STEPS[stepId as keyof typeof META_NIGHT_STEPS];
            if (meta.minBasePlayers && nonTravellerCount < meta.minBasePlayers) {
              return (
                <div
                  key={stepId}
                  className="p-3 rounded-xl bg-black/25 border border-white/5 text-xs text-stone-500"
                >
                  <span className="font-bold">{meta.name}</span> — Ignoré à moins de{' '}
                  {meta.minBasePlayers} joueurs (Sbires et Démon ne se connaissent pas !).
                </div>
              );
            }

            const stepKey = `${sheetMode}_${stepId}`;
            const done = state.completedNightSteps.includes(stepKey);

            return (
              <div
                key={stepId}
                className={`p-3.5 rounded-2xl border transition ${
                  done
                    ? 'bg-black/25 border-white/10 opacity-65'
                    : 'bg-[#1a132b] border-amber-500/35'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleStepDone(stepKey)}
                    className="mt-0.5 text-amber-400 shrink-0"
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>
                  <div className="flex-1 space-y-2 text-xs">
                    <div className="font-serif-gothic font-bold text-sm text-amber-200">
                      {meta.name}
                    </div>
                    <p className="text-stone-300 leading-relaxed">{meta.description}</p>

                    {stepId === 'minioninfo' && minions.length > 0 && demons.length > 0 && (
                      <div className="pt-1 space-y-2">
                        <div className="text-[11px] text-rose-200">
                          Sbire(s) : <strong>{minions.map((m) => m.name).join(', ')}</strong> • Démon :{' '}
                          <strong>{demons.map((d) => d.name).join(', ')}</strong>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onShowFullscreenCard({
                                id: uid('card'),
                                timestamp: Date.now(),
                                nightNumber: 1,
                                title: 'VOICI LE DÉMON :',
                                playerNames: demons.map((d) => d.name),
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-stone-100 font-semibold flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-300" />
                            Plein écran
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              for (const m of minions) {
                                const coMinions = minions
                                  .filter((x) => x.id !== m.id)
                                  .map((x) => x.name);
                                onSendNightCard(m.id, {
                                  id: uid('card'),
                                  timestamp: Date.now(),
                                  nightNumber: 1,
                                  title: 'INFORMATION SBIRE — VOICI LE DÉMON :',
                                  subtitle:
                                    coMinions.length > 0
                                      ? `Autres Sbires : ${coMinions.join(', ')}`
                                      : undefined,
                                  playerNames: demons.map((d) => d.name),
                                });
                              }
                              if (!done) onToggleStepDone(stepKey);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Envoyer aux Sbires
                          </button>
                        </div>
                      </div>
                    )}

                    {stepId === 'demoninfo' && demons.length > 0 && (
                      <div className="pt-1 space-y-2">
                        <div className="text-[11px] text-red-200">
                          Démon : <strong>{demons.map((d) => d.name).join(', ')}</strong> • Bluffs :{' '}
                          <strong>
                            {state.demonBluffRoleIds
                              .map((id) => rolesMap[id]?.name)
                              .filter(Boolean)
                              .join(', ') || 'Aucun choisi'}
                          </strong>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onShowFullscreenCard({
                                id: uid('card'),
                                timestamp: Date.now(),
                                nightNumber: 1,
                                title: 'CES RÔLES NE SONT PAS EN JEU (BLUFFS) :',
                                subtitle:
                                  minions.length > 0
                                    ? `Vos Sbires : ${minions.map((m) => m.name).join(', ')}`
                                    : undefined,
                                roleIds: state.demonBluffRoleIds,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-stone-100 font-semibold flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-300" />
                            Plein écran Bluffs
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              for (const d of demons) {
                                onSendNightCard(d.id, {
                                  id: uid('card'),
                                  timestamp: Date.now(),
                                  nightNumber: 1,
                                  title: 'INFORMATION DÉMON & 3 BLUFFS HORS-JEU',
                                  subtitle:
                                    minions.length > 0
                                      ? `Vos Sbires : ${minions.map((m) => m.name).join(', ')}`
                                      : 'Aucun Sbire',
                                  roleIds: state.demonBluffRoleIds,
                                  playerNames: minions.map((m) => `Sbire : ${m.name}`),
                                });
                              }
                              if (!done) onToggleStepDone(stepKey);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Envoyer au Démon
                          </button>
                        </div>
                      </div>
                    )}

                    {stepId === 'dawn' &&
                      (state.phase === 'firstNight' || state.phase === 'otherNight') && (
                        <button
                          type="button"
                          onClick={onStartDay}
                          className="mt-2 w-full py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold flex items-center justify-center gap-1.5"
                        >
                          <Sun className="w-4 h-4" />
                          Passer au Jour & Annoncer l’Aube
                        </button>
                      )}
                  </div>
                </div>
              </div>
            );
          }

          // 2) Étapes de personnages en jeu
          const role = rolesMap[stepId];
          if (!role) return null;
          const actingPlayers = getActingPlayersForRole(stepId);
          if (actingPlayers.length === 0) return null;

          return actingPlayers.map((actor) => {
            const stepKey = `${sheetMode}_${stepId}_${actor.id}`;
            const done = state.completedNightSteps.includes(stepKey);
            const poisoned = isPlayerPoisoned(actor);
            const drunk = actor.trueRoleId === 'drunk' || isPlayerDrunk(actor);
            const ravenkeeperDiedTonight =
              stepId === 'ravenkeeper' && state.pendingNightDeathIds.includes(actor.id);

            // Un joueur mort n'agit pas la nuit, sauf la Corneille morte CETTE nuit
            const skipBecauseDead = !actor.alive && !ravenkeeperDiedTonight;

            const reminderText =
              sheetMode === 'first' ? role.firstNightReminder : role.otherNightReminder;

            // Calculs d'aide pour Empathe / Fossoyeur
            const [leftNeighbor, rightNeighbor] =
              stepId === 'empath' ? insights.getAliveNeighbors(actor.id) : [null, null];
            const empathEvilCount =
              (leftNeighbor?.alignment === 'evil' ? 1 : 0) +
              (rightNeighbor?.alignment === 'evil' ? 1 : 0);

            const executedPlayer = state.dayTrack.executedTodayPlayerId
              ? state.players.find((p) => p.id === state.dayTrack.executedTodayPlayerId)
              : null;

            return (
              <div
                key={stepKey}
                className={`p-3.5 rounded-2xl border transition ${
                  skipBecauseDead
                    ? 'bg-black/20 border-white/5 opacity-45'
                    : done
                    ? 'bg-black/25 border-white/10 opacity-65'
                    : 'bg-[#181126] border-white/15'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleStepDone(stepKey)}
                    className="mt-1 text-amber-400 shrink-0"
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>

                  <div className="w-10 h-10 rounded-full token-parchment shrink-0 flex items-center justify-center">
                    <img
                      src={getRoleIcon(role)}
                      alt={role.name}
                      className="w-8 h-8 object-contain"
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-serif-gothic font-bold text-sm text-stone-100">
                        {role.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-amber-200 font-bold">
                        {actor.name}
                      </span>
                      {skipBecauseDead && (
                        <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 font-semibold">
                          💀 Mort — Ne pas réveiller
                        </span>
                      )}
                      {ravenkeeperDiedTonight && (
                        <span className="px-2 py-0.5 rounded bg-amber-500 text-black font-extrabold">
                          ⚡ Mort cette nuit — À RÉVEILLER !
                        </span>
                      )}
                    </div>

                    {/* Avertissements critiques : IVROGNE ou EMPOISONNÉ */}
                    {!skipBecauseDead && (drunk || poisoned) && (
                      <div className="p-2 rounded-xl bg-amber-950/80 border border-amber-400/70 text-amber-200 font-semibold flex items-start gap-2">
                        {drunk ? (
                          <Beer className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                        )}
                        <span>
                          {actor.trueRoleId === 'drunk'
                            ? `ATTENTION : ${actor.name} est L’IVROGNE (croit être ${role.name}) ! Sa capacité n'a aucun effet — vous pouvez lui donner une fausse information.`
                            : `ATTENTION : ${actor.name} est EMPOISONNÉ(E) ! Sa capacité ne fonctionne pas cette nuit (simulez son réveil, fausse info possible).`}
                        </span>
                      </div>
                    )}

                    {reminderText && (
                      <p className="text-stone-300 leading-relaxed">{reminderText}</p>
                    )}

                    {/* Outils interactifs intégrés selon le rôle */}
                    {!skipBecauseDead && (
                      <div className="space-y-2 pt-1">
                        {/* Empoisonneur : choisir la cible directement */}
                        {stepId === 'poisoner' && (
                          <div className="flex flex-wrap gap-1">
                            {state.players.map((target) => {
                              const isTarget = isPlayerPoisoned(target);
                              return (
                                <button
                                  key={target.id}
                                  type="button"
                                  onClick={() => {
                                    if (!drunk && !poisoned) {
                                      onPlaceUniqueReminder({
                                        targetPlayerId: target.id,
                                        sourceRoleId: 'poisoner',
                                        label: 'Empoisonné',
                                      });
                                    }
                                  }}
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                                    isTarget
                                      ? 'bg-emerald-600 text-black border-emerald-300 font-bold'
                                      : 'bg-black/40 border-white/10 text-stone-300'
                                  }`}
                                >
                                  ☠ {target.name}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Moine : choisir un autre joueur à protéger */}
                        {stepId === 'monk' && (
                          <div className="flex flex-wrap gap-1">
                            {state.players
                              .filter((t) => t.id !== actor.id)
                              .map((target) => {
                                const isSafe = target.reminders.some(
                                  (r) => r.sourceRoleId === 'monk'
                                );
                                return (
                                  <button
                                    key={target.id}
                                    type="button"
                                    onClick={() => {
                                      if (!drunk && !poisoned) {
                                        onPlaceUniqueReminder({
                                          targetPlayerId: target.id,
                                          sourceRoleId: 'monk',
                                          label: 'En sécurité',
                                        });
                                      }
                                    }}
                                    className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                                      isSafe
                                        ? 'bg-sky-500 text-black border-sky-200 font-bold'
                                        : 'bg-black/40 border-white/10 text-stone-300'
                                    }`}
                                  >
                                    <Shield className="w-3 h-3" />
                                    {target.name}
                                  </button>
                                );
                              })}
                          </div>
                        )}

                        {/* Majordome : choisir son Maître */}
                        {stepId === 'butler' && (
                          <div className="flex flex-wrap gap-1">
                            {state.players
                              .filter((t) => t.id !== actor.id)
                              .map((target) => {
                                const isMaster = target.reminders.some(
                                  (r) => r.sourceRoleId === 'butler'
                                );
                                return (
                                  <button
                                    key={target.id}
                                    type="button"
                                    onClick={() =>
                                      onPlaceUniqueReminder({
                                        targetPlayerId: target.id,
                                        sourceRoleId: 'butler',
                                        label: 'Maître',
                                      })
                                    }
                                    className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                                      isMaster
                                        ? 'bg-amber-500 text-black border-amber-200 font-bold'
                                        : 'bg-black/40 border-white/10 text-stone-300'
                                    }`}
                                  >
                                    👑 {target.name}
                                  </button>
                                );
                              })}
                          </div>
                        )}

                        {/* Diablotin : choisir la victime de la nuit */}
                        {stepId === 'imp' && (
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap gap-1">
                              {state.players.map((target) => {
                                const killedTonight = state.pendingNightDeathIds.includes(
                                  target.id
                                );
                                return (
                                  <button
                                    key={target.id}
                                    type="button"
                                    onClick={() => handleImpAttack(actor, target)}
                                    className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                                      killedTonight
                                        ? 'bg-red-600 text-white border-red-300 font-bold'
                                        : 'bg-black/40 border-white/10 text-stone-300 hover:border-red-400/50'
                                    }`}
                                  >
                                    🗡 {target.name} {!target.alive ? '(mort)' : ''}
                                  </button>
                                );
                              })}
                            </div>
                            {impTargetWarning && (
                              <div className="p-2 rounded-lg bg-black/50 border border-amber-400/50 text-[11px] text-amber-200">
                                {impTargetWarning}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Cuisinier : aide calcul des paires */}
                        {stepId === 'chef' && (
                          <div className="p-2 rounded-lg bg-black/40 border border-white/10 text-[11px] text-sky-200">
                            Calcul réel : <strong>{insights.chefEvilPairs} paire(s)</strong> de
                            joueurs maléfiques côte à côte (ajustez si Recluse/Espionne ou
                            Ivrogne/Empoisonné).
                          </div>
                        )}

                        {/* Empathe : aide calcul des voisins vivants */}
                        {stepId === 'empath' && (
                          <div className="p-2 rounded-lg bg-black/40 border border-white/10 text-[11px] text-sky-200">
                            Voisins vivants :{' '}
                            <strong>
                              {leftNeighbor?.name ?? '—'} & {rightNeighbor?.name ?? '—'}
                            </strong>{' '}
                            → Réel : <strong>{empathEvilCount} maléfique(s)</strong>.
                          </div>
                        )}

                        {/* Fossoyeur : rappel de l'exécuté du jour */}
                        {stepId === 'undertaker' && (
                          <div className="p-2 rounded-lg bg-black/40 border border-white/10 text-[11px] text-sky-200">
                            {executedPlayer ? (
                              <>
                                Exécuté aujourd’hui : <strong>{executedPlayer.name}</strong> (vrai
                                rôle :{' '}
                                <strong>
                                  {rolesMap[executedPlayer.trueRoleId ?? '']?.name ?? '?'}
                                </strong>
                                )
                              </>
                            ) : (
                              'Aucune exécution aujourd’hui : ne pas réveiller le Fossoyeur.'
                            )}
                          </div>
                        )}

                        {/* Espionne : montrer ou envoyer le Grimoire */}
                        {stepId === 'spy' && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onShowFullscreenCard(
                                  createSpyGrimoireCard(state, Math.max(1, state.dayNumber))
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-stone-100 font-semibold flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5 text-amber-300" />
                              Grimoire plein écran
                            </button>
                            {!drunk && !poisoned && (
                              <button
                                type="button"
                                onClick={() =>
                                  onSendNightCard(
                                    actor.id,
                                    createSpyGrimoireCard(state, Math.max(1, state.dayNumber))
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center gap-1"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Envoyer le Grimoire à {actor.name}
                              </button>
                            )}
                          </div>
                        )}

                        {/* Bouton universel : composer & envoyer/montrer une carte d'info à ce joueur */}
                        {[
                          'washerwoman',
                          'librarian',
                          'investigator',
                          'chef',
                          'empath',
                          'fortuneteller',
                          'undertaker',
                          'ravenkeeper',
                          'scarletwoman',
                        ].includes(stepId) && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenCustomInfoForPlayer(
                                actor.id,
                                stepId === 'scarletwoman'
                                  ? 'VOUS ÊTES :'
                                  : ['washerwoman', 'librarian', 'investigator'].includes(stepId)
                                  ? '1 DE CES 2 JOUEURS EST :'
                                  : ['undertaker', 'ravenkeeper'].includes(stepId)
                                  ? 'CE JOUEUR EST :'
                                  : 'RÉSULTAT DE VOTRE CAPACITÉ :'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-amber-200 font-semibold inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Composer carte d’info pour {actor.name}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          });
        })}
      </div>
    </div>
  );
};
