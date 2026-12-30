import React, { useState } from 'react';
import {
  Eye,
  Gavel,
  HeartPulse,
  MessageSquare,
  Plus,
  RefreshCw,
  Skull,
  Tag,
  Vote,
  X,
} from 'lucide-react';
import { HostGameState, PlayerSeat } from '../../types/game';
import { Alignment, ScenarioDefinition } from '../../types/scenario';
import { getRoleIcon, getScenarioRolesMap } from '../../scenarios/registry';
import { classifyReminderKind } from '../../state/gameEngine';

interface PlayerInspectorModalProps {
  player: PlayerSeat;
  state: HostGameState;
  scenario: ScenarioDefinition;
  onClose: () => void;
  onSetAliveState: (
    playerId: string,
    action: 'kill_night' | 'execute_day' | 'kill_ability' | 'revive'
  ) => void;
  onToggleGhostVote: (playerId: string) => void;
  onToggleAlignment: (playerId: string) => void;
  onAddReminder: (params: {
    playerId: string;
    sourceRoleId: string;
    label: string;
    uniquePerGame?: boolean;
  }) => void;
  onRemoveReminder: (playerId: string, reminderId: string) => void;
  onChangePlayerRole: (params: {
    playerId: string;
    newTrueRoleId: string;
    newPerceivedRoleId?: string;
    newAlignment?: Alignment;
    notifyPlayer: boolean;
  }) => void;
  onUpdateNote: (playerId: string, note: string) => void;
  onOpenChatWithPlayer: (playerId: string) => void;
  onOpenInfoCardForPlayer: (playerId: string) => void;
}

const QUICK_GLOBAL_TOKENS = [
  { sourceRoleId: 'poisoner', label: 'Empoisonné', unique: true },
  { sourceRoleId: 'monk', label: 'En sécurité', unique: true },
  { sourceRoleId: 'drunk', label: 'Est l’Ivrogne', unique: false },
  { sourceRoleId: 'fortuneteller', label: 'Leurre', unique: true },
  { sourceRoleId: 'butler', label: 'Maître', unique: true },
  { sourceRoleId: 'undertaker', label: 'Mort aujourd’hui', unique: true },
  { sourceRoleId: 'slayer', label: 'Sans capacité', unique: false },
];

export const PlayerInspectorModal: React.FC<PlayerInspectorModalProps> = ({
  player,
  state,
  scenario,
  onClose,
  onSetAliveState,
  onToggleGhostVote,
  onToggleAlignment,
  onAddReminder,
  onRemoveReminder,
  onChangePlayerRole,
  onUpdateNote,
  onOpenChatWithPlayer,
  onOpenInfoCardForPlayer,
}) => {
  const rolesMap = getScenarioRolesMap(scenario);
  const trueRole = player.trueRoleId ? rolesMap[player.trueRoleId] : undefined;
  const perceivedRole = player.perceivedRoleId ? rolesMap[player.perceivedRoleId] : undefined;

  const [customReminderText, setCustomReminderText] = useState('');
  const [showAllReminders, setShowAllReminders] = useState(false);
  const [showRoleChanger, setShowRoleChanger] = useState(false);
  const [newRoleId, setNewRoleId] = useState(player.trueRoleId ?? scenario.roles[0]?.id ?? 'imp');
  const [newDisguiseId, setNewDisguiseId] = useState(
    player.perceivedRoleId ?? scenario.roles[0]?.id ?? 'washerwoman'
  );
  const [notifyRoleChange, setNotifyRoleChange] = useState(true);
  const [note, setNote] = useState(player.storytellerNote ?? '');

  // Jetons de rappel issus des rôles actuellement en jeu dans la partie
  const inPlayRoleIds = new Set(
    state.players.map((p) => p.trueRoleId).filter(Boolean) as string[]
  );

  const scenarioReminders: Array<{ sourceRoleId: string; roleName: string; label: string; inPlay: boolean }> = [];
  for (const r of [...scenario.roles, ...scenario.travellers]) {
    const allLabels = [...(r.reminders ?? []), ...(r.remindersGlobal ?? [])];
    for (const label of allLabels) {
      scenarioReminders.push({
        sourceRoleId: r.id,
        roleName: r.name,
        label,
        inPlay: inPlayRoleIds.has(r.id),
      });
    }
  }

  const visibleScenarioReminders = showAllReminders
    ? scenarioReminders
    : scenarioReminders.filter((sr) => sr.inPlay);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customReminderText.trim()) return;
    onAddReminder({
      playerId: player.id,
      sourceRoleId: 'custom',
      label: customReminderText.trim(),
    });
    setCustomReminderText('');
  };

  const handleApplyRoleChange = () => {
    const targetRole = rolesMap[newRoleId];
    if (!targetRole) return;
    const defaultAlign: Alignment =
      targetRole.team === 'minion' || targetRole.team === 'demon'
        ? 'evil'
        : targetRole.team === 'traveller'
        ? player.alignment
        : 'good';

    onChangePlayerRole({
      playerId: player.id,
      newTrueRoleId: newRoleId,
      newPerceivedRoleId: newRoleId === 'drunk' ? newDisguiseId : newRoleId,
      newAlignment: defaultAlign,
      notifyPlayer: newRoleId === 'drunk' ? true : notifyRoleChange,
    });
    setShowRoleChanger(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#181126] border border-amber-500/40 shadow-2xl overflow-hidden">
        {/* En-tête joueur + rôle réel */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/35">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full token-parchment shrink-0 flex items-center justify-center ring-2 ring-amber-400/60">
              {trueRole ? (
                <img
                  src={getRoleIcon(trueRole, player.alignment)}
                  alt={trueRole.name}
                  className="w-10 h-10 object-contain"
                />
              ) : (
                <span className="font-bold text-stone-700">?</span>
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-serif-gothic font-bold text-base text-stone-100 truncate">
                #{player.seatIndex + 1} — {player.name}
              </h3>
              <p className="text-xs text-amber-300 truncate">
                {trueRole ? trueRole.name : 'Aucun rôle attribué'}
                {player.trueRoleId === 'drunk' && perceivedRole
                  ? ` (croit être : ${perceivedRole.name})`
                  : ''}
                {' • '}
                <span
                  className={
                    player.alignment === 'evil' ? 'text-red-400 font-bold' : 'text-sky-300 font-bold'
                  }
                >
                  {player.alignment === 'evil' ? 'Maléfique' : 'Bon'}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corps scrollable */}
        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Actions Vie / Mort / Exécution / Vote fantôme / Alignement */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Vie, Mort & Alignement
            </span>
            <div className="grid grid-cols-2 gap-2">
              {player.alive ? (
                <>
                  <button
                    type="button"
                    onClick={() => onSetAliveState(player.id, 'kill_night')}
                    className="py-2.5 px-3 rounded-xl bg-indigo-950 hover:bg-indigo-900 border border-indigo-400/50 text-indigo-100 font-bold flex items-center justify-center gap-1.5"
                  >
                    <Skull className="w-4 h-4 text-indigo-300" />
                    Tuer cette nuit
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetAliveState(player.id, 'execute_day')}
                    className="py-2.5 px-3 rounded-xl bg-red-950 hover:bg-red-900 border border-red-500/60 text-red-100 font-bold flex items-center justify-center gap-1.5"
                  >
                    <Gavel className="w-4 h-4 text-red-300" />
                    Exécuter (Jour)
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onSetAliveState(player.id, 'revive')}
                    className="py-2.5 px-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 border border-emerald-400/50 text-emerald-200 font-bold flex items-center justify-center gap-1.5"
                  >
                    <HeartPulse className="w-4 h-4" />
                    Ressusciter
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleGhostVote(player.id)}
                    className={`py-2.5 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 ${
                      player.ghostVoteAvailable
                        ? 'bg-violet-950 border-violet-400/60 text-violet-200'
                        : 'bg-zinc-900 border-zinc-600 text-zinc-400'
                    }`}
                  >
                    <Vote className="w-4 h-4" />
                    {player.ghostVoteAvailable
                      ? 'Dépenser vote fantôme'
                      : 'Rendre vote fantôme'}
                  </button>
                </>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onToggleAlignment(player.id)}
                className="flex-1 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-stone-200 font-semibold flex items-center justify-center gap-1.5"
              >
                Basculer alignement ({player.alignment === 'good' ? 'Bon → Mal' : 'Mal → Bon'})
              </button>
              <button
                type="button"
                onClick={() => setShowRoleChanger((v) => !v)}
                className="flex-1 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-amber-200 font-semibold flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Changer de rôle
              </button>
            </div>
          </div>

          {/* Changement de rôle en cours de partie (ex: Femme écarlate -> Diablotin, Star-pass) */}
          {showRoleChanger && (
            <div className="p-3 rounded-xl bg-black/45 border border-amber-500/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-200">Attribuer un nouveau rôle</span>
                <button
                  type="button"
                  onClick={() => {
                    setNewRoleId('imp');
                    setNotifyRoleChange(true);
                  }}
                  className="text-[11px] px-2 py-0.5 rounded bg-red-900/70 text-red-100 border border-red-400/40 font-semibold"
                >
                  Raccourci : Devenir Diablotin
                </button>
              </div>
              <select
                value={newRoleId}
                onChange={(e) => setNewRoleId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-stone-100"
              >
                <optgroup label="Rôles du scénario">
                  {scenario.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.team})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Voyageurs">
                  {scenario.travellers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} (Voyageur)
                    </option>
                  ))}
                </optgroup>
              </select>

              {newRoleId === 'drunk' ? (
                <div>
                  <label className="block text-[11px] text-amber-200 mb-1">
                    Faux rôle affiché au joueur (n’importe quel rôle) :
                  </label>
                  <select
                    value={newDisguiseId === 'drunk' ? 'washerwoman' : newDisguiseId}
                    onChange={(e) => setNewDisguiseId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-stone-100"
                  >
                    {(['townsfolk', 'outsider', 'minion', 'demon'] as const).map((teamKey) => {
                      const groupRoles = scenario.roles.filter(
                        (r) => r.team === teamKey && r.id !== 'drunk'
                      );
                      if (groupRoles.length === 0) return null;
                      const groupLabel =
                        teamKey === 'townsfolk'
                          ? 'Villageois'
                          : teamKey === 'outsider'
                          ? 'Marginaux'
                          : teamKey === 'minion'
                          ? 'Sbires'
                          : 'Démon';
                      return (
                        <optgroup key={teamKey} label={groupLabel}>
                          {groupRoles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>
              ) : (
                <label className="flex items-center gap-2 text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyRoleChange}
                    onChange={(e) => setNotifyRoleChange(e.target.checked)}
                    className="rounded accent-amber-500"
                  />
                  <span>Mettre à jour immédiatement le rôle affiché sur le téléphone du joueur</span>
                </label>
              )}

              <button
                type="button"
                onClick={handleApplyRoleChange}
                className="w-full py-2 rounded-xl bg-amber-500 text-black font-extrabold"
              >
                Valider le changement de rôle
              </button>
            </div>
          )}

          {/* Jetons de rappel & Indicateurs (Empoisonné, En sécurité, Leurre, etc.) */}
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-amber-400" />
                Indicateurs & Jetons de rappel (Conteur seul)
              </span>
              <button
                type="button"
                onClick={() => setShowAllReminders((v) => !v)}
                className="text-[11px] text-amber-300 hover:underline"
              >
                {showAllReminders ? 'Rôles en jeu seulement' : 'Voir tous les jetons'}
              </button>
            </div>

            {/* Indicateurs actifs sur ce joueur */}
            {player.reminders.length === 0 ? (
              <p className="text-[11px] text-stone-500 italic">
                Aucun indicateur actif sur {player.name}.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {player.reminders.map((rem) => {
                  const srcRole = rolesMap[rem.sourceRoleId];
                  return (
                    <button
                      key={rem.id}
                      type="button"
                      onClick={() => onRemoveReminder(player.id, rem.id)}
                      className="px-2.5 py-1 rounded-full bg-purple-950/90 hover:bg-red-950 border border-purple-400/60 text-purple-100 font-semibold flex items-center gap-1.5 transition"
                      title={
                        srcRole
                          ? `${srcRole.name} : ${rem.label} — Toucher pour retirer`
                          : 'Toucher pour retirer'
                      }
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
                      <span>
                        {rem.label}
                        {srcRole && rem.kind === 'info' ? ` (${srcRole.name})` : ''}
                      </span>
                      <X className="w-3 h-3 text-stone-300" />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Boutons rapides principaux (Empoisonné, En sécurité, Leurre, etc.) */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_GLOBAL_TOKENS.map((qt) => {
                const kind = classifyReminderKind(qt.sourceRoleId, qt.label);
                return (
                  <button
                    key={`${qt.sourceRoleId}_${qt.label}`}
                    type="button"
                    onClick={() =>
                      onAddReminder({
                        playerId: player.id,
                        sourceRoleId: qt.sourceRoleId,
                        label: qt.label,
                        uniquePerGame: qt.unique,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition ${
                      kind === 'poisoned'
                        ? 'bg-emerald-950/70 hover:bg-emerald-900 border-emerald-500/50 text-emerald-200'
                        : kind === 'protected'
                        ? 'bg-sky-950/70 hover:bg-sky-900 border-sky-400/50 text-sky-200'
                        : 'bg-white/5 hover:bg-white/10 border-white/15 text-stone-200'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    {qt.label}
                  </button>
                );
              })}
            </div>

            {/* Jetons spécifiques aux rôles en jeu */}
            {visibleScenarioReminders.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {visibleScenarioReminders.map((sr, i) => {
                  const r = rolesMap[sr.sourceRoleId];
                  return (
                    <button
                      key={`${sr.sourceRoleId}_${sr.label}_${i}`}
                      type="button"
                      onClick={() =>
                        onAddReminder({
                          playerId: player.id,
                          sourceRoleId: sr.sourceRoleId,
                          label: sr.label,
                        })
                      }
                      className="px-2 py-1 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 text-[11px] text-stone-300 flex items-center gap-1"
                    >
                      {r && (
                        <img
                          src={getRoleIcon(r)}
                          alt=""
                          className="w-3.5 h-3.5 object-contain"
                        />
                      )}
                      <span>
                        {sr.roleName} : <strong className="text-stone-100">{sr.label}</strong>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Ajout d'un indicateur libre personnalisé */}
            <form onSubmit={handleAddCustom} className="flex gap-1.5">
              <input
                type="text"
                value={customReminderText}
                onChange={(e) => setCustomReminderText(e.target.value)}
                placeholder="Indicateur personnalisé (ex: Suspect, Bluff Cuisinier…)"
                className="flex-1 px-3 py-1.5 rounded-xl bg-black/45 border border-white/10 text-stone-100 placeholder:text-stone-500"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 font-bold text-amber-200"
              >
                + Ajouter
              </button>
            </form>
          </div>

          {/* Note privée du Conteur sur ce joueur */}
          <div className="space-y-1 pt-2 border-t border-white/10">
            <label className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Note privée du Conteur
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                onUpdateNote(player.id, e.target.value);
              }}
              placeholder="Mémo libre (ex: Prétend être le Soldat…)"
              className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-stone-100 placeholder:text-stone-500"
            />
          </div>

          {/* Rappel capacité du rôle */}
          {trueRole && (
            <div className="p-3 rounded-xl bg-black/35 border border-white/5 text-[11px] text-stone-300 space-y-1">
              <div className="font-bold text-amber-200">{trueRole.name}</div>
              <p>{trueRole.ability}</p>
            </div>
          )}
        </div>

        {/* Barre basse d'actions rapides : Carte Info & Messagerie avec ce joueur */}
        <div className="p-3 border-t border-white/10 bg-black/45 flex gap-2 pb-safe">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenInfoCardForPlayer(player.id);
            }}
            className="flex-1 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Eye className="w-4 h-4" />
            Carte Info
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenChatWithPlayer(player.id);
            }}
            className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5"
          >
            <MessageSquare className="w-4 h-4" />
            Message privé
          </button>
        </div>
      </div>
    </div>
  );
};
