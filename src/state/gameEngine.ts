import {
  ChatMessage,
  DayExecutionTrack,
  DayTimerState,
  HostGameState,
  NightInfoCardPayload,
  PlayerSeat,
  PlayerSyncedView,
  PublicDayTimerView,
  PublicLogEntry,
  ReminderTokenInstance,
} from '../types/game';
import { Alignment, TEAM_LABELS_FR } from '../types/scenario';
import { getAdjustedBreakdown } from '../scenarios/breakdown';
import {
  DEFAULT_SCENARIO_ID,
  getScenarioById,
  getScenarioRolesMap,
} from '../scenarios/registry';
import { APP_VERSION } from '../version';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 5): string {
  let code = '';
  const randomValues = new Uint32Array(length);
  crypto.getRandomValues(randomValues);
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[randomValues[i] % ROOM_ALPHABET.length];
  }
  return code;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export const DEFAULT_DAY_TIMER_SECONDS = 300; // 5 minutes par défaut

export function createDefaultDayTimer(
  durationSeconds = DEFAULT_DAY_TIMER_SECONDS,
  visibleToPlayers = true
): DayTimerState {
  return {
    durationSeconds,
    status: 'stopped',
    remainingMs: durationSeconds * 1000,
    endsAtHostMs: null,
    visibleToPlayers,
  };
}

export function formatTimerMmSs(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function createEmptyDayTrack(): DayExecutionTrack {
  return {
    nominatorsUsed: [],
    nomineesUsed: [],
    aboutToDiePlayerId: null,
    highestVoteCount: 0,
    isTied: false,
    executedTodayPlayerId: null,
    activeNomination: null,
  };
}

export function createInitialHostState(
  roomCode = generateRoomCode(),
  scenarioId = DEFAULT_SCENARIO_ID
): HostGameState {
  return {
    roomCode,
    scenarioId,
    phase: 'lobby',
    dayNumber: 0,
    players: [],
    selectedRoleIds: [],
    drunkDisguiseRoleId: null,
    demonBluffRoleIds: [],
    rolesDistributed: false,
    completedNightSteps: [],
    pendingNightDeathIds: [],
    impNightVictimId: null,
    dayTrack: createEmptyDayTrack(),
    dayTimer: createDefaultDayTimer(),
    publicLog: [
      {
        id: uid('log'),
        timestamp: Date.now(),
        dayNumber: 0,
        phase: 'lobby',
        text: 'Salon créé. En attente des joueurs…',
        type: 'phase',
      },
    ],
    messages: [],
    playerNightCards: {},
    winner: null,
  };
}

/**
 * Construit la vue strictement filtrée envoyée à un joueur spécifique.
 * Garantit qu'aucun secret du Grimoire (ni l'état d'Ivrogne, ni l'empoisonnement,
 * ni les rôles des autres joueurs) ne transite vers le téléphone du joueur.
 */
export function buildPlayerSyncedView(
  host: HostGameState,
  targetPlayerId: string
): PlayerSyncedView | null {
  const me = host.players.find((p) => p.id === targetPlayerId);
  if (!me) return null;

  const scenario = getScenarioById(host.scenarioId);
  const rolesMap = getScenarioRolesMap(scenario);

  // Rôle perçu par le joueur (ex: l'Ivrogne reçoit le Villageois qu'il croit être !)
  const perceivedRoleId = host.rolesDistributed ? me.perceivedRoleId : null;
  const perceivedRole = perceivedRoleId ? rolesMap[perceivedRoleId] : undefined;

  // Alignement communiqué au joueur :
  // - Pour un Voyageur : son alignement réel (choisi par le Conteur)
  // - Pour l'Ivrogne : il croit être Bon (comme son faux Villageois), ce qui est aussi son vrai alignement
  // - Pour un joueur normal : son alignement actuel (sauf s'il est déguisé, auquel cas l'alignement par défaut du rôle perçu)
  let perceivedAlignment: Alignment | null = null;
  if (host.rolesDistributed && perceivedRole) {
    if (me.isTraveller) {
      perceivedAlignment = me.alignment;
    } else if (me.trueRoleId !== me.perceivedRoleId) {
      perceivedAlignment = TEAM_LABELS_FR[perceivedRole.team].defaultAlignment;
    } else {
      perceivedAlignment = me.alignment;
    }
  }

  const seats = [...host.players]
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .map((p) => ({
      id: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      connected: p.connected || Boolean(p.isLocalOnly),
      alive: p.alive,
      ghostVoteAvailable: p.ghostVoteAvailable,
      isTraveller: p.isTraveller,
      publicTravellerRoleId: p.isTraveller ? p.trueRoleId : null,
    }));

  const myMessages = host.messages.filter(
    (m) => m.threadPlayerId === targetPlayerId || m.threadPlayerId === 'all'
  );

  const isDemonPerspective =
    host.rolesDistributed && perceivedRole?.team === 'demon';

  let publicDayTimer: PublicDayTimerView | undefined;
  const hostTimer = host.dayTimer;
  if (hostTimer && hostTimer.visibleToPlayers && hostTimer.status !== 'stopped') {
    const computedRemainingMs =
      hostTimer.status === 'running' && hostTimer.endsAtHostMs !== null
        ? Math.max(0, hostTimer.endsAtHostMs - Date.now())
        : Math.max(0, hostTimer.remainingMs);
    publicDayTimer = {
      durationSeconds: hostTimer.durationSeconds,
      status: hostTimer.status,
      remainingMs: computedRemainingMs,
    };
  }

  const view: PlayerSyncedView = {
    hostVersion: APP_VERSION,
    roomCode: host.roomCode,
    scenarioId: host.scenarioId,
    phase: host.phase,
    dayNumber: host.dayNumber,
    me: {
      id: me.id,
      name: me.name,
      seatIndex: me.seatIndex,
      alive: me.alive,
      ghostVoteAvailable: me.ghostVoteAvailable,
      isTraveller: me.isTraveller,
      roleId: perceivedRoleId,
      alignment: perceivedAlignment,
      demonBluffRoleIds:
        isDemonPerspective && host.demonBluffRoleIds.length > 0
          ? host.demonBluffRoleIds
          : undefined,
    },
    seats,
    rolesDistributed: host.rolesDistributed,
    dayTimer: publicDayTimer,
    dayTrack: host.dayTrack,
    publicLog: host.publicLog.slice(-40),
    messages: myMessages,
    nightCards: host.playerNightCards[targetPlayerId] ?? [],
    winner: host.winner,
  };

  if (host.phase === 'ended') {
    view.endGameGrimoireReveal = [...host.players]
      .sort((a, b) => a.seatIndex - b.seatIndex)
      .map((p) => ({
        id: p.id,
        name: p.name,
        trueRoleId: p.trueRoleId,
        perceivedRoleId: p.perceivedRoleId,
        alignment: p.alignment,
        alive: p.alive,
      }));
  }

  return view;
}

export function classifyReminderKind(
  sourceRoleId: string,
  label: string
): ReminderTokenInstance['kind'] {
  const lower = label.toLowerCase();
  if (sourceRoleId === 'poisoner' || lower.includes('empoison')) return 'poisoned';
  if (sourceRoleId === 'drunk' || lower.includes('ivrogne') || lower.includes('ivre')) return 'drunk';
  if (sourceRoleId === 'monk' || lower.includes('sécurité') || lower.includes('protégé')) return 'protected';
  if (lower === 'mort' || lower.includes('mort aujourd')) return 'dead';
  if (lower.includes('sans capacité')) return 'no_ability';
  return 'info';
}

export function isPlayerPoisoned(player: PlayerSeat): boolean {
  return player.reminders.some((r) => r.kind === 'poisoned');
}

export function isPlayerDrunk(player: PlayerSeat): boolean {
  return player.trueRoleId === 'drunk' || player.reminders.some((r) => r.kind === 'drunk');
}

export function isPlayerProtectedByMonk(player: PlayerSeat, allPlayers: PlayerSeat[]): boolean {
  const hasSafeToken = player.reminders.some(
    (r) => r.sourceRoleId === 'monk' || r.kind === 'protected'
  );
  if (!hasSafeToken) return false;
  // Vérifie que le Moine est vivant et ni ivre ni empoisonné (règle p. 20)
  const monk = allPlayers.find((p) => p.trueRoleId === 'monk');
  if (!monk) return true;
  return monk.alive && !isPlayerPoisoned(monk) && !isPlayerDrunk(monk);
}

/**
 * Choisit aléatoirement une composition équilibrée officielle pour le nombre actuel de joueurs
 * (hors Voyageurs), en gérant automatiquement le Baron (+2 Marginaux) et le déguisement de l'Ivrogne.
 */
export function generateBalancedRoleSelection(
  scenarioId: string,
  nonTravellerCount: number
): {
  selectedRoleIds: string[];
  drunkDisguiseRoleId: string | null;
  demonBluffRoleIds: string[];
} {
  const scenario = getScenarioById(scenarioId);
  const rolesMap = getScenarioRolesMap(scenario);

  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const townsfolkPool = shuffle(scenario.roles.filter((r) => r.team === 'townsfolk'));
  const outsiderPool = shuffle(scenario.roles.filter((r) => r.team === 'outsider'));
  const minionPool = shuffle(scenario.roles.filter((r) => r.team === 'minion'));
  const demonPool = shuffle(scenario.roles.filter((r) => r.team === 'demon'));

  // 1. Choisir Démon et Sbires selon le compte de base
  const { base } = getAdjustedBreakdown(nonTravellerCount, [], rolesMap);
  const chosenDemons = demonPool.slice(0, base.demon).map((r) => r.id);

  // Si on est à 5 ou 6 joueurs, le Baron demanderait +2 Marginaux (acceptable : 0+2=2 ou 1+2=3 <= 4)
  const chosenMinions = minionPool.slice(0, base.minion).map((r) => r.id);

  // 2. Recalculer avec les modificateurs de mise en place (ex: Baron)
  const { adjusted } = getAdjustedBreakdown(
    nonTravellerCount,
    [...chosenDemons, ...chosenMinions],
    rolesMap
  );

  const outsiderCount = Math.min(outsiderPool.length, adjusted.outsider);
  const townsfolkCount = Math.min(
    townsfolkPool.length,
    Math.max(0, nonTravellerCount - chosenDemons.length - chosenMinions.length - outsiderCount)
  );

  const chosenOutsiders = outsiderPool.slice(0, outsiderCount).map((r) => r.id);
  const chosenTownsfolk = townsfolkPool.slice(0, townsfolkCount).map((r) => r.id);

  const selectedRoleIds = [
    ...chosenTownsfolk,
    ...chosenOutsiders,
    ...chosenMinions,
    ...chosenDemons,
  ];

  // 3. Si l'Ivrogne est en jeu, lui attribuer un Villageois hors-jeu comme déguisement
  const unusedTownsfolk = townsfolkPool
    .map((r) => r.id)
    .filter((id) => !chosenTownsfolk.includes(id));

  let drunkDisguiseRoleId: string | null = null;
  if (selectedRoleIds.includes('drunk')) {
    drunkDisguiseRoleId = unusedTownsfolk[0] ?? null;
  }

  // 4. Choisir 3 bluffs bons hors-jeu (idéalement 2 Villageois + 1 Marginal non utilisés, règle p. 12)
  const remainingTownsfolkForBluffs = unusedTownsfolk.filter((id) => id !== drunkDisguiseRoleId);
  const unusedOutsiders = outsiderPool
    .map((r) => r.id)
    .filter((id) => !chosenOutsiders.includes(id));

  const demonBluffRoleIds: string[] = [];
  demonBluffRoleIds.push(...remainingTownsfolkForBluffs.slice(0, 2));
  if (unusedOutsiders.length > 0) {
    demonBluffRoleIds.push(unusedOutsiders[0]);
  }
  if (demonBluffRoleIds.length < 3) {
    const extraPool = [...remainingTownsfolkForBluffs.slice(2), ...unusedOutsiders.slice(1)];
    demonBluffRoleIds.push(...extraPool.slice(0, 3 - demonBluffRoleIds.length));
  }

  return {
    selectedRoleIds,
    drunkDisguiseRoleId,
    demonBluffRoleIds,
  };
}

/**
 * Calcule des aides contextuelles en direct pour le Conteur (paires pour le Cuisinier,
 * voisins vivants pour l'Empathe, seuil de majorité, conditions de victoire...).
 */
export function computeGrimoireInsights(state: HostGameState) {
  const ordered = [...state.players].sort((a, b) => a.seatIndex - b.seatIndex);
  const alivePlayers = ordered.filter((p) => p.alive);
  const aliveNonTravellers = alivePlayers.filter((p) => !p.isTraveller);
  const voteMajorityThreshold = Math.max(1, Math.ceil(alivePlayers.length / 2));

  // Calcul théorique du Cuisinier (paires de voisins maléfiques directs)
  let evilPairs = 0;
  if (ordered.length >= 2) {
    for (let i = 0; i < ordered.length; i++) {
      const curr = ordered[i];
      const next = ordered[(i + 1) % ordered.length];
      if (ordered.length === 2 && i === 1) break;
      if (curr.alignment === 'evil' && next.alignment === 'evil') {
        evilPairs++;
      }
    }
  }

  // Calcul théorique de l'Empathe (voisins vivants maléfiques)
  const getAliveNeighbors = (playerId: string): [PlayerSeat | null, PlayerSeat | null] => {
    const idx = ordered.findIndex((p) => p.id === playerId);
    if (idx === -1 || ordered.length < 2) return [null, null];
    let left: PlayerSeat | null = null;
    let right: PlayerSeat | null = null;
    for (let step = 1; step < ordered.length; step++) {
      const candidate = ordered[(idx - step + ordered.length) % ordered.length];
      if (candidate.alive && candidate.id !== playerId) {
        left = candidate;
        break;
      }
    }
    for (let step = 1; step < ordered.length; step++) {
      const candidate = ordered[(idx + step) % ordered.length];
      if (candidate.alive && candidate.id !== playerId) {
        right = candidate;
        break;
      }
    }
    return [left, right];
  };

  return {
    ordered,
    aliveCount: alivePlayers.length,
    aliveNonTravellersCount: aliveNonTravellers.length,
    voteMajorityThreshold,
    chefEvilPairs: evilPairs,
    getAliveNeighbors,
    scarletWomanEligible:
      aliveNonTravellers.length >= 5 &&
      ordered.some(
        (p) =>
          p.trueRoleId === 'scarletwoman' &&
          p.alive &&
          !isPlayerPoisoned(p) &&
          !isPlayerDrunk(p)
      ),
  };
}

export function appendLog(
  logs: PublicLogEntry[],
  entry: Omit<PublicLogEntry, 'id' | 'timestamp'>
): PublicLogEntry[] {
  return [
    ...logs,
    {
      ...entry,
      id: uid('log'),
      timestamp: Date.now(),
    },
  ];
}

export function createChatMessage(params: {
  threadPlayerId: string;
  sender: ChatMessage['sender'];
  senderName: string;
  text: string;
  id?: string;
}): ChatMessage {
  return {
    id: params.id ?? uid('msg'),
    threadPlayerId: params.threadPlayerId,
    sender: params.sender,
    senderName: params.senderName,
    text: params.text.trim(),
    timestamp: Date.now(),
    readByStoryteller: params.sender === 'storyteller' || params.sender === 'system',
    readByPlayer: params.sender === 'player',
  };
}

export function createSpyGrimoireCard(
  state: HostGameState,
  nightNumber: number
): NightInfoCardPayload {
  const ordered = [...state.players].sort((a, b) => a.seatIndex - b.seatIndex);
  return {
    id: uid('card'),
    timestamp: Date.now(),
    nightNumber,
    title: 'Grimoire de l’Espionne',
    subtitle: `Vision nocturne complète — Nuit ${nightNumber}`,
    grimoireSnapshot: ordered.map((p) => ({
      seatIndex: p.seatIndex,
      playerName: p.name,
      roleId: p.trueRoleId,
      alive: p.alive,
      reminders: p.reminders.map((r) => r.label),
      reminderTokens: p.reminders.map((r) => ({
        sourceRoleId: r.sourceRoleId,
        label: r.label,
      })),
    })),
  };
}
