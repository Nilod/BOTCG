import { Alignment } from './scenario';

export type GamePhase = 'lobby' | 'firstNight' | 'day' | 'otherNight' | 'ended';

export interface ReminderTokenInstance {
  id: string;
  /** ID du rôle source (ex: 'poisoner') ou 'custom' pour une note libre */
  sourceRoleId: string;
  label: string;
  /** Type visuel rapide pour aider le Conteur à repérer les états critiques */
  kind?: 'poisoned' | 'drunk' | 'protected' | 'dead' | 'no_ability' | 'info' | 'custom';
}

export interface PlayerSeat {
  id: string;
  name: string;
  seatIndex: number;
  connected: boolean;
  /** Joueur ajouté manuellement sans téléphone (batterie vide, etc.) */
  isLocalOnly?: boolean;
  /** Vrai rôle dans le Grimoire (connu uniquement du Conteur) */
  trueRoleId: string | null;
  /**
   * Rôle que le joueur CROIT être (envoyé sur son téléphone).
   * Identique à trueRoleId sauf pour des rôles comme l'Ivrogne (qui reçoit un faux rôle choisi par le Conteur).
   */
  perceivedRoleId: string | null;
  alignment: Alignment;
  isTraveller: boolean;
  alive: boolean;
  /** Les joueurs morts disposent d'un unique jeton de vote pour tout le reste de la partie */
  ghostVoteAvailable: boolean;
  /** Jetons de rappel posés sur ce joueur dans le Grimoire (visibles uniquement du Conteur) */
  reminders: ReminderTokenInstance[];
  /** Note libre privée du Conteur sur ce joueur (ex: "Bluffe le Cuisinier") */
  storytellerNote?: string;
}

export interface ChatMessage {
  id: string;
  /** ID du joueur concerné par ce fil privé avec le Conteur (ou 'all' pour annonce publique) */
  threadPlayerId: string;
  sender: 'storyteller' | 'player' | 'system';
  senderName: string;
  text: string;
  timestamp: number;
  readByStoryteller: boolean;
  readByPlayer: boolean;
}

export interface NightInfoCardPayload {
  id: string;
  timestamp: number;
  nightNumber: number;
  title: string;
  subtitle?: string;
  roleIds?: string[];
  playerNames?: string[];
  alignmentSignal?: 'good' | 'evil' | null;
  yesNoSignal?: 'yes' | 'no' | null;
  numberSignal?: number | null;
  /** Vue spéciale Grimoire pour l'Espionne */
  grimoireSnapshot?: Array<{
    seatIndex: number;
    playerName: string;
    roleId: string | null;
    alive: boolean;
    reminders: string[];
    reminderTokens?: Array<{
      sourceRoleId: string;
      label: string;
    }>;
  }>;
}

export interface NominationState {
  nominatorId: string;
  nomineeId: string;
  votesFor: string[]; // IDs des joueurs ayant voté pour
  isOpen: boolean;
}

export interface DayExecutionTrack {
  /** Joueurs ayant déjà nominé aujourd'hui */
  nominatorsUsed: string[];
  /** Joueurs ayant déjà été nominés aujourd'hui */
  nomineesUsed: string[];
  /** Joueur actuellement "sur la sellette" (about to die) et nombre de voix */
  aboutToDiePlayerId: string | null;
  highestVoteCount: number;
  isTied: boolean;
  /** Joueur exécuté aujourd'hui (1 max par jour) */
  executedTodayPlayerId: string | null;
  activeNomination: NominationState | null;
}

/** État du minuteur de journée piloté par le Conteur depuis le Grimoire */
export interface DayTimerState {
  /** Durée de référence en secondes (ex: 300 pour 5 min) */
  durationSeconds: number;
  /** Statut actuel du minuteur */
  status: 'stopped' | 'running' | 'paused';
  /** Temps restant en millisecondes (utilisé à l'arrêt ou en pause) */
  remainingMs: number;
  /** Horodatage local de l'hôte (Date.now()) auquel le minuteur atteindra 0 quand status === 'running' */
  endsAtHostMs: number | null;
  /** Afficher ou masquer le minuteur sur les téléphones des joueurs */
  visibleToPlayers: boolean;
}

/** Vue synchronisée du minuteur transmise aux joueurs (uniquement si visibleToPlayers && status !== 'stopped') */
export interface PublicDayTimerView {
  durationSeconds: number;
  status: 'running' | 'paused';
  /** Temps restant exact en ms calculé par l'hôte à l'instant de l'envoi (insensible au décalage d'horloge entre téléphones) */
  remainingMs: number;
}

export interface PublicLogEntry {
  id: string;
  timestamp: number;
  dayNumber: number;
  phase: GamePhase;
  text: string;
  type: 'phase' | 'death' | 'execution' | 'traveller' | 'nomination' | 'victory' | 'announcement';
}

/** État complet détenu uniquement par le téléphone hôte (Conteur) */
export interface HostGameState {
  roomCode: string;
  scenarioId: string;
  phase: GamePhase;
  dayNumber: number;
  players: PlayerSeat[];
  /** Rôles sélectionnés par le Conteur pour le sac */
  selectedRoleIds: string[];
  /** Faux rôle vu par l'Ivrogne si 'drunk' est sélectionné (n'importe quel rôle autorisé) */
  drunkDisguiseRoleId: string | null;
  /** Les 3 rôles bons hors-jeu choisis comme bluffs pour le Démon */
  demonBluffRoleIds: string[];
  /** Rôles distribués aux joueurs ? */
  rolesDistributed: boolean;
  /** Suivi des étapes cochées dans la feuille de nuit courante */
  completedNightSteps: string[];
  /** Joueurs tués pendant la nuit en cours (pour l'annonce de l'Aube) */
  pendingNightDeathIds: string[];
  /** Victime unique actuelle du Diablotin pour cette nuit (permet de décocher ou changer en cas de missclick) */
  impNightVictimId?: string | null;
  /** Suivi des nominations et votes de la journée en cours */
  dayTrack: DayExecutionTrack;
  /** Minuteur de journée contrôlé par le Conteur */
  dayTimer?: DayTimerState;
  /** Journal public visible sur la Place du Village */
  publicLog: PublicLogEntry[];
  /** Tous les messages privés (groupés par joueur) + annonces */
  messages: ChatMessage[];
  /** Cartes d'informations nocturnes envoyées numériquement aux joueurs (clé = playerId) */
  playerNightCards: Record<string, NightInfoCardPayload[]>;
  /** Équipe gagnante si phase === 'ended' */
  winner: {
    team: Alignment;
    reason: string;
  } | null;
}

/** Vue publique d'un siège sur la Place du Village (sans aucun secret !) */
export interface PublicPlayerSeat {
  id: string;
  name: string;
  seatIndex: number;
  connected: boolean;
  alive: boolean;
  ghostVoteAvailable: boolean;
  isTraveller: boolean;
  /** Seul le rôle d'un Voyageur est public selon les règles (son alignement reste secret !) */
  publicTravellerRoleId: string | null;
}

/** État filtré envoyé individuellement à chaque joueur (zéro fuite d'info sur les autres rôles ou sur l'Ivrogne !) */
export interface PlayerSyncedView {
  hostVersion?: string;
  roomCode: string;
  scenarioId: string;
  phase: GamePhase;
  dayNumber: number;
  me: {
    id: string;
    name: string;
    seatIndex: number;
    alive: boolean;
    ghostVoteAvailable: boolean;
    isTraveller: boolean;
    /** Uniquement perceivedRoleId (l'Ivrogne reçoit l'ID du Villageois qu'il croit être !) */
    roleId: string | null;
    /** Pour un Voyageur, son alignement lui est communiqué en privé ; pour les autres, déduit de leur rôle perçu (ou mis à jour si changement d'alignement) */
    alignment: Alignment | null;
    /** Rôles hors-jeu proposés comme bluffs (transmis uniquement au Démon !) */
    demonBluffRoleIds?: string[];
  };
  seats: PublicPlayerSeat[];
  rolesDistributed: boolean;
  /** Minuteur public envoyé aux joueurs uniquement lorsque le Conteur l'active et choisit de l'afficher */
  dayTimer?: PublicDayTimerView;
  dayTrack: {
    nominatorsUsed: string[];
    nomineesUsed: string[];
    aboutToDiePlayerId: string | null;
    highestVoteCount: number;
    isTied: boolean;
    executedTodayPlayerId: string | null;
    activeNomination: NominationState | null;
  };
  publicLog: PublicLogEntry[];
  /** Uniquement les messages du fil privé de CE joueur + messages publics */
  messages: ChatMessage[];
  /** Cartes nocturnes reçues par CE joueur uniquement */
  nightCards: NightInfoCardPayload[];
  /** Révélation finale de tous les rôles uniquement quand la partie est terminée (phase === 'ended') */
  endGameGrimoireReveal?: Array<{
    id: string;
    name: string;
    trueRoleId: string | null;
    perceivedRoleId: string | null;
    alignment: Alignment;
    alive: boolean;
  }>;
  winner: {
    team: Alignment;
    reason: string;
  } | null;
}

/** Messages envoyés d'un Joueur vers l'Hôte (Conteur) via WebRTC */
export type ClientToHostMessage =
  | {
      type: 'JOIN_REQUEST';
      playerId: string;
      name: string;
    }
  | {
      type: 'PLAYER_CHAT_MESSAGE';
      playerId: string;
      text: string;
    }
  | {
      type: 'MARK_MESSAGES_READ';
      playerId: string;
    }
  | {
      type: 'CAST_VOTE';
      playerId: string;
      vote: boolean;
    }
  | {
      type: 'PING';
      playerId: string;
      name?: string;
    };

/** Messages envoyés de l'Hôte (Conteur) vers un Joueur via WebRTC */
export type HostToClientMessage =
  | {
      type: 'STATE_SYNC';
      state: PlayerSyncedView;
    }
  | {
      type: 'KICKED';
      reason: string;
    }
  | {
      type: 'PONG';
      timestamp: number;
    };
