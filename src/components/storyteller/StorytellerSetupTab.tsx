import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Beer,
  Check,
  Compass,
  Dices,
  Flame,
  Moon,
  QrCode,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { HostGameState } from '../../types/game';
import {
  Alignment,
  RecommendedPreset,
  ScenarioDefinition,
  TEAM_LABELS_FR,
  TeamType,
} from '../../types/scenario';
import { getAdjustedBreakdown } from '../../scenarios/breakdown';
import {
  getRoleIcon,
  getScenarioRolesMap,
  listScenarios,
} from '../../scenarios/registry';

interface StorytellerSetupTabProps {
  state: HostGameState;
  scenario: ScenarioDefinition;
  onChangeScenario: (scenarioId: string) => void;
  onOpenQr: () => void;
  onMoveSeat: (playerId: string, dir: 'up' | 'down') => void;
  onRemovePlayer: (playerId: string) => void;
  onAddLocalPlayer: (name: string) => void;
  onAddTraveller: (params: {
    name: string;
    existingPlayerId?: string;
    roleId: string;
    alignment: Alignment;
  }) => void;
  onToggleRole: (roleId: string) => void;
  onAutoSelectRoles: () => void;
  onApplyPreset: (preset: RecommendedPreset) => void;
  onSetDrunkDisguise: (roleId: string | null) => void;
  onToggleDemonBluff: (roleId: string) => void;
  onAutoPickBluffs: () => void;
  onDistributeRoles: () => void;
  onStartFirstNight: () => void;
  onResetGame: () => void;
}

const SELECTABLE_TEAMS: Array<{
  team: TeamType;
  titleColor: string;
  cardActive: string;
}> = [
  {
    team: 'townsfolk',
    titleColor: 'text-sky-300',
    cardActive: 'bg-sky-950/75 border-sky-400 text-sky-100 ring-1 ring-sky-400/50',
  },
  {
    team: 'outsider',
    titleColor: 'text-cyan-300',
    cardActive: 'bg-cyan-950/75 border-cyan-400 text-cyan-100 ring-1 ring-cyan-400/50',
  },
  {
    team: 'minion',
    titleColor: 'text-rose-300',
    cardActive: 'bg-rose-950/75 border-rose-400 text-rose-100 ring-1 ring-rose-400/50',
  },
  {
    team: 'demon',
    titleColor: 'text-red-400',
    cardActive: 'bg-red-950/80 border-red-500 text-red-100 ring-1 ring-red-500/60',
  },
];

export const StorytellerSetupTab: React.FC<StorytellerSetupTabProps> = ({
  state,
  scenario,
  onChangeScenario,
  onOpenQr,
  onMoveSeat,
  onRemovePlayer,
  onAddLocalPlayer,
  onAddTraveller,
  onToggleRole,
  onAutoSelectRoles,
  onApplyPreset,
  onSetDrunkDisguise,
  onToggleDemonBluff,
  onAutoPickBluffs,
  onDistributeRoles,
  onStartFirstNight,
  onResetGame,
}) => {
  const [localName, setLocalName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDoneBanner, setResetDoneBanner] = useState(false);
  const [showTravellerForm, setShowTravellerForm] = useState(false);
  const [travellerName, setTravellerName] = useState('');
  const [travellerExistingId, setTravellerExistingId] = useState('');
  const [travellerRoleId, setTravellerRoleId] = useState(
    scenario.travellers[0]?.id ?? 'scapegoat'
  );
  const [travellerAlignment, setTravellerAlignment] = useState<Alignment>('good');

  const scenarios = listScenarios();
  const rolesMap = getScenarioRolesMap(scenario);

  const orderedPlayers = [...state.players].sort((a, b) => a.seatIndex - b.seatIndex);
  const nonTravellerPlayers = orderedPlayers.filter((p) => !p.isTraveller);
  const nonTravellerCount = nonTravellerPlayers.length;

  const { adjusted, outsiderDelta } = getAdjustedBreakdown(
    Math.max(5, nonTravellerCount),
    state.selectedRoleIds,
    rolesMap
  );

  const countSelectedByTeam = (team: TeamType) =>
    state.selectedRoleIds.filter((id) => rolesMap[id]?.team === team).length;

  const selectedCount = state.selectedRoleIds.length;
  const drunkSelected = state.selectedRoleIds.includes('drunk');
  const allDrunkDisguiseRoles = scenario.roles.filter((r) => r.id !== 'drunk');
  const hasGameProgressToReset =
    state.rolesDistributed ||
    state.phase !== 'lobby' ||
    state.dayNumber > 0 ||
    state.players.some(
      (p) =>
        Boolean(p.trueRoleId) ||
        !p.alive ||
        p.reminders.length > 0 ||
        Boolean(p.storytellerNote)
    );
  const unusedGoodForBluffs = scenario.roles.filter(
    (r) =>
      (r.team === 'townsfolk' || r.team === 'outsider') &&
      !state.selectedRoleIds.includes(r.id) &&
      r.id !== state.drunkDisguiseRoleId
  );

  const readyToDistribute =
    nonTravellerCount >= 2 &&
    selectedCount === nonTravellerCount &&
    (!drunkSelected || Boolean(state.drunkDisguiseRoleId));

  const handleAddLocal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!localName.trim()) return;
    onAddLocalPlayer(localName.trim());
    setLocalName('');
  };

  const handleCreateTraveller = (e: React.FormEvent) => {
    e.preventDefault();
    if (!travellerExistingId && !travellerName.trim()) return;
    onAddTraveller({
      name: travellerName.trim(),
      existingPlayerId: travellerExistingId || undefined,
      roleId: travellerRoleId,
      alignment: travellerAlignment,
    });
    setTravellerName('');
    setTravellerExistingId('');
    setShowTravellerForm(false);
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Carte Salon & QR Code */}
      <div className="rounded-2xl bg-[#181126] border border-amber-500/40 p-4 space-y-3 shadow-lg">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-stone-400">
              Code Salon (Même WiFi / Mobile)
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="font-mono text-2xl font-black tracking-[0.2em] text-amber-300">
                {state.roomCode}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-500/40">
                {orderedPlayers.length} joueur{orderedPlayers.length > 1 ? 's' : ''}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenQr}
            className="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center gap-1.5 shadow"
          >
            <QrCode className="w-4 h-4" />
            QR & Lien
          </button>
        </div>

        {/* Ordre des sièges autour de la pièce */}
        <div className="space-y-1.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-stone-300">
              Cercle des joueurs (dans le sens horaire)
            </span>
            <button
              type="button"
              onClick={() => setShowTravellerForm((v) => !v)}
              className="text-amber-300 hover:text-amber-200 font-semibold flex items-center gap-1 text-[11px]"
            >
              <Compass className="w-3.5 h-3.5" />
              + Voyageur
            </button>
          </div>

          {orderedPlayers.length === 0 ? (
            <div className="py-5 text-center rounded-xl bg-black/30 border border-dashed border-white/15 text-xs text-stone-400 px-3">
              En attente de joueurs… Demandez-leur de scanner le QR code ou d’entrer le code{' '}
              <strong className="text-amber-300">{state.roomCode}</strong>.
            </div>
          ) : (
            <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5">
              {orderedPlayers.map((p, idx) => {
                const trueRole = p.trueRoleId ? rolesMap[p.trueRoleId] : undefined;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/35 border border-white/5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-200 font-bold text-[10px] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          p.connected || p.isLocalOnly ? 'bg-emerald-400' : 'bg-zinc-500'
                        }`}
                      />
                      <span className="font-semibold text-stone-100 truncate">
                        {p.name}
                      </span>
                      {p.isLocalOnly && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-300">
                          Sans tél.
                        </span>
                      )}
                      {p.isTraveller && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
                          Voyageur ({trueRole?.name})
                        </span>
                      )}
                      {state.rolesDistributed && !p.isTraveller && trueRole && (
                        <span className="text-[10px] text-amber-300/90 truncate">
                          • {trueRole.name}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMoveSeat(p.id, 'up')}
                        disabled={idx === 0}
                        className="p-1 rounded hover:bg-white/10 disabled:opacity-25 text-stone-300"
                        title="Monter dans l'ordre du cercle"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveSeat(p.id, 'down')}
                        disabled={idx === orderedPlayers.length - 1}
                        className="p-1 rounded hover:bg-white/10 disabled:opacity-25 text-stone-300"
                        title="Descendre dans l'ordre du cercle"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemovePlayer(p.id)}
                        className="p-1 rounded hover:bg-red-500/20 text-red-400"
                        title="Retirer le joueur"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Ajout manuel d'un joueur sans téléphone (batterie vide ou test rapide) */}
          <form onSubmit={handleAddLocal} className="flex gap-2 pt-1.5">
            <input
              type="text"
              value={localName}
              onChange={(e) => setLocalName(e.target.value)}
              placeholder="Ajouter un joueur sans téléphone…"
              className="flex-1 px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500/60"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-stone-200 flex items-center gap-1 shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Ajouter
            </button>
          </form>

          {/* Formulaire Voyageur (joueur en retard ou >15 joueurs) */}
          {showTravellerForm && (
            <form
              onSubmit={handleCreateTraveller}
              className="mt-2 p-3 rounded-xl bg-amber-950/30 border border-amber-500/40 space-y-2.5 text-xs"
            >
              <p className="font-bold text-amber-200">
                Intégrer un Voyageur (annoncé publiquement, alignement secret)
              </p>
              {nonTravellerPlayers.length > 0 && (
                <select
                  value={travellerExistingId}
                  onChange={(e) => setTravellerExistingId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/15 text-stone-100"
                >
                  <option value="">— Nouveau joueur sans téléphone —</option>
                  {nonTravellerPlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      Convertir le joueur connecté : {p.name}
                    </option>
                  ))}
                </select>
              )}
              {!travellerExistingId && (
                <input
                  type="text"
                  value={travellerName}
                  onChange={(e) => setTravellerName(e.target.value)}
                  placeholder="Prénom du Voyageur…"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/15 text-stone-100"
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={travellerRoleId}
                  onChange={(e) => setTravellerRoleId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/15 text-stone-100"
                >
                  {scenario.travellers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <select
                  value={travellerAlignment}
                  onChange={(e) => setTravellerAlignment(e.target.value as Alignment)}
                  className="px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/15 text-stone-100"
                >
                  <option value="good">Alignement : Bon (recommandé)</option>
                  <option value="evil">Alignement : Maléfique</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-amber-500 text-black font-bold"
              >
                Ajouter ce Voyageur au cercle
              </button>
            </form>
          )}

          {/* Bouton Reset de la partie (retire les rôles de tout le monde et l'état de la manche) */}
          <div className="pt-2.5 mt-2 border-t border-white/10">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => {
                  setResetDoneBanner(false);
                  setConfirmReset(true);
                }}
                disabled={!hasGameProgressToReset}
                className="w-full py-2.5 px-3 rounded-xl bg-red-950/50 hover:bg-red-900/60 disabled:bg-black/25 disabled:border-white/5 disabled:text-stone-500 border border-red-500/40 text-red-200 font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset la partie (retirer tous les rôles & l’état)
              </button>
            ) : (
              <div className="p-2.5 rounded-xl bg-red-950/75 border border-red-400/60 space-y-2 text-xs">
                <p className="text-red-100 font-semibold text-center">
                  Retirer les rôles de tous les joueurs et remettre l’état de la partie à zéro ?
                  <span className="block text-[11px] text-red-200/80 font-normal">
                    (Les joueurs connectés restent assis dans le salon.)
                  </span>
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-stone-200 font-bold"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetGame();
                      setConfirmReset(false);
                      setResetDoneBanner(true);
                    }}
                    className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Confirmer le Reset
                  </button>
                </div>
              </div>
            )}
            {resetDoneBanner && !hasGameProgressToReset && (
              <p className="mt-1.5 text-center text-[11px] text-emerald-300 font-semibold">
                ✓ Partie réinitialisée : tous les rôles et l’état ont été retirés.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Choix du Scénario (architecture extensible multi-scénarios) */}
      <div className="rounded-2xl bg-[#181126] border border-white/10 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-stone-400">
              Scénario (Édition)
            </span>
            <h3 className="font-serif-gothic font-bold text-base text-amber-200">
              {scenario.name} — <span className="text-xs text-stone-400">{scenario.frenchSubtitle}</span>
            </h3>
          </div>
          {scenarios.length > 1 && (
            <select
              value={scenario.id}
              onChange={(e) => onChangeScenario(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-stone-100"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Compteurs cibles selon le nombre de joueurs + Baron */}
        <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-stone-300 font-semibold">
              Jetons dans le sac :{' '}
              <strong
                className={
                  selectedCount === nonTravellerCount
                    ? 'text-emerald-400'
                    : 'text-amber-300'
                }
              >
                {selectedCount} / {nonTravellerCount}
              </strong>
            </span>
            {outsiderDelta !== 0 && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-950 text-rose-200 border border-rose-500/40 font-semibold">
                Baron actif : {outsiderDelta > 0 ? `+${outsiderDelta}` : outsiderDelta} Marginaux
              </span>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
            <div className="p-1.5 rounded-lg bg-sky-950/50 border border-sky-500/30">
              <div className="text-sky-300 font-bold">
                {countSelectedByTeam('townsfolk')} / {nonTravellerCount >= 5 ? adjusted.townsfolk : '—'}
              </div>
              <div className="text-[10px] text-stone-400">Villageois</div>
            </div>
            <div className="p-1.5 rounded-lg bg-cyan-950/50 border border-cyan-500/30">
              <div className="text-cyan-300 font-bold">
                {countSelectedByTeam('outsider')} / {nonTravellerCount >= 5 ? adjusted.outsider : '—'}
              </div>
              <div className="text-[10px] text-stone-400">Marginaux</div>
            </div>
            <div className="p-1.5 rounded-lg bg-rose-950/50 border border-rose-500/30">
              <div className="text-rose-300 font-bold">
                {countSelectedByTeam('minion')} / {nonTravellerCount >= 5 ? adjusted.minion : '—'}
              </div>
              <div className="text-[10px] text-stone-400">Sbires</div>
            </div>
            <div className="p-1.5 rounded-lg bg-red-950/60 border border-red-500/40">
              <div className="text-red-400 font-bold">
                {countSelectedByTeam('demon')} / {nonTravellerCount >= 2 ? adjusted.demon : '—'}
              </div>
              <div className="text-[10px] text-stone-400">Démon</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onAutoSelectRoles}
              disabled={nonTravellerCount < 2}
              className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-amber-200 flex items-center justify-center gap-1.5"
            >
              <Dices className="w-4 h-4" />
              Sélection aléatoire équilibrée ({nonTravellerCount} j.)
            </button>
          </div>

          {/* Compositions recommandées du livre (si 8 joueurs ou aperçu) */}
          {scenario.presets && scenario.presets.length > 0 && (
            <details className="text-xs pt-1">
              <summary className="cursor-pointer text-stone-400 hover:text-amber-200 font-medium">
                Compositions recommandées du livre de règles (8 joueurs)
              </summary>
              <div className="mt-2 space-y-1.5">
                {scenario.presets.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="w-full text-left p-2 rounded-xl bg-black/40 hover:bg-white/10 border border-white/10 transition"
                  >
                    <div className="font-bold text-amber-200">{preset.name}</div>
                    <div className="text-[11px] text-stone-400">{preset.description}</div>
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>

        {/* Grille de sélection des rôles */}
        <div className="space-y-4">
          {SELECTABLE_TEAMS.map(({ team, titleColor, cardActive }) => {
            const teamRoles = scenario.roles.filter((r) => r.team === team);
            return (
              <div key={team} className="space-y-2">
                <h4 className={`font-serif-gothic font-bold text-xs uppercase tracking-wider ${titleColor}`}>
                  {TEAM_LABELS_FR[team].plural}
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {teamRoles.map((role) => {
                    const isSelected = state.selectedRoleIds.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => onToggleRole(role.id)}
                        className={`relative p-2 rounded-xl border text-left flex items-center gap-2.5 transition ${
                          isSelected
                            ? cardActive
                            : 'bg-black/30 border-white/10 text-stone-300 hover:border-white/25'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full token-parchment shrink-0 flex items-center justify-center">
                          <img
                            src={getRoleIcon(role)}
                            alt={role.name}
                            className="w-8 h-8 object-contain"
                            loading="lazy"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-xs truncate flex items-center gap-1">
                            {role.name}
                            {role.setup && (
                              <span
                                title="Modifie la mise en place"
                                className="text-[10px] text-amber-400"
                              >
                                ✿
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] opacity-80 line-clamp-2 leading-tight mt-0.5">
                            {role.ability}
                          </p>
                        </div>
                        {isSelected && (
                          <span className="w-4 h-4 rounded-full bg-amber-400 text-black flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Configuration spéciale de l'Ivrogne (n'importe quel rôle autorisé comme faux rôle) */}
        {drunkSelected && (
          <div className="p-3.5 rounded-xl bg-amber-950/35 border border-amber-500/50 space-y-2.5">
            <div className="flex items-center gap-2 text-amber-200 font-bold text-xs">
              <Beer className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Faux rôle pour l’Ivrogne (n’importe quel rôle)</span>
            </div>
            <p className="text-[11px] text-stone-300">
              Choisissez n’importe quel rôle : l’Ivrogne recevra ce jeton sur son téléphone sans
              savoir qu’il est l’Ivrogne (les rôles hors-jeu sont affichés normalement, ceux déjà
              dans le sac portent la mention <em>en jeu</em>) :
            </p>
            <div className="space-y-2">
              {SELECTABLE_TEAMS.map(({ team, titleColor }) => {
                const rolesForTeam = allDrunkDisguiseRoles.filter((r) => r.team === team);
                if (rolesForTeam.length === 0) return null;
                return (
                  <div key={team} className="space-y-1">
                    <div className={`text-[10px] font-bold uppercase tracking-wider ${titleColor}`}>
                      {TEAM_LABELS_FR[team].plural}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rolesForTeam.map((roleOpt) => {
                        const chosen = state.drunkDisguiseRoleId === roleOpt.id;
                        const inBag = state.selectedRoleIds.includes(roleOpt.id);
                        return (
                          <button
                            key={roleOpt.id}
                            type="button"
                            onClick={() => onSetDrunkDisguise(roleOpt.id)}
                            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                              chosen
                                ? 'bg-amber-500 text-black border-amber-300 font-bold shadow'
                                : inBag
                                ? 'bg-black/25 border-white/10 text-stone-400 hover:border-amber-400/40'
                                : 'bg-black/45 border-white/15 text-stone-100 hover:border-amber-400/50'
                            }`}
                          >
                            <img
                              src={getRoleIcon(roleOpt)}
                              alt=""
                              className="w-4 h-4 object-contain"
                            />
                            <span>{roleOpt.name}</span>
                            {inBag && (
                              <span
                                className={`text-[9px] px-1 rounded ${
                                  chosen
                                    ? 'bg-black/20 text-black'
                                    : 'bg-white/10 text-amber-300/90'
                                }`}
                              >
                                en jeu
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Sélection des 3 Bluffs du Démon */}
        <div className="p-3.5 rounded-xl bg-red-950/25 border border-red-500/35 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-red-200 font-bold text-xs">
              <Flame className="w-4 h-4 text-red-400" />
              <span>3 Bluffs hors-jeu pour le Démon ({state.demonBluffRoleIds.length}/3)</span>
            </div>
            <button
              type="button"
              onClick={onAutoPickBluffs}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-amber-200 font-semibold flex items-center gap-1"
            >
              <Sparkles className="w-3 h-3" />
              Auto (2 Vill. + 1 Marg.)
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unusedGoodForBluffs.map((r) => {
              const active = state.demonBluffRoleIds.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onToggleDemonBluff(r.id)}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition ${
                    active
                      ? 'bg-red-600 text-white border-red-300 font-bold'
                      : 'bg-black/35 border-white/10 text-stone-300'
                  }`}
                >
                  <img src={getRoleIcon(r)} alt="" className="w-4 h-4 object-contain" />
                  {r.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Boutons Distribuer & Lancer la Première Nuit */}
        <div className="pt-2 space-y-2.5">
          <button
            type="button"
            onClick={onDistributeRoles}
            disabled={!readyToDistribute}
            className="w-full py-3.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition"
          >
            <Shuffle className="w-4 h-4" />
            {state.rolesDistributed
              ? 'Remélanger & redistribuer les rôles'
              : `Mélanger le sac & envoyer les ${selectedCount} rôles`}
          </button>

          {!readyToDistribute && (
            <p className="text-center text-[11px] text-amber-300/90">
              {nonTravellerCount < 2
                ? 'Ajoutez au moins 2 joueurs (5+ recommandés pour Trouble Brewing) pour distribuer.'
                : selectedCount !== nonTravellerCount
                ? `Sélectionnez exactement ${nonTravellerCount} rôles (actuellement ${selectedCount}).`
                : 'Choisissez le faux rôle que croira être l’Ivrogne.'}
            </p>
          )}

          {state.rolesDistributed && (
            <button
              type="button"
              onClick={onStartFirstNight}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-700 hover:from-indigo-500 hover:to-purple-600 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-xl border border-indigo-400/40"
            >
              <Moon className="w-4 h-4" />
              Ouvrir le Grimoire & Lancer la Première Nuit
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
