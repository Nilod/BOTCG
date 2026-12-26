export type TeamType =
  | 'townsfolk'
  | 'outsider'
  | 'minion'
  | 'demon'
  | 'traveller'
  | 'fabled';

export type Alignment = 'good' | 'evil';

export interface SetupModifier {
  /** Modification du nombre de Marginaux (remplace des Villageois), ex: Baron = +2 */
  outsiderDelta?: number;
  /**
   * Indique que le jeton de ce rôle ne va pas dans le sac : le joueur reçoit
   * l'apparence d'un rôle hors-jeu de cette équipe (ex: Ivrogne -> 'townsfolk', Lunatique -> 'demon').
   */
  disguisesAsTeam?: 'townsfolk' | 'demon';
}

export interface RoleDefinition {
  id: string;
  name: string;
  edition: string;
  team: TeamType;
  ability: string;
  flavor?: string;
  /** Conseils et précisions officielles issues de l'almanach pour le joueur et le Conteur */
  almanacNotes?: string[];
  /** Chemins relatifs vers les icônes locales : [icône par défaut, variante alignement opposé] */
  images: {
    default: string;
    good: string;
    evil: string;
  };
  /** Modificateurs lors de la mise en place (feuille orange sur le jeton) */
  setup?: boolean;
  setupModifier?: SetupModifier;
  /** Ordre et instructions de la première nuit */
  firstNight?: number;
  firstNightReminder?: string;
  /** Ordre et instructions des autres nuits */
  otherNight?: number;
  otherNightReminder?: string;
  /** Jetons de rappel spécifiques à ce rôle (feuilles vertes en haut du jeton) */
  reminders?: string[];
  /** Jetons de rappel globaux disponibles dès la mise en place (ex: "Est l'Ivrogne") */
  remindersGlobal?: string[];
}

export interface JinxDefinition {
  roleA: string;
  roleB: string;
  reason: string;
}

export interface MetaNightStep {
  id: 'dusk' | 'minioninfo' | 'demoninfo' | 'dawn';
  name: string;
  description: string;
  minBasePlayers?: number;
}

export interface RecommendedPreset {
  name: string;
  playerCount: number;
  description: string;
  roleIds: string[];
  drunkDisguiseId?: string;
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  frenchSubtitle: string;
  difficulty: 'Débutant' | 'Intermédiaire' | 'Expert' | 'Personnalisé';
  description: string;
  themeColor: string;
  minPlayers: number;
  /** Les rôles principaux du scénario (Villageois, Marginaux, Sbires, Démons) */
  roles: RoleDefinition[];
  /** Les Voyageurs recommandés pour ce scénario */
  travellers: RoleDefinition[];
  /** Ordre d'appel de la première nuit (IDs de rôles ou d'étapes méta) */
  firstNightOrder: string[];
  /** Ordre d'appel des nuits suivantes (IDs de rôles ou d'étapes méta) */
  otherNightOrder: string[];
  /** Interactions spéciales (Jinxs) éventuelles */
  jinxes?: JinxDefinition[];
  /** Compositions recommandées par le livre de règles */
  presets?: RecommendedPreset[];
}

export const TEAM_LABELS_FR: Record<TeamType, { singular: string; plural: string; defaultAlignment: Alignment }> = {
  townsfolk: { singular: 'Villageois', plural: 'Villageois', defaultAlignment: 'good' },
  outsider: { singular: 'Marginal', plural: 'Marginaux', defaultAlignment: 'good' },
  minion: { singular: 'Sbire', plural: 'Sbires', defaultAlignment: 'evil' },
  demon: { singular: 'Démon', plural: 'Démons', defaultAlignment: 'evil' },
  traveller: { singular: 'Voyageur', plural: 'Voyageurs', defaultAlignment: 'good' },
  fabled: { singular: 'Légendaire', plural: 'Légendaires', defaultAlignment: 'good' },
};

export const META_NIGHT_STEPS: Record<MetaNightStep['id'], MetaNightStep> = {
  dusk: {
    id: 'dusk',
    name: 'Crépuscule',
    description: 'Vérifiez que tous les joueurs ont les yeux fermés. Certains Voyageurs agissent au crépuscule.',
  },
  minioninfo: {
    id: 'minioninfo',
    name: 'Information des Sbires',
    description:
      'À 7 joueurs ou plus (hors Voyageurs) : réveillez tous les Sbires ensemble pour qu’ils se reconnaissent, montrez « VOICI LE DÉMON » et désignez le Démon.',
    minBasePlayers: 7,
  },
  demoninfo: {
    id: 'demoninfo',
    name: 'Information du Démon',
    description:
      'À 7 joueurs ou plus (hors Voyageurs) : réveillez le Démon, montrez « VOICI TES SBIRES » en désignant chaque Sbire, puis « CES RÔLES NE SONT PAS EN JEU » avec 3 rôles bons hors-jeu (bluffs).',
    minBasePlayers: 7,
  },
  dawn: {
    id: 'dawn',
    name: 'Aube',
    description:
      'Attendez 5 à 10 secondes, demandez à tous d’ouvrir les yeux, et annoncez immédiatement qui est mort cette nuit (sans dire comment) ou que personne n’est mort.',
  },
};
