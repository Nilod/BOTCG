import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Beer,
  Check,
  CheckCircle2,
  Circle,
  Eye,
  Gavel,
  Moon,
  Send,
  Shield,
  Skull,
  Sun,
  X,
} from 'lucide-react';
import {
  HostGameState,
  NightInfoCardPayload,
  PlayerSeat,
} from '../../types/game';
import {
  META_NIGHT_STEPS,
  RoleDefinition,
  ScenarioDefinition,
  TEAM_LABELS_FR,
  TeamType,
} from '../../types/scenario';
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
  onClearRoleReminders: (sourceRoleId: string) => void;
  onSelectImpNightVictim: (victimId: string | null) => void;
  onSetExecutedToday: (playerId: string | null) => void;
  onShowFullscreenCard: (card: NightInfoCardPayload) => void;
  onSendNightCard: (playerId: string, card: NightInfoCardPayload) => void;
  onOpenCustomInfoForPlayer: (playerId: string, presetTitle?: string) => void;
  onStartDay: () => void;
}

type PairInfoRoleId = 'washerwoman' | 'librarian' | 'investigator';

const PAIR_ROLE_CONFIG: Record<
  PairInfoRoleId,
  {
    targetTeam: TeamType;
    primaryReminder: string;
    teamLabel: string;
    allowZero?: boolean;
  }
> = {
  washerwoman: {
    targetTeam: 'townsfolk',
    primaryReminder: 'Villageois',
    teamLabel: 'Villageois',
  },
  librarian: {
    targetTeam: 'outsider',
    primaryReminder: 'Marginal',
    teamLabel: 'Marginal',
    allowZero: true,
  },
  investigator: {
    targetTeam: 'minion',
    primaryReminder: 'Sbire',
    teamLabel: 'Sbire',
  },
};

/**
 * Aide interactive intégrée pour Lavandière, Archiviste et Détective :
 * permet de choisir en 1 clic le rôle révélé + les 2 joueurs désignés,
 * pose automatiquement les jetons de rappel dans le Grimoire et affiche/envoie la carte.
 */
const FirstNightPairHelper: React.FC<{
  roleId: PairInfoRoleId;
  actor: PlayerSeat;
  actorDrunkOrPoisoned: boolean;
  state: HostGameState;
  scenario: ScenarioDefinition;
  rolesMap: Record<string, RoleDefinition>;
  stepDone: boolean;
  onMarkStepDone: () => void;
  onPlaceUniqueReminder: (params: {
    targetPlayerId: string;
    sourceRoleId: string;
    label: string;
  }) => void;
  onClearRoleReminders: (sourceRoleId: string) => void;
  onShowFullscreenCard: (card: NightInfoCardPayload) => void;
  onSendNightCard: (playerId: string, card: NightInfoCardPayload) => void;
}> = ({
  roleId,
  actor,
  actorDrunkOrPoisoned,
  state,
  scenario,
  rolesMap,
  stepDone,
  onMarkStepDone,
  onPlaceUniqueReminder,
  onClearRoleReminders,
  onShowFullscreenCard,
  onSendNightCard,
}) => {
  const cfg = PAIR_ROLE_CONFIG[roleId];
  const sourceRoleDef = rolesMap[roleId];
  const orderedPlayers = [...state.players].sort((a, b) => a.seatIndex - b.seatIndex);
  const otherPlayers = orderedPlayers.filter((p) => p.id !== actor.id);

  // Récupérer les joueurs portant déjà les marqueurs de ce rôle s'ils ont déjà été validés
  const existingPrimaryHolder = orderedPlayers.find((p) =>
    p.reminders.some((r) => r.sourceRoleId === roleId && r.label === cfg.primaryReminder)
  );
  const existingDecoyHolder = orderedPlayers.find((p) =>
    p.reminders.some((r) => r.sourceRoleId === roleId && r.label === 'Fausse piste')
  );

  // Pré-sélection intelligente à l'ouverture si un joueur en jeu porte un rôle de l'équipe cible
  const initialInPlayHolder =
    existingPrimaryHolder ??
    otherPlayers.find((p) => rolesMap[p.trueRoleId ?? '']?.team === cfg.targetTeam);

  const [zeroMode, setZeroMode] = useState<boolean>(
    Boolean(
      cfg.allowZero &&
        !existingPrimaryHolder &&
        !initialInPlayHolder &&
        !actorDrunkOrPoisoned
    )
  );
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(() => {
    if (
      cfg.allowZero &&
      !existingPrimaryHolder &&
      !initialInPlayHolder &&
      !actorDrunkOrPoisoned
    ) {
      return null;
    }
    if (
      existingPrimaryHolder?.trueRoleId &&
      rolesMap[existingPrimaryHolder.trueRoleId]?.team === cfg.targetTeam
    ) {
      return existingPrimaryHolder.trueRoleId;
    }
    if (initialInPlayHolder?.trueRoleId) {
      return initialInPlayHolder.trueRoleId;
    }
    return (
      scenario.roles.find((r) => r.team === cfg.targetTeam && r.id !== roleId)?.id ??
      null
    );
  });
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>(() => {
    if (existingPrimaryHolder && existingDecoyHolder) {
      return [existingPrimaryHolder.id, existingDecoyHolder.id];
    }
    if (existingPrimaryHolder) {
      return [existingPrimaryHolder.id];
    }
    return initialInPlayHolder ? [initialInPlayHolder.id] : [];
  });
  const [showAllTeams, setShowAllTeams] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Rôles proposés : équipe cible par défaut (triée avec les rôles en jeu en premier), ou tous les rôles
  const candidateRoles = (
    showAllTeams
      ? scenario.roles
      : scenario.roles.filter((r) => r.team === cfg.targetTeam)
  )
    .slice()
    .sort((a, b) => {
      const aInPlay = otherPlayers.some((p) => p.trueRoleId === a.id) ? 0 : 1;
      const bInPlay = otherPlayers.some((p) => p.trueRoleId === b.id) ? 0 : 1;
      return aInPlay - bInPlay;
    });

  const spyPlayers = orderedPlayers.filter((p) => p.trueRoleId === 'spy');
  const reclusePlayers = orderedPlayers.filter((p) => p.trueRoleId === 'recluse');

  const handlePickRole = (pickedRole: RoleDefinition) => {
    setFeedbackMsg(null);
    setZeroMode(false);
    setSelectedRoleId(pickedRole.id);
    const holder = otherPlayers.find((p) => p.trueRoleId === pickedRole.id);
    if (holder && !actorDrunkOrPoisoned) {
      setSelectedPlayerIds((prev) => {
        if (prev[0] === holder.id) return prev;
        const decoy = prev.find((id) => id !== holder.id);
        return decoy ? [holder.id, decoy] : [holder.id];
      });
    }
  };

  const handleTogglePlayer = (playerId: string) => {
    setFeedbackMsg(null);
    setSelectedPlayerIds((prev) => {
      if (prev.includes(playerId)) {
        return prev.filter((id) => id !== playerId);
      }
      if (prev.length < 2) {
        return [...prev, playerId];
      }
      // Si 2 joueurs sont déjà sélectionnés, remplace le 2e (fausse piste) en 1 clic
      return [prev[0], playerId];
    });
  };

  const canValidateMarkers = zeroMode || selectedPlayerIds.length === 2;
  const isReadyForCard =
    zeroMode || (Boolean(selectedRoleId) && selectedPlayerIds.length === 2);

  const commitRemindersOnly = () => {
    if (zeroMode) {
      onClearRoleReminders(roleId);
      return;
    }
    if (selectedPlayerIds.length === 2) {
      onPlaceUniqueReminder({
        targetPlayerId: selectedPlayerIds[0],
        sourceRoleId: roleId,
        label: cfg.primaryReminder,
      });
      onPlaceUniqueReminder({
        targetPlayerId: selectedPlayerIds[1],
        sourceRoleId: roleId,
        label: 'Fausse piste',
      });
    }
  };

  const commitRemindersAndBuildCard = (): NightInfoCardPayload => {
    commitRemindersOnly();

    if (zeroMode) {
      return {
        id: uid('card'),
        timestamp: Date.now(),
        nightNumber: Math.max(1, state.dayNumber),
        title: 'AUCUN MARGINAL EN JEU :',
        numberSignal: 0,
      };
    }

    const pNames = selectedPlayerIds.map(
      (id) => state.players.find((p) => p.id === id)?.name ?? '?'
    );

    return {
      id: uid('card'),
      timestamp: Date.now(),
      nightNumber: Math.max(1, state.dayNumber),
      title: '1 DE CES 2 JOUEURS EST :',
      playerNames: pNames,
      roleIds: selectedRoleId ? [selectedRoleId] : undefined,
    };
  };

  // Liste des joueurs à proposer : autres joueurs d'abord, acteur en dernier si besoin
  const selectablePlayers = [...otherPlayers, ...orderedPlayers.filter((p) => p.id === actor.id)];

  return (
    <div className="p-2.5 rounded-xl bg-black/45 border border-indigo-400/35 space-y-2.5">
      {/* Étape 1 : Rôle révélé */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-indigo-200">
            1. Rôle {cfg.teamLabel} révélé :
          </span>
          <button
            type="button"
            onClick={() => setShowAllTeams((v) => !v)}
            className="text-[10px] text-amber-300 hover:underline"
          >
            {showAllTeams ? `${cfg.teamLabel} uniquement` : 'Voir tous les rôles'}
          </button>
        </div>

        {(roleId === 'washerwoman' || roleId === 'librarian') && spyPlayers.length > 0 && (
          <p className="text-[10px] text-purple-200/90">
            🕵️ Espionne en jeu ({spyPlayers.map((p) => p.name).join(', ')}) : peut s’enregistrer
            comme un {cfg.teamLabel}.
          </p>
        )}
        {(roleId === 'librarian' || roleId === 'investigator') && reclusePlayers.length > 0 && (
          <p className="text-[10px] text-cyan-200/90">
            🕯 Recluse en jeu ({reclusePlayers.map((p) => p.name).join(', ')}) : peut s’enregistrer
            comme un Sbire (ou 0 Marginal).
          </p>
        )}

        <div className="flex flex-wrap gap-1.5">
          {cfg.allowZero && (
            <button
              type="button"
              onClick={() => {
                setFeedbackMsg(null);
                setZeroMode(true);
                setSelectedRoleId(null);
              }}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition ${
                zeroMode
                  ? 'bg-amber-500 text-black border-amber-300 shadow'
                  : 'bg-black/45 border-white/15 text-stone-200 hover:border-amber-400/50'
              }`}
            >
              0 (Aucun Marginal)
            </button>
          )}

          {candidateRoles.map((r) => {
            const holders = otherPlayers.filter((p) => p.trueRoleId === r.id);
            const active = !zeroMode && selectedRoleId === r.id;
            const isInPlay = holders.length > 0;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => handlePickRole(r)}
                className={`px-2 py-1 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-amber-500 text-black border-amber-300 font-bold shadow'
                    : isInPlay
                    ? 'bg-emerald-950/60 border-emerald-400/55 text-emerald-100 hover:bg-emerald-900/60'
                    : 'bg-black/40 border-white/10 text-stone-300 hover:border-white/25'
                }`}
              >
                <img src={getRoleIcon(r)} alt="" className="w-4 h-4 object-contain" />
                <span>{r.name}</span>
                {isInPlay && (
                  <span
                    className={`text-[9px] px-1 py-0.2 rounded font-bold ${
                      active
                        ? 'bg-black/20 text-black'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {holders.map((h) => h.name).join(', ')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Étape 2 : Les 2 joueurs désignés */}
      {!zeroMode && (
        <div className="space-y-1.5 pt-1 border-t border-white/10">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-indigo-200">
              2. Choisir les 2 joueurs ({selectedPlayerIds.length}/2) :
            </span>
            {selectedPlayerIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedPlayerIds([])}
                className="text-[10px] text-stone-400 hover:text-stone-200"
              >
                Effacer
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectablePlayers.map((p) => {
              const selIdx = selectedPlayerIds.indexOf(p.id);
              const isSelected = selIdx !== -1;
              const badgeLabel =
                selIdx === 0 ? cfg.primaryReminder : selIdx === 1 ? 'Fausse piste' : null;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleTogglePlayer(p.id)}
                  className={`px-2.5 py-1 rounded-xl border text-[11px] font-semibold flex items-center gap-1 transition ${
                    selIdx === 0
                      ? 'bg-amber-500 text-black border-amber-300 font-bold'
                      : selIdx === 1
                      ? 'bg-indigo-500 text-white border-indigo-300 font-bold'
                      : 'bg-black/40 border-white/10 text-stone-300 hover:border-white/25'
                  }`}
                >
                  <span>
                    #{p.seatIndex + 1} {p.name}
                    {p.id === actor.id ? ' (soi)' : ''}
                  </span>
                  {isSelected && badgeLabel && (
                    <span
                      className={`text-[9px] px-1 py-0.2 rounded inline-flex items-center gap-1 ${
                        selIdx === 0 ? 'bg-black/20 text-black' : 'bg-black/25 text-indigo-100'
                      }`}
                    >
                      {sourceRoleDef && (
                        <span className="w-3.5 h-3.5 rounded-full token-parchment inline-flex items-center justify-center shrink-0">
                          <img
                            src={getRoleIcon(sourceRoleDef)}
                            alt=""
                            className="w-3 h-3 object-contain"
                          />
                        </span>
                      )}
                      {badgeLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Étape 3 : Valider (placer les marqueurs seuls), Plein écran ou Envoyer */}
      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
        <button
          type="button"
          disabled={!canValidateMarkers}
          onClick={() => {
            commitRemindersOnly();
            setFeedbackMsg(zeroMode ? '✓ Validé (0 Marginal)' : '✓ Marqueurs placés !');
            if (!stepDone) onMarkStepDone();
          }}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-extrabold flex items-center gap-1"
          title="Placer les marqueurs dans le Grimoire et cocher l'étape sans envoyer de carte au joueur"
        >
          <Check className="w-3.5 h-3.5" />
          Valider
        </button>

        <button
          type="button"
          disabled={!isReadyForCard}
          onClick={() => onShowFullscreenCard(commitRemindersAndBuildCard())}
          className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-35 text-stone-100 font-semibold flex items-center gap-1"
        >
          <Eye className="w-3.5 h-3.5 text-amber-300" />
          Plein écran
        </button>

        <button
          type="button"
          disabled={!isReadyForCard}
          onClick={() => {
            const card = commitRemindersAndBuildCard();
            onSendNightCard(actor.id, card);
            setFeedbackMsg('✓ Marqueurs placés & envoyé !');
            if (!stepDone) onMarkStepDone();
          }}
          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-extrabold flex items-center gap-1"
        >
          <Send className="w-3.5 h-3.5" />
          Envoyer à {actor.name}
        </button>

        {feedbackMsg && (
          <span className="text-[11px] text-emerald-300 font-bold flex items-center gap-1">
            {feedbackMsg}
          </span>
        )}
      </div>
    </div>
  );
};

/**
 * Aide interactive intégrée pour le Fossoyeur (Undertaker) :
 * affiche clairement la personne exécutée durant la journée et son vrai rôle (avec jeton),
 * permet de corriger l'exécuté ou de choisir un rôle alternatif (ivre/empoisonné/Espionne/Recluse),
 * et d'afficher ou d'envoyer la carte en 1 clic.
 */
const UndertakerNightHelper: React.FC<{
  actor: PlayerSeat;
  actorDrunkOrPoisoned: boolean;
  executedPlayer: PlayerSeat | null;
  state: HostGameState;
  scenario: ScenarioDefinition;
  rolesMap: Record<string, RoleDefinition>;
  stepDone: boolean;
  onMarkStepDone: () => void;
  onSetExecutedToday: (playerId: string | null) => void;
  onShowFullscreenCard: (card: NightInfoCardPayload) => void;
  onSendNightCard: (playerId: string, card: NightInfoCardPayload) => void;
}> = ({
  actor,
  actorDrunkOrPoisoned,
  executedPlayer,
  state,
  scenario,
  rolesMap,
  stepDone,
  onMarkStepDone,
  onSetExecutedToday,
  onShowFullscreenCard,
  onSendNightCard,
}) => {
  const [overrideRoleId, setOverrideRoleId] = useState<string | null>(null);
  const [showRoleOverridePicker, setShowRoleOverridePicker] = useState(false);
  const [showPlayerCorrectionPicker, setShowPlayerCorrectionPicker] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);

  const orderedPlayers = [...state.players].sort((a, b) => a.seatIndex - b.seatIndex);
  const allRoles = [...scenario.roles, ...scenario.travellers];

  const trueRole =
    executedPlayer?.trueRoleId ? rolesMap[executedPlayer.trueRoleId] : undefined;
  const perceivedRole =
    executedPlayer?.perceivedRoleId ? rolesMap[executedPlayer.perceivedRoleId] : undefined;

  const shownRoleId = overrideRoleId ?? executedPlayer?.trueRoleId ?? null;
  const shownRole = shownRoleId ? rolesMap[shownRoleId] : undefined;

  const buildUndertakerCard = (): NightInfoCardPayload | null => {
    if (!executedPlayer || !shownRole) return null;
    return {
      id: uid('card'),
      timestamp: Date.now(),
      nightNumber: Math.max(1, state.dayNumber),
      title: 'EXÉCUTÉ AUJOURD’HUI :',
      playerNames: [executedPlayer.name],
      roleIds: [shownRole.id],
    };
  };

  return (
    <div className="p-3 rounded-xl bg-black/45 border border-sky-400/40 space-y-2.5">
      {executedPlayer ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1">
              <Gavel className="w-3.5 h-3.5" />
              Personne exécutée durant la journée
            </span>
            <button
              type="button"
              onClick={() => setShowPlayerCorrectionPicker((v) => !v)}
              className="text-[10px] text-stone-400 hover:text-amber-200 underline"
            >
              {showPlayerCorrectionPicker ? 'Fermer' : 'Changer l’exécuté'}
            </button>
          </div>

          {/* Carte visuelle du joueur exécuté et de son véritable rôle */}
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-sky-950/40 border border-sky-400/35">
            <div className="w-12 h-12 rounded-full token-parchment shrink-0 flex items-center justify-center ring-2 ring-amber-400/60">
              {trueRole ? (
                <img
                  src={getRoleIcon(trueRole, executedPlayer.alignment)}
                  alt={trueRole.name}
                  className="w-10 h-10 object-contain"
                />
              ) : (
                <span className="font-bold text-stone-700">?</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-stone-200">
                Joueur exécuté :{' '}
                <strong className="text-amber-200 text-sm">{executedPlayer.name}</strong>
              </div>
              <div className="text-xs text-sky-200 mt-0.5">
                Vrai rôle :{' '}
                <strong className="text-white text-sm">
                  {trueRole ? trueRole.name : 'Aucun rôle'}
                </strong>
                {trueRole && (
                  <span className="text-[11px] text-stone-400">
                    {' '}
                    ({TEAM_LABELS_FR[trueRole.team].singular})
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Rappels spécifiques d'Almanach (Ivrogne / Espionne / Recluse) */}
          {executedPlayer.trueRoleId === 'drunk' && (
            <p className="text-[11px] text-amber-200 bg-amber-950/45 border border-amber-400/40 rounded-lg px-2.5 py-1.5">
              🍺 {executedPlayer.name} était l’<strong>Ivrogne</strong> (croyait être{' '}
              <strong>{perceivedRole?.name ?? '?'}</strong>) : un Fossoyeur sobre et sain voit le
              jeton <strong>Ivrogne</strong>.
            </p>
          )}
          {executedPlayer.trueRoleId === 'spy' && (
            <p className="text-[11px] text-purple-200 bg-purple-950/45 border border-purple-400/40 rounded-lg px-2.5 py-1.5">
              🕵️ {executedPlayer.name} était l’<strong>Espionne</strong> : vous pouvez aussi
              choisir de lui montrer un rôle de Villageois ou de Marginal.
            </p>
          )}
          {executedPlayer.trueRoleId === 'recluse' && (
            <p className="text-[11px] text-cyan-200 bg-cyan-950/45 border border-cyan-400/40 rounded-lg px-2.5 py-1.5">
              🕯 {executedPlayer.name} était la <strong>Recluse</strong> : vous pouvez aussi
              choisir de lui montrer un rôle de Sbire ou de Démon.
            </p>
          )}

          {/* Option pour montrer un rôle différent (si Fossoyeur ivre/empoisonné ou Espionne/Recluse) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-stone-300">
                Rôle à révéler :{' '}
                <strong className="text-amber-300">{shownRole?.name ?? '—'}</strong>
                {overrideRoleId && overrideRoleId !== executedPlayer.trueRoleId && (
                  <span className="ml-1 text-[10px] text-amber-400">(modifié)</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setShowRoleOverridePicker((v) => !v)}
                className="text-[11px] text-amber-300 hover:underline font-semibold"
              >
                {showRoleOverridePicker
                  ? 'Masquer les rôles'
                  : actorDrunkOrPoisoned
                  ? 'Choisir un faux rôle…'
                  : 'Montrer un autre rôle…'}
              </button>
            </div>

            {showRoleOverridePicker && (
              <div className="flex flex-wrap gap-1.5 pt-1 max-h-36 overflow-y-auto">
                {allRoles.map((r) => {
                  const active = shownRoleId === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSentSuccess(false);
                        setOverrideRoleId(
                          r.id === executedPlayer.trueRoleId ? null : r.id
                        );
                      }}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition ${
                        active
                          ? 'bg-amber-500 text-black border-amber-300 font-bold'
                          : 'bg-black/40 border-white/10 text-stone-300'
                      }`}
                    >
                      <img src={getRoleIcon(r)} alt="" className="w-4 h-4 object-contain" />
                      <span>{r.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Boutons 1-clic : Plein écran ou Envoyer au Fossoyeur */}
          {shownRole && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  const card = buildUndertakerCard();
                  if (card) onShowFullscreenCard(card);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-stone-100 font-semibold flex items-center gap-1"
              >
                <Eye className="w-3.5 h-3.5 text-amber-300" />
                Plein écran ({shownRole.name})
              </button>
              <button
                type="button"
                onClick={() => {
                  const card = buildUndertakerCard();
                  if (!card) return;
                  onSendNightCard(actor.id, card);
                  setSentSuccess(true);
                  if (!stepDone) onMarkStepDone();
                }}
                className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-black font-extrabold flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                Envoyer à {actor.name}
              </button>
              {sentSuccess && (
                <span className="text-[11px] text-emerald-300 font-bold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Envoyé !
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="flex items-center justify-between gap-2 text-[11px] text-sky-200">
          <span>Aucune exécution enregistrée aujourd’hui : ne pas réveiller le Fossoyeur.</span>
          <button
            type="button"
            onClick={() => setShowPlayerCorrectionPicker((v) => !v)}
            className="text-amber-300 hover:underline font-semibold shrink-0"
          >
            {showPlayerCorrectionPicker ? 'Fermer' : 'Désigner un exécuté…'}
          </button>
        </div>
      )}

      {/* Sélecteur rapide pour renseigner ou corriger le joueur exécuté aujourd'hui */}
      {showPlayerCorrectionPicker && (
        <div className="pt-2 border-t border-white/10 space-y-1.5">
          <span className="block text-[10px] text-stone-300 font-semibold">
            Qui a été exécuté durant la journée ?
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                onSetExecutedToday(null);
                setOverrideRoleId(null);
                setShowPlayerCorrectionPicker(false);
              }}
              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                !executedPlayer
                  ? 'bg-amber-500 text-black border-amber-300 font-bold'
                  : 'bg-black/40 border-white/10 text-stone-300'
              }`}
            >
              Aucune exécution
            </button>
            {orderedPlayers.map((p) => {
              const pRole = p.trueRoleId ? rolesMap[p.trueRoleId] : undefined;
              const isExec = executedPlayer?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSetExecutedToday(p.id);
                    setOverrideRoleId(null);
                    setSentSuccess(false);
                    setShowPlayerCorrectionPicker(false);
                  }}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                    isExec
                      ? 'bg-sky-500 text-black border-sky-200 font-bold'
                      : !p.alive
                      ? 'bg-red-950/50 border-red-400/40 text-red-100'
                      : 'bg-black/40 border-white/10 text-stone-300'
                  }`}
                >
                  {p.name}
                  {pRole ? ` (${pRole.name})` : ''}
                  {!p.alive ? ' 💀' : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const NightSheetView: React.FC<NightSheetViewProps> = ({
  state,
  scenario,
  onToggleStepDone,
  onPlaceUniqueReminder,
  onClearRoleReminders,
  onSelectImpNightVictim,
  onSetExecutedToday,
  onShowFullscreenCard,
  onSendNightCard,
  onOpenCustomInfoForPlayer,
  onStartDay,
}) => {
  const defaultSheet =
    state.phase === 'firstNight' || state.dayNumber <= 1 ? 'first' : 'other';
  const [sheetMode, setSheetMode] = useState<'first' | 'other'>(defaultSheet);
  const [impTargetWarning, setImpTargetWarning] = useState<string | null>(null);
  const [mayorBounceState, setMayorBounceState] = useState<{
    mayorId: string;
    pickerOpen: boolean;
    redirectedToId: string | null;
  } | null>(null);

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

  const currentImpVictimId = state.impNightVictimId ?? null;
  const currentImpVictim = currentImpVictimId
    ? state.players.find((p) => p.id === currentImpVictimId) ?? null
    : null;

  // Détermine quels joueurs correspondent à une étape de rôle (vrai rôle OU faux rôle cru par l'Ivrogne !)
  const getActingPlayersForRole = (roleId: string): PlayerSeat[] =>
    state.players.filter(
      (p) => p.trueRoleId === roleId || (p.trueRoleId === 'drunk' && p.perceivedRoleId === roleId)
    );

  const handleClearImpVictim = () => {
    onSelectImpNightVictim(null);
    setMayorBounceState(null);
    setImpTargetWarning('✓ Victime du Diablotin décochée : aucun mort du Démon cette nuit.');
  };

  const handleImpAttack = (imp: PlayerSeat, target: PlayerSeat) => {
    setImpTargetWarning(null);

    // 1) Re-cliquer sur la victime actuelle du Diablotin la décoche et la ressuscite
    if (target.id === currentImpVictimId) {
      handleClearImpVictim();
      return;
    }

    // 2) Diablotin ivre ou empoisonné : l'attaque échoue (et annule tout missclick précédent)
    if (isPlayerPoisoned(imp) || isPlayerDrunk(imp)) {
      onSelectImpNightVictim(null);
      setMayorBounceState(null);
      setImpTargetWarning(
        `⚠️ ${imp.name} (Diablotin) est empoisonné/ivre : son attaque n’a aucun effet, personne ne meurt !`
      );
      return;
    }

    // 3) Cible déjà morte avant l'attaque de ce soir
    if (!target.alive) {
      onSelectImpNightVictim(null);
      setMayorBounceState(null);
      setImpTargetWarning(
        `ℹ️ ${target.name} est déjà mort(e) : un joueur mort ne peut pas mourir deux fois (aucun mort annoncé à l’aube).`
      );
      return;
    }

    // 4) Cible protégée par un Moine sobre et sain
    if (isPlayerProtectedByMonk(target, state.players)) {
      onSelectImpNightVictim(null);
      setMayorBounceState(null);
      setImpTargetWarning(
        `🛡 ${target.name} est protégé(e) par le Moine (sobre) : l’attaque échoue, personne ne meurt cette nuit !`
      );
      return;
    }

    // 5) Soldat sobre et sain
    if (
      target.trueRoleId === 'soldier' &&
      !isPlayerPoisoned(target) &&
      !isPlayerDrunk(target)
    ) {
      onSelectImpNightVictim(null);
      setMayorBounceState(null);
      setImpTargetWarning(
        `🛡 ${target.name} est le Soldat (sobre et sain) : immunisé contre le Démon, personne ne meurt !`
      );
      return;
    }

    // 6) Maire sobre et sain : activer le panneau dédié permettant de choisir une autre victime à sa place
    if (
      target.trueRoleId === 'mayor' &&
      !isPlayerPoisoned(target) &&
      !isPlayerDrunk(target)
    ) {
      onSelectImpNightVictim(target.id);
      setMayorBounceState({
        mayorId: target.id,
        pickerOpen: false,
        redirectedToId: null,
      });
      return;
    }

    // 7) Victime standard (ou auto-sacrifice Star-pass du Diablotin)
    setMayorBounceState(null);
    if (target.id === imp.id) {
      setImpTargetWarning(
        `🔥 Auto-sacrifice du Diablotin (Star-pass) ! ${imp.name} meurt : n’oubliez pas de transformer un Sbire vivant (Femme écarlate en priorité si ≥5 vivants) en nouveau Diablotin via le Grimoire.`
      );
    }
    onSelectImpNightVictim(target.id);
  };

  const handleMayorBounceChoice = (mayor: PlayerSeat, altTarget: PlayerSeat) => {
    const wasAliveBeforeImp = altTarget.alive || altTarget.id === currentImpVictimId;

    if (!wasAliveBeforeImp) {
      onSelectImpNightVictim(null);
      setMayorBounceState({
        mayorId: mayor.id,
        pickerOpen: false,
        redirectedToId: altTarget.id,
      });
      setImpTargetWarning(
        `🏛 Mort de ${mayor.name} (Maire) déviée sur ${altTarget.name} (déjà mort) : le Maire survit et personne ne meurt cette nuit.`
      );
      return;
    }

    if (isPlayerProtectedByMonk(altTarget, state.players)) {
      onSelectImpNightVictim(null);
      setMayorBounceState({
        mayorId: mayor.id,
        pickerOpen: false,
        redirectedToId: altTarget.id,
      });
      setImpTargetWarning(
        `🏛🛡 Mort de ${mayor.name} (Maire) déviée sur ${altTarget.name}, protégé(e) par le Moine : le Maire survit et personne ne meurt cette nuit !`
      );
      return;
    }

    if (
      altTarget.trueRoleId === 'soldier' &&
      !isPlayerPoisoned(altTarget) &&
      !isPlayerDrunk(altTarget)
    ) {
      onSelectImpNightVictim(null);
      setMayorBounceState({
        mayorId: mayor.id,
        pickerOpen: false,
        redirectedToId: altTarget.id,
      });
      setImpTargetWarning(
        `🏛🛡 Mort de ${mayor.name} (Maire) déviée sur ${altTarget.name} (Soldat immunisé) : le Maire survit et personne ne meurt cette nuit !`
      );
      return;
    }

    onSelectImpNightVictim(altTarget.id);
    setMayorBounceState({
      mayorId: mayor.id,
      pickerOpen: false,
      redirectedToId: altTarget.id,
    });
    setImpTargetWarning(null);
  };

  // Recherche fiable de la personne exécutée aujourd'hui (dayTrack OU jeton "Mort aujourd'hui")
  const executedPlayer: PlayerSeat | null =
    (state.dayTrack.executedTodayPlayerId
      ? state.players.find((p) => p.id === state.dayTrack.executedTodayPlayerId)
      : undefined) ??
    state.players.find((p) =>
      p.reminders.some(
        (r) =>
          r.sourceRoleId === 'undertaker' ||
          r.label.toLowerCase().includes('mort aujourd')
      )
    ) ??
    null;

  const activeMayorForBounce = mayorBounceState
    ? state.players.find((p) => p.id === mayorBounceState.mayorId) ?? null
    : null;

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
          {currentImpVictimId && (
            <button
              type="button"
              onClick={handleClearImpVictim}
              className="px-2 py-1 rounded-lg bg-black/40 hover:bg-black/60 border border-red-400/40 text-[11px] text-red-200 font-semibold shrink-0 flex items-center gap-1"
            >
              <X className="w-3 h-3" />
              Décocher
            </button>
          )}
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
            const impKilledSelfTonight =
              stepId === 'imp' && state.impNightVictimId === actor.id;

            // Un joueur mort n'agit pas la nuit, sauf :
            // - la Corneille morte CETTE nuit
            // - le Diablotin qui vient de se cibler lui-même cette nuit (afin de pouvoir décocher ou changer la cible comme un meurtre normal !)
            const skipBecauseDead =
              !actor.alive && !ravenkeeperDiedTonight && !impKilledSelfTonight;

            const reminderText =
              sheetMode === 'first' ? role.firstNightReminder : role.otherNightReminder;

            // Calculs d'aide pour Empathe
            const [leftNeighbor, rightNeighbor] =
              stepId === 'empath' ? insights.getAliveNeighbors(actor.id) : [null, null];
            const empathEvilCount =
              (leftNeighbor?.alignment === 'evil' ? 1 : 0) +
              (rightNeighbor?.alignment === 'evil' ? 1 : 0);

            const isPairInfoStep =
              stepId === 'washerwoman' ||
              stepId === 'librarian' ||
              stepId === 'investigator';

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
                      {impKilledSelfTonight && (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white font-bold">
                          🔥 Auto-ciblé cette nuit (modifiable)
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
                            ? `ATTENTION : ${actor.name} est L’IVROGNE (croit être ${role.name}) ! Sa capacité n’a aucun effet — vous pouvez lui donner une fausse information.`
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

                        {/* Diablotin : 1 victime max, décochable ou modifiable en 1 clic + rebond du Maire */}
                        {stepId === 'imp' && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-stone-300">
                                {currentImpVictim ? (
                                  <>
                                    Victime choisie :{' '}
                                    <strong className="text-red-300">
                                      {currentImpVictim.name}
                                    </strong>{' '}
                                    <span className="text-stone-400">
                                      (cliquez un autre joueur pour changer ou re-cliquez pour
                                      décocher)
                                    </span>
                                  </>
                                ) : (
                                  'Sélectionnez la victime du Diablotin (1 max cette nuit) :'
                                )}
                              </span>
                              {currentImpVictim && (
                                <button
                                  type="button"
                                  onClick={handleClearImpVictim}
                                  className="px-2 py-0.5 rounded-lg bg-red-950/80 hover:bg-red-900 border border-red-400/50 text-red-200 font-bold shrink-0 flex items-center gap-1"
                                >
                                  <X className="w-3 h-3" />
                                  Décocher
                                </button>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {state.players.map((target) => {
                                const isImpVictimTonight = currentImpVictimId === target.id;
                                const wasAlreadyDead = !target.alive && !isImpVictimTonight;
                                return (
                                  <button
                                    key={target.id}
                                    type="button"
                                    onClick={() => handleImpAttack(actor, target)}
                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                                      isImpVictimTonight
                                        ? 'bg-red-600 text-white border-red-300 font-bold shadow'
                                        : wasAlreadyDead
                                        ? 'bg-black/25 border-white/5 text-stone-500 hover:border-white/20'
                                        : 'bg-black/40 border-white/10 text-stone-200 hover:border-red-400/50'
                                    }`}
                                  >
                                    {isImpVictimTonight ? '💀 ' : '🗡 '}
                                    {target.name}
                                    {isImpVictimTonight
                                      ? ' (tué — décocher)'
                                      : wasAlreadyDead
                                      ? ' (déjà mort)'
                                      : ''}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Encadré dédié au Maire quand il est attaqué par le Démon */}
                            {activeMayorForBounce && (
                              <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-400/60 space-y-2 text-[11px]">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="text-amber-100">
                                    <strong>
                                      🏛 {activeMayorForBounce.name} est le Maire !
                                    </strong>
                                    {mayorBounceState?.redirectedToId ? (
                                      <span className="block text-emerald-300 font-semibold mt-0.5">
                                        {currentImpVictim
                                          ? `✓ Mort déviée : ${activeMayorForBounce.name} survit et ${currentImpVictim.name} meurt à sa place.`
                                          : `✓ Mort déviée sur un joueur protégé/mort : ${activeMayorForBounce.name} survit et personne ne meurt !`}
                                      </span>
                                    ) : (
                                      <span className="block text-amber-200/90 mt-0.5">
                                        Actuellement {activeMayorForBounce.name} meurt. Vous pouvez
                                        choisir une autre victime à sa place :
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMayorBounceState((prev) =>
                                        prev
                                          ? { ...prev, pickerOpen: !prev.pickerOpen }
                                          : null
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-extrabold flex items-center gap-1.5"
                                  >
                                    <ArrowRightLeft className="w-3.5 h-3.5" />
                                    {mayorBounceState?.redirectedToId
                                      ? 'Changer l’autre victime'
                                      : 'Choisir une autre victime à sa place'}
                                  </button>

                                  {mayorBounceState?.redirectedToId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onSelectImpNightVictim(activeMayorForBounce.id);
                                        setMayorBounceState({
                                          mayorId: activeMayorForBounce.id,
                                          pickerOpen: false,
                                          redirectedToId: null,
                                        });
                                        setImpTargetWarning(null);
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-stone-200 font-semibold"
                                    >
                                      Laisser mourir {activeMayorForBounce.name}
                                    </button>
                                  )}
                                </div>

                                {mayorBounceState?.pickerOpen && (
                                  <div className="pt-2 border-t border-amber-400/30 space-y-1.5">
                                    <span className="block font-bold text-amber-200">
                                      Qui meurt à la place de {activeMayorForBounce.name} ?
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {state.players
                                        .filter((p) => p.id !== activeMayorForBounce.id)
                                        .map((alt) => {
                                          const isChosenBounce =
                                            mayorBounceState.redirectedToId === alt.id;
                                          const wasAlive =
                                            alt.alive || alt.id === currentImpVictimId;
                                          return (
                                            <button
                                              key={alt.id}
                                              type="button"
                                              onClick={() =>
                                                handleMayorBounceChoice(
                                                  activeMayorForBounce,
                                                  alt
                                                )
                                              }
                                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                                                isChosenBounce
                                                  ? 'bg-red-600 text-white border-red-300 font-bold'
                                                  : wasAlive
                                                  ? 'bg-black/50 border-white/15 text-stone-100 hover:border-amber-400'
                                                  : 'bg-black/25 border-white/5 text-stone-500'
                                              }`}
                                            >
                                              🎯 {alt.name}
                                              {!wasAlive ? ' (déjà mort)' : ''}
                                            </button>
                                          );
                                        })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {impTargetWarning && (
                              <div className="p-2 rounded-lg bg-black/50 border border-amber-400/50 text-[11px] text-amber-200">
                                {impTargetWarning}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Lavandière / Archiviste / Détective : boutons rapides pour rôle + 2 joueurs */}
                        {isPairInfoStep && (
                          <FirstNightPairHelper
                            roleId={stepId as PairInfoRoleId}
                            actor={actor}
                            actorDrunkOrPoisoned={drunk || poisoned}
                            state={state}
                            scenario={scenario}
                            rolesMap={rolesMap}
                            stepDone={done}
                            onMarkStepDone={() => onToggleStepDone(stepKey)}
                            onPlaceUniqueReminder={onPlaceUniqueReminder}
                            onClearRoleReminders={onClearRoleReminders}
                            onShowFullscreenCard={onShowFullscreenCard}
                            onSendNightCard={onSendNightCard}
                          />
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

                        {/* Fossoyeur : aide complète avec le rôle de la personne exécutée durant la journée */}
                        {stepId === 'undertaker' && (
                          <UndertakerNightHelper
                            actor={actor}
                            actorDrunkOrPoisoned={drunk || poisoned}
                            executedPlayer={executedPlayer}
                            state={state}
                            scenario={scenario}
                            rolesMap={rolesMap}
                            stepDone={done}
                            onMarkStepDone={() => onToggleStepDone(stepKey)}
                            onSetExecutedToday={onSetExecutedToday}
                            onShowFullscreenCard={onShowFullscreenCard}
                            onSendNightCard={onSendNightCard}
                          />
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

                        {/* Bouton compositeur universel (principal pour Cuisinier/Empathe/Voyante/Corneille/Femme écarlate, secondaire pour les rôles déjà dotés d'un assistant intégré) */}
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
                            className={
                              isPairInfoStep || stepId === 'undertaker'
                                ? 'text-[11px] text-stone-400 hover:text-amber-200 underline inline-flex items-center gap-1'
                                : 'px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-amber-200 font-semibold inline-flex items-center gap-1'
                            }
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {isPairInfoStep || stepId === 'undertaker'
                              ? 'Composer une carte personnalisée…'
                              : `Composer carte d’info pour ${actor.name}`}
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
