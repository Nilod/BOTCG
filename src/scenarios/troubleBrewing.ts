import { ScenarioDefinition } from '../types/scenario';

export const TROUBLE_BREWING_SCENARIO: ScenarioDefinition = {
  id: 'tb',
  name: 'Trouble Brewing',
  frenchSubtitle: 'Édition de base officielle',
  difficulty: 'Débutant',
  description:
    'Un peu de tout : des personnages qui reçoivent passivement des informations, d’autres qui agissent ou tendent des pièges au Démon, et une équipe maléfique dotée d’outils redoutables de désinformation.',
  themeColor: '#b91c1c',
  minPlayers: 5,
  firstNightOrder: [
    'dusk',
    'bureaucrat',
    'thief',
    'minioninfo',
    'demoninfo',
    'poisoner',
    'spy',
    'washerwoman',
    'librarian',
    'investigator',
    'chef',
    'empath',
    'fortuneteller',
    'butler',
    'dawn',
  ],
  otherNightOrder: [
    'dusk',
    'bureaucrat',
    'thief',
    'poisoner',
    'monk',
    'spy',
    'scarletwoman',
    'imp',
    'ravenkeeper',
    'undertaker',
    'empath',
    'fortuneteller',
    'butler',
    'dawn',
  ],
  presets: [
    {
      name: 'Classique animé (8 joueurs)',
      playerCount: 8,
      description:
        'Recommandé par le livre de règles (p. 10) : beaucoup d’informations dès le Jour 1 et un filet de sécurité pour le Démon.',
      roleIds: [
        'chef',
        'empath',
        'fortuneteller',
        'undertaker',
        'virgin',
        'drunk',
        'scarletwoman',
        'imp',
      ],
      drunkDisguiseId: 'investigator',
    },
    {
      name: 'Tension & Bluff discret (8 joueurs)',
      playerCount: 8,
      description:
        'Recommandé par le livre de règles (p. 10) : partie plus calme et psychologique autour du Saint, du Maire et de la Pourfendeuse.',
      roleIds: [
        'empath',
        'fortuneteller',
        'ravenkeeper',
        'slayer',
        'mayor',
        'saint',
        'poisoner',
        'imp',
      ],
    },
    {
      name: 'Logique avancée (8 joueurs)',
      playerCount: 8,
      description:
        'Recommandé par le livre de règles (p. 11) : brouillage subtil avec la Recluse et l’Espionne.',
      roleIds: [
        'washerwoman',
        'fortuneteller',
        'undertaker',
        'slayer',
        'virgin',
        'recluse',
        'spy',
        'imp',
      ],
    },
  ],
  roles: [
    // ==================== VILLAGEOIS (13) ====================
    {
      id: 'washerwoman',
      name: 'Lavandière',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Votre première nuit, le Conteur vous montre 2 joueurs : vous apprenez le rôle de Villageois de l’un des deux.',
      flavor:
        '« Il y a des taches de sang sur cette veste ! Ou alors, c’est de la sauce. C’est encore pire ! »',
      almanacNotes: [
        'Agissez uniquement lors de la première nuit.',
        'Vous apprenez qu’un rôle précis de Villageois est en jeu parmi les 2 joueurs désignés, sans savoir lequel des deux le joue.',
        'Attention : l’Espionne peut apparaître au Conteur comme un Villageois pour votre capacité.',
      ],
      images: {
        default: './icons/roles/washerwoman_g.webp',
        good: './icons/roles/washerwoman_g.webp',
        evil: './icons/roles/washerwoman_e.webp',
      },
      firstNight: 52,
      firstNightReminder:
        'Désignez les 2 joueurs marqués VILLAGEOIS et FAUSSE PISTE, puis montrez le jeton de rôle de ce Villageois.',
      reminders: ['Villageois', 'Fausse piste'],
    },
    {
      id: 'librarian',
      name: 'Archiviste',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Votre première nuit, le Conteur vous montre 2 joueurs : vous apprenez le rôle de Marginal de l’un des deux (ou qu’aucun n’est en jeu).',
      flavor:
        '« Oui, Madame, nous avons bien le Codex Malificarium dans nos archives. Mais pour le consulter, il vous faut une autorisation. »',
      almanacNotes: [
        'Agissez uniquement lors de la première nuit.',
        'S’il n’y a aucun Marginal en jeu (ou si la Recluse s’enregistre comme Sbire/Démon), le Conteur vous indique « 0 ».',
        'Si l’un des 2 joueurs est l’Ivrogne, vous apprenez bien « Ivrogne » (et non le Villageois qu’il pense être).',
      ],
      images: {
        default: './icons/roles/librarian_g.webp',
        good: './icons/roles/librarian_g.webp',
        evil: './icons/roles/librarian_e.webp',
      },
      firstNight: 53,
      firstNightReminder:
        'Désignez les 2 joueurs marqués MARGINAL et FAUSSE PISTE, puis montrez le jeton de ce Marginal (ou faites le signe « 0 » s’il n’y en a aucun).',
      reminders: ['Marginal', 'Fausse piste'],
    },
    {
      id: 'investigator',
      name: 'Détective',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Votre première nuit, le Conteur vous montre 2 joueurs : vous apprenez le rôle de Sbire de l’un des deux.',
      flavor:
        '« Beau temps pour faire une promenade, n’est-ce pas, Monsieur Morozov ? Ou devrais-je dire... Monsieur le Baron ? »',
      almanacNotes: [
        'Agissez uniquement lors de la première nuit.',
        'La Recluse peut être enregistrée comme un Sbire par le Conteur.',
      ],
      images: {
        default: './icons/roles/investigator_g.webp',
        good: './icons/roles/investigator_g.webp',
        evil: './icons/roles/investigator_e.webp',
      },
      firstNight: 54,
      firstNightReminder:
        'Désignez les 2 joueurs marqués SBIRE et FAUSSE PISTE, puis montrez le jeton de rôle de ce Sbire.',
      reminders: ['Sbire', 'Fausse piste'],
    },
    {
      id: 'chef',
      name: 'Cuisinier',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Votre première nuit, le Conteur vous indique combien de paires de joueurs maléfiques sont assis côte à côte.',
      flavor:
        '« Les réservations de ce soir sont bizarres. Je n’ai encore jamais vu Mlle Mayweather traîner avec ce garnement de Hudson Lane. Et pourtant, ils ont réservé une table pour deux. Étrange. »',
      almanacNotes: [
        'Une paire correspond à 2 joueurs maléfiques directement voisins.',
        '3 joueurs maléfiques assis d’affilée forment 2 paires ; 4 d’affilée forment 3 paires.',
        'Détecte aussi les Voyageurs maléfiques déjà présents lors de la première nuit.',
      ],
      images: {
        default: './icons/roles/chef_g.webp',
        good: './icons/roles/chef_g.webp',
        evil: './icons/roles/chef_e.webp',
      },
      firstNight: 55,
      firstNightReminder:
        'Indiquez avec les doigts (0, 1, 2…) le nombre de paires de joueurs maléfiques assis côte à côte.',
    },
    {
      id: 'empath',
      name: 'Empathe',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Chaque nuit, vous apprenez combien de vos 2 voisins vivants sont maléfiques.',
      flavor:
        '« Des picotements dans la peau... Quelque chose n’est pas normal. Je le sens. »',
      almanacNotes: [
        'Ignore les joueurs morts : si votre voisin direct est mort, votre voisin vivant est le prochain joueur en vie dans cette direction.',
        'Agit après le Démon : l’information tient compte des morts de la nuit en cours.',
      ],
      images: {
        default: './icons/roles/empath_g.webp',
        good: './icons/roles/empath_g.webp',
        evil: './icons/roles/empath_e.webp',
      },
      firstNight: 56,
      firstNightReminder:
        'Indiquez avec les doigts (0, 1 ou 2) le nombre de voisins vivants maléfiques.',
      otherNight: 76,
      otherNightReminder:
        'Indiquez avec les doigts (0, 1 ou 2) le nombre de voisins vivants maléfiques.',
    },
    {
      id: 'fortuneteller',
      name: 'Voyante',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Chaque nuit, choisissez 2 joueurs : vous apprenez si l’un d’eux est un Démon. Un des joueurs bons vous apparaît comme un Démon.',
      flavor:
        '« Votre âme est habitée par le Mal ! Ou alors, c’est juste votre parfum. Je suis allergique à la cerise. »',
      almanacNotes: [
        'Vous pouvez choisir n’importe quels joueurs : vivants, morts, ou même vous-même.',
        'Un joueur bon désigné secrètement en début de partie (le Leurre / Red Herring) vous apparaît toujours comme un Démon.',
        'Un Démon mort déclenche également un « Oui ».',
      ],
      images: {
        default: './icons/roles/fortuneteller_g.webp',
        good: './icons/roles/fortuneteller_g.webp',
        evil: './icons/roles/fortuneteller_e.webp',
      },
      firstNight: 57,
      firstNightReminder:
        'La Voyante choisit 2 joueurs. Faites « Oui » si l’un d’eux est le Démon ou le LEURRE (ou la Recluse), sinon « Non ».',
      otherNight: 77,
      otherNightReminder:
        'La Voyante choisit 2 joueurs. Faites « Oui » si l’un d’eux est le Démon ou le LEURRE (ou la Recluse), sinon « Non ».',
      reminders: ['Leurre'],
    },
    {
      id: 'undertaker',
      name: 'Fossoyeur',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Chaque nuit*, vous apprenez quel est le rôle du joueur qui est mort par exécution aujourd’hui.',
      flavor:
        '« Alors, qu’est-ce qu’on a aujourd’hui ? Usure importante au talon de la botte gauche, des restes de pierre à fusil sous la langue... Un militaire, sans aucun doute. »',
      almanacNotes: [
        'Ne fonctionne que si un joueur est mort par exécution (les exils de Voyageurs ou tirs du Franc-tireur ne comptent pas).',
        'S’il n’y a eu aucune exécution aujourd’hui, vous n’êtes pas réveillé.',
        'Si l’Ivrogne est exécuté, vous voyez le jeton « Ivrogne ».',
      ],
      images: {
        default: './icons/roles/undertaker_g.webp',
        good: './icons/roles/undertaker_g.webp',
        evil: './icons/roles/undertaker_e.webp',
      },
      otherNight: 78,
      otherNightReminder:
        'Si un joueur est mort par exécution aujourd’hui, montrez son véritable jeton de rôle au Fossoyeur.',
      reminders: ['Mort aujourd’hui'],
    },
    {
      id: 'monk',
      name: 'Moine',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Chaque nuit*, choisissez un autre joueur : il est à l’abri des effets négatifs du Démon cette nuit.',
      flavor:
        '« C’est un vent mauvais qui souffle sur le village ce soir. Viens trouver refuge à l’abbaye, mon frère. Le Mal ne viendra pas t’y trouver, je m’en porte garant. »',
      almanacNotes: [
        'Vous ne pouvez pas vous choisir vous-même.',
        'Si le Démon attaque le joueur protégé, personne ne meurt cette nuit (même si c’était le Maire, sa redirection ne se déclenche pas).',
        'Ne protège pas contre l’exécution de jour.',
      ],
      images: {
        default: './icons/roles/monk_g.webp',
        good: './icons/roles/monk_g.webp',
        evil: './icons/roles/monk_e.webp',
      },
      otherNight: 24,
      otherNightReminder:
        'Le Moine choisit un joueur autre que lui-même. Marquez ce joueur EN SÉCURITÉ.',
      reminders: ['En sécurité'],
    },
    {
      id: 'ravenkeeper',
      name: 'Corneille',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Si vous mourez pendant la nuit, vous êtes réveillé pour choisir un joueur : vous apprenez son rôle.',
      flavor:
        '« Mes oiseaux me vengeront ! Volez ! Volez, mes sœurs, et faites votre devoir ! »',
      almanacNotes: [
        'Se déclenche uniquement la nuit où vous mourez (y compris si le Maire redirige la mort vers vous).',
        'Vous pouvez désigner un joueur vivant ou mort.',
      ],
      images: {
        default: './icons/roles/ravenkeeper_g.webp',
        good: './icons/roles/ravenkeeper_g.webp',
        evil: './icons/roles/ravenkeeper_e.webp',
      },
      otherNight: 75,
      otherNightReminder:
        'Uniquement si la Corneille est morte cette nuit : réveillez-la, elle choisit un joueur, montrez-lui le rôle de ce joueur.',
    },
    {
      id: 'virgin',
      name: 'Immaculée',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'La première fois que vous êtes nominée, si le nominateur est un Villageois, il est exécuté immédiatement.',
      flavor:
        '« Je suis pure. Vous qui êtes si droits, jetez-vous à terre et souffrez à ma place. »',
      almanacNotes: [
        'Si un Villageois (ou l’Espionne enregistrée comme Villageois) vous nomine en premier, il meurt exécuté sur-le-champ et la journée prend fin (1 seule exécution par jour).',
        'Dès votre toute première nomination, vous perdez votre capacité — même si le nominateur était un Marginal (ex: l’Ivrogne), un Sbire, un Démon, ou si vous étiez empoisonnée.',
      ],
      images: {
        default: './icons/roles/virgin_g.webp',
        good: './icons/roles/virgin_g.webp',
        evil: './icons/roles/virgin_e.webp',
      },
      reminders: ['Sans capacité'],
    },
    {
      id: 'slayer',
      name: 'Pourfendeuse',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'Une fois par partie, pendant la journée, choisissez publiquement un joueur : s’il est le Démon, il meurt.',
      flavor: '« Meurs ! »',
      almanacNotes: [
        'S’utilise publiquement pendant la journée (n’importe quel joueur peut bluffer être la Pourfendeuse et annoncer un tir !).',
        'Si la cible est le Démon vivant (ou la Recluse enregistrée comme Démon), elle meurt immédiatement.',
        'Si vous utilisez votre tir en étant ivre ou empoisonnée, il échoue et votre capacité est définitivement consommée.',
      ],
      images: {
        default: './icons/roles/slayer_g.webp',
        good: './icons/roles/slayer_g.webp',
        evil: './icons/roles/slayer_e.webp',
      },
      reminders: ['Sans capacité'],
    },
    {
      id: 'soldier',
      name: 'Soldat',
      edition: 'tb',
      team: 'townsfolk',
      ability: 'Vous êtes à l’abri des effets négatifs du Démon.',
      flavor:
        '« Comme David a dit à Goliath, comme Thésée a dit au Minotaure, comme Arjuna a dit à Bhagadatta... Non. »',
      almanacNotes: [
        'Le Démon ne peut pas vous tuer la nuit (sauf si vous êtes empoisonné ou l’Ivrogne).',
        'Vous pouvez toujours mourir par exécution le jour.',
      ],
      images: {
        default: './icons/roles/soldier_g.webp',
        good: './icons/roles/soldier_g.webp',
        evil: './icons/roles/soldier_e.webp',
      },
    },
    {
      id: 'mayor',
      name: 'Maire',
      edition: 'tb',
      team: 'townsfolk',
      ability:
        'S’il ne reste que 3 joueurs en vie et qu’aucune exécution n’a lieu, votre équipe gagne. Si vous mourez la nuit, un autre joueur pourrait mourir à la place.',
      flavor:
        '« Nous devons mettre nos différends de côté et cesser de nous entretuer. Tout le monde paie ses impôts ici, non ? Enfin presque. »',
      almanacNotes: [
        'Les Voyageurs comptent dans les 3 joueurs en vie pour la victoire pacifique du Maire (ils doivent être exilés avant ; un exil n’est pas une exécution).',
        'Une égalité aux votes entraîne l’absence d’exécution, ce qui permet la victoire du Maire à 3 survivants.',
        'Si le Maire est attaqué la nuit, le Conteur choisit si le Maire meurt ou si la mort rebondit sur un autre joueur.',
      ],
      images: {
        default: './icons/roles/mayor_g.webp',
        good: './icons/roles/mayor_g.webp',
        evil: './icons/roles/mayor_e.webp',
      },
    },

    // ==================== MARGINAUX (4) ====================
    {
      id: 'butler',
      name: 'Majordome',
      edition: 'tb',
      team: 'outsider',
      ability:
        'Chaque nuit, choisissez un autre joueur (votre Maître) : demain, vous ne pourrez voter que s’il vote aussi.',
      flavor: '« Oui, Monsieur. Non, Monsieur. Certainement, Monsieur. »',
      almanacNotes: [
        'Vous ne pouvez lever la main pour voter une exécution que si votre Maître a actuellement la main levée ou si son vote positif a déjà été compté.',
        'Vous n’êtes jamais obligé de voter si votre Maître vote.',
        'Les exils de Voyageurs ne sont pas des votes : vous pouvez soutenir un exil librement.',
      ],
      images: {
        default: './icons/roles/butler_g.webp',
        good: './icons/roles/butler_g.webp',
        evil: './icons/roles/butler_e.webp',
      },
      firstNight: 58,
      firstNightReminder: 'Le Majordome choisit un joueur autre que lui-même. Marquez-le MAÎTRE.',
      otherNight: 91,
      otherNightReminder: 'Le Majordome choisit un joueur autre que lui-même. Marquez-le MAÎTRE.',
      reminders: ['Maître'],
    },
    {
      id: 'drunk',
      name: 'Ivrogne',
      edition: 'tb',
      team: 'outsider',
      setup: true,
      setupModifier: {
        disguisesAsTeam: 'townsfolk',
      },
      ability:
        'Vous ne savez pas que vous êtes l’Ivrogne. Vous pensez être un Villageois, mais vous ne l’êtes pas.',
      flavor:
        '« Je bois pour oublier, et ça fonctionne. *hic* J’ai oublié qui je suis... »',
      almanacNotes: [
        'Le joueur reçoit un rôle de Villageois hors-jeu sur son téléphone et ignore qu’il est en réalité l’Ivrogne (un Marginal).',
        'Il n’a aucune capacité réelle, mais le Conteur le réveille normalement et peut lui donner de fausses informations.',
        'L’Archiviste et le Fossoyeur détectent son vrai rôle (« Ivrogne »). S’il nomine l’Immaculée, il ne meurt pas mais fait perdre sa capacité à l’Immaculée.',
      ],
      images: {
        default: './icons/roles/drunk_g.webp',
        good: './icons/roles/drunk_g.webp',
        evil: './icons/roles/drunk_e.webp',
      },
      remindersGlobal: ['Est l’Ivrogne'],
    },
    {
      id: 'recluse',
      name: 'Recluse',
      edition: 'tb',
      team: 'outsider',
      ability:
        'Vous pourriez être enregistrée comme maléfique, et comme un Sbire ou un Démon, même si vous êtes morte.',
      flavor:
        '« RRRrrrr !!!Approchez pas d’ma cabane ou j’vous mords ! »',
      almanacNotes: [
        'Vous êtes bonne et gagnez avec les bons, mais le Conteur décide à chaque détection si vous apparaissez bonne ou maléfique (Cuisinier, Empathe, Voyante, Détective, Fossoyeur, Corneille, Pourfendeuse…).',
        'Si la Pourfendeuse vous tire dessus, le Conteur peut décider que vous mourez comme si vous étiez le Démon (mais la partie continue !).',
      ],
      images: {
        default: './icons/roles/recluse_g.webp',
        good: './icons/roles/recluse_g.webp',
        evil: './icons/roles/recluse_e.webp',
      },
    },
    {
      id: 'saint',
      name: 'Saint',
      edition: 'tb',
      team: 'outsider',
      ability: 'Si vous mourez par exécution, votre équipe perd.',
      flavor:
        '« La sagesse engendre la paix. La patience engendre la sagesse. »',
      almanacNotes: [
        'Si le Saint est exécuté par le village (et non empoisonné), l’équipe maléfique gagne immédiatement.',
        'S’il meurt de toute autre façon (tué la nuit par le Démon, Franc-tireur…), la partie continue normalement.',
      ],
      images: {
        default: './icons/roles/saint_g.webp',
        good: './icons/roles/saint_g.webp',
        evil: './icons/roles/saint_e.webp',
      },
    },

    // ==================== SBIRES (4) ====================
    {
      id: 'poisoner',
      name: 'Empoisonneur',
      edition: 'tb',
      team: 'minion',
      ability:
        'Chaque nuit, choisissez un joueur : il est empoisonné cette nuit ainsi que le jour suivant.',
      flavor: '« Une pincée de cyanure... mais pas trop ! »',
      almanacNotes: [
        'Un joueur empoisonné perd sa capacité sans le savoir jusqu’au crépuscule suivant.',
        'Le Conteur fait semblant que sa capacité fonctionne et peut lui donner de fausses informations.',
        'Si l’Empoisonneur meurt ou devient le Diablotin, l’empoisonnement prend fin immédiatement.',
      ],
      images: {
        default: './icons/roles/poisoner_e.webp',
        good: './icons/roles/poisoner_g.webp',
        evil: './icons/roles/poisoner_e.webp',
      },
      firstNight: 33,
      firstNightReminder: 'L’Empoisonneur choisit un joueur. Marquez ce joueur EMPOISONNÉ.',
      otherNight: 17,
      otherNightReminder:
        'Retirez l’ancien jeton EMPOISONNÉ. L’Empoisonneur choisit un joueur : marquez-le EMPOISONNÉ.',
      reminders: ['Empoisonné'],
    },
    {
      id: 'spy',
      name: 'Espionne',
      edition: 'tb',
      team: 'minion',
      ability:
        'Chaque nuit, vous voyez le Grimoire. Vous pourriez être enregistrée comme bonne, et comme un Villageois ou un Marginal, même si vous êtes morte.',
      flavor:
        '« Un agent double ? Je ne sers qu’une seule cause. Mais saurez-vous laquelle ? »',
      almanacNotes: [
        'Chaque nuit, le Conteur vous montre l’intégralité du Grimoire.',
        'Vous êtes maléfique, mais le Conteur peut vous faire apparaître comme bonne ou comme n’importe quel Villageois/Marginal auprès des capacités (Lavandière, Archiviste, Cuisinier, Empathe, Fossoyeur, Immaculée…).',
      ],
      images: {
        default: './icons/roles/spy_e.webp',
        good: './icons/roles/spy_g.webp',
        evil: './icons/roles/spy_e.webp',
      },
      firstNight: 72,
      firstNightReminder: 'Montrez le Grimoire à l’Espionne aussi longtemps que nécessaire.',
      otherNight: 92,
      otherNightReminder: 'Montrez le Grimoire à l’Espionne aussi longtemps que nécessaire.',
    },
    {
      id: 'baron',
      name: 'Baron',
      edition: 'tb',
      team: 'minion',
      setup: true,
      setupModifier: {
        outsiderDelta: 2,
      },
      ability: 'Il y a des Marginaux supplémentaires en jeu. [+2 Marginaux]',
      flavor:
        '« Tout va à vau-l’eau dans ce village. Un peu de main-d’œuvre bon marché lui fera le plus grand bien. »',
      almanacNotes: [
        'Lors de la mise en place uniquement, remplace 2 Villageois par 2 Marginaux.',
        'N’agit pas la nuit. Sa mort en cours de partie n’annule pas les Marginaux ajoutés.',
      ],
      images: {
        default: './icons/roles/baron_e.webp',
        good: './icons/roles/baron_g.webp',
        evil: './icons/roles/baron_e.webp',
      },
    },
    {
      id: 'scarletwoman',
      name: 'Femme écarlate',
      edition: 'tb',
      team: 'minion',
      ability:
        'S’il y a 5 joueurs vivants ou plus (Voyageurs exclus) et que le Démon meurt, vous devenez le Démon.',
      flavor:
        '« Je suis à jamais à votre service. Mais ce soir, mon cher, je suis votre maître. »',
      almanacNotes: [
        'S’il y avait au moins 5 joueurs non-Voyageurs vivants juste avant la mort du Démon (donc au moins 4 après sa mort), vous devenez secrètement le nouveau Diablotin et la partie continue.',
        'Prioritaire si le Diablotin se suicide la nuit alors que 5+ joueurs sont en vie.',
      ],
      images: {
        default: './icons/roles/scarletwoman_e.webp',
        good: './icons/roles/scarletwoman_g.webp',
        evil: './icons/roles/scarletwoman_e.webp',
      },
      otherNight: 33,
      otherNightReminder:
        'Si la Femme écarlate est devenue le Diablotin aujourd’hui, réveillez-la et montrez-lui « VOUS ÊTES : Diablotin ».',
      reminders: ['Est le Démon'],
    },

    // ==================== DÉMON (1) ====================
    {
      id: 'imp',
      name: 'Diablotin',
      edition: 'tb',
      team: 'demon',
      ability:
        'Chaque nuit*, choisissez un joueur : il meurt. Si vous vous choisissez vous-même ainsi, un Sbire devient le Diablotin.',
      flavor:
        '« Le Mal est parmi nous... Ne vous fiez à personne. Sauf à moi. Vous pouvez me faire confiance. »',
      almanacNotes: [
        'N’attaque pas lors de la première nuit.',
        'Si vous vous tuez vous-même la nuit (et n’êtes pas protégé/empoisonné), vous mourez et le Conteur transforme un Sbire vivant (en priorité la Femme écarlate si ≥5 joueurs vivants) en nouveau Diablotin, qui n’attaque pas cette même nuit.',
        'Vous pouvez attaquer un joueur déjà mort pour bluffer une absence de mort la nuit.',
      ],
      images: {
        default: './icons/roles/imp_e.webp',
        good: './icons/roles/imp_g.webp',
        evil: './icons/roles/imp_e.webp',
      },
      otherNight: 40,
      otherNightReminder:
        'Le Diablotin choisit un joueur : il meurt (sauf Soldat / Moine / redirection Maire). S’il se tue lui-même, un Sbire vivant devient le Diablotin : réveillez ce Sbire et montrez-lui « VOUS ÊTES : Diablotin ».',
      reminders: ['Mort'],
    },
  ],

  // ==================== VOYAGEURS RECOMMANDÉS (5) ====================
  travellers: [
    {
      id: 'scapegoat',
      name: 'Bouc émissaire',
      edition: 'tb',
      team: 'traveller',
      ability:
        'Si un joueur de votre alignement est exécuté, vous pourriez être exécuté à sa place.',
      flavor: '« La corde, là, c’est pour quoi faire ? »',
      images: {
        default: './icons/roles/scapegoat.webp',
        good: './icons/roles/scapegoat_g.webp',
        evil: './icons/roles/scapegoat_e.webp',
      },
    },
    {
      id: 'gunslinger',
      name: 'Franc-tireur',
      edition: 'tb',
      team: 'traveller',
      ability:
        'Chaque jour, après le décompte de la première nomination, vous pouvez choisir un joueur qui a voté : il meurt.',
      flavor: '« Il est temps que quelqu’un prenne les choses en main. »',
      images: {
        default: './icons/roles/gunslinger.webp',
        good: './icons/roles/gunslinger_g.webp',
        evil: './icons/roles/gunslinger_e.webp',
      },
    },
    {
      id: 'beggar',
      name: 'Mendiant',
      edition: 'tb',
      team: 'traveller',
      ability:
        'Vous ne pouvez voter qu’en dépensant un jeton de vote. Le jour, un joueur mort peut vous donner le sien : vous apprenez alors son alignement. Vous êtes sobre et sain.',
      flavor: '« À vot’ bon cœur, Monsieur ! Une petite pièce, Madame ? »',
      images: {
        default: './icons/roles/beggar.webp',
        good: './icons/roles/beggar_g.webp',
        evil: './icons/roles/beggar_e.webp',
      },
    },
    {
      id: 'bureaucrat',
      name: 'Bureaucrate',
      edition: 'tb',
      team: 'traveller',
      ability:
        'Chaque nuit, choisissez un autre joueur : son vote comptera triple demain.',
      flavor: '« Signez ici, je vous prie. Et là. Et là. »',
      images: {
        default: './icons/roles/bureaucrat.webp',
        good: './icons/roles/bureaucrat_g.webp',
        evil: './icons/roles/bureaucrat_e.webp',
      },
      firstNight: 11,
      firstNightReminder: 'Le Bureaucrate choisit un autre joueur. Marquez-le 3 VOTES.',
      otherNight: 7,
      otherNightReminder: 'Le Bureaucrate choisit un autre joueur. Marquez-le 3 VOTES.',
      reminders: ['3 votes'],
    },
    {
      id: 'thief',
      name: 'Voleuse',
      edition: 'tb',
      team: 'traveller',
      ability:
        'Chaque nuit, choisissez un autre joueur : son vote comptera négativement demain.',
      flavor: '« J’ai rien fait. J’étais même pas dans c’te ruelle hier soir ! »',
      images: {
        default: './icons/roles/thief.webp',
        good: './icons/roles/thief_g.webp',
        evil: './icons/roles/thief_e.webp',
      },
      firstNight: 12,
      firstNightReminder: 'La Voleuse choisit un autre joueur. Marquez-le VOTE NÉGATIF.',
      otherNight: 8,
      otherNightReminder: 'La Voleuse choisit un autre joueur. Marquez-le VOTE NÉGATIF.',
      reminders: ['Vote négatif'],
    },
  ],
};
