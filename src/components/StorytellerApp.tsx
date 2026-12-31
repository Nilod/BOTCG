import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  LogOut,
  MessageSquare,
  Moon,
  QrCode,
  Users,
} from 'lucide-react';
import {
  ClientToHostMessage,
  HostGameState,
  NightInfoCardPayload,
  PlayerSeat,
} from '../types/game';
import { Alignment, RecommendedPreset, TEAM_LABELS_FR } from '../types/scenario';
import { getScenarioById, getScenarioRolesMap } from '../scenarios/registry';
import { APP_VERSION } from '../version';
import { ConnectionStatus, HostPeerServer } from '../services/peerNetwork';
import {
  appendLog,
  buildPlayerSyncedView,
  classifyReminderKind,
  computeGrimoireInsights,
  createChatMessage,
  createDefaultDayTimer,
  createEmptyDayTrack,
  generateBalancedRoleSelection,
  generateRoomCode,
  uid,
} from '../state/gameEngine';
import { StorytellerSetupTab } from './storyteller/StorytellerSetupTab';
import { GrimoireCircleView } from './storyteller/GrimoireCircleView';
import { PlayerInspectorModal } from './storyteller/PlayerInspectorModal';
import { NightSheetView } from './storyteller/NightSheetView';
import { NominationModal, VictoryModal } from './storyteller/NominationModal';
import { StorytellerChatTab } from './chat/StorytellerChatTab';
import { RulesReferenceView } from './shared/RulesReferenceView';
import { QrJoinModal } from './shared/QrJoinModal';
import {
  FullscreenInfoCardModal,
  InfoCardComposerModal,
} from './shared/InfoCardSystem';

const HOST_STORAGE_KEY = 'botc_host_state_v1';

type HostTab = 'setup' | 'grimoire' | 'night' | 'chat' | 'rules';

interface StorytellerAppProps {
  initialState: HostGameState;
  onExitToMenu: () => void;
}

export const StorytellerApp: React.FC<StorytellerAppProps> = ({
  initialState,
  onExitToMenu,
}) => {
  const [state, setState] = useState<HostGameState>(initialState);
  const [activeTab, setActiveTab] = useState<HostTab>(
    initialState.phase === 'lobby' ? 'setup' : 'grimoire'
  );
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [statusDetail, setStatusDetail] = useState<string | undefined>();

  // Modales & sélections
  const [showQrModal, setShowQrModal] = useState(false);
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [activeChatThreadId, setActiveChatThreadId] = useState<string | null>(null);
  const [showNominationModal, setShowNominationModal] = useState(false);
  const [showVictoryModal, setShowVictoryModal] = useState(false);
  const [fullscreenCard, setFullscreenCard] = useState<NightInfoCardPayload | null>(null);
  const [infoComposerTarget, setInfoComposerTarget] = useState<{
    open: boolean;
    playerId: string | null;
    title?: string;
  }>({ open: false, playerId: null });

  const serverRef = useRef<HostPeerServer | null>(null);
  const stateRef = useRef<HostGameState>(state);
  stateRef.current = state;
  const isFreshEmptyRoomRef = useRef<boolean>(
    initialState.players.length === 0 && !initialState.rolesDistributed
  );
  const seenChatIdsRef = useRef<Set<string>>(new Set());

  const scenario = useMemo(() => getScenarioById(state.scenarioId), [state.scenarioId]);
  const rolesMap = useMemo(() => getScenarioRolesMap(scenario), [scenario]);

  // Persistance automatique dans localStorage
  useEffect(() => {
    try {
      localStorage.setItem(HOST_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  // Empêcher la mise en veille de l'écran du téléphone du Conteur pendant la partie
  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    const requestWake = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          wakeLock = await (
            navigator as Navigator & {
              wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> };
            }
          ).wakeLock.request('screen');
        }
      } catch {
        // non critique
      }
    };
    requestWake();
    const onVis = () => {
      if (document.visibilityState === 'visible') requestWake();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      wakeLock?.release().catch(() => {});
    };
  }, []);

  // Diffusion de l'état filtré à chaque joueur connecté dès que `state` change
  useEffect(() => {
    const server = serverRef.current;
    if (!server) return;
    for (const p of state.players) {
      if (p.isLocalOnly) continue;
      const view = buildPlayerSyncedView(state, p.id);
      if (view) {
        server.sendToPlayer(p.id, { type: 'STATE_SYNC', state: view });
      }
    }
  }, [state]);

  // Réception des messages pair-à-pair des joueurs
  const handleClientMessage = useCallback(
    (incomingPlayerId: string, msg: ClientToHostMessage) => {
      if (msg.type === 'JOIN_REQUEST') {
        const cleanName = msg.name.trim() || 'Joueur';
        setState((prev) => {
          // 1) Le joueur existe déjà avec ce playerId -> reconnexion transparente
          const existingById = prev.players.find((p) => p.id === incomingPlayerId);
          if (existingById) {
            return {
              ...prev,
              players: prev.players.map((p) =>
                p.id === incomingPlayerId
                  ? {
                      ...p,
                      connected: true,
                      name: prev.phase === 'lobby' ? cleanName : p.name,
                    }
                  : p
              ),
            };
          }

          // 2) Un siège déconnecté porte exactement le même prénom -> récupération du siège !
          const disconnectedSameName = prev.players.find(
            (p) =>
              !p.connected &&
              !p.isLocalOnly &&
              p.name.toLowerCase() === cleanName.toLowerCase()
          );
          if (disconnectedSameName) {
            const oldId = disconnectedSameName.id;
            const migratedCards = { ...prev.playerNightCards };
            if (migratedCards[oldId]) {
              migratedCards[incomingPlayerId] = migratedCards[oldId];
              delete migratedCards[oldId];
            }
            return {
              ...prev,
              players: prev.players.map((p) =>
                p.id === oldId ? { ...p, id: incomingPlayerId, connected: true } : p
              ),
              messages: prev.messages.map((m) =>
                m.threadPlayerId === oldId
                  ? { ...m, threadPlayerId: incomingPlayerId }
                  : m
              ),
              playerNightCards: migratedCards,
            };
          }

          // 3) Nouveau joueur qui s'assoit autour du cercle
          const newSeat: PlayerSeat = {
            id: incomingPlayerId,
            name: cleanName,
            seatIndex: prev.players.length,
            connected: true,
            trueRoleId: null,
            perceivedRoleId: null,
            alignment: 'good',
            isTraveller: false,
            alive: true,
            ghostVoteAvailable: true,
            reminders: [],
          };

          return {
            ...prev,
            players: [...prev.players, newSeat],
            publicLog: appendLog(prev.publicLog, {
              dayNumber: prev.dayNumber,
              phase: prev.phase,
              text: `${cleanName} a rejoint la table.`,
              type: 'phase',
            }),
          };
        });

        // Garantir l'envoi immédiat de STATE_SYNC même si le joueur était déjà marqué connecté
        setTimeout(() => {
          const srv = serverRef.current;
          if (!srv) return;
          const view = buildPlayerSyncedView(stateRef.current, incomingPlayerId);
          if (view) {
            srv.sendToPlayer(incomingPlayerId, { type: 'STATE_SYNC', state: view });
          }
        }, 30);
        return;
      }

      if (msg.type === 'PLAYER_CHAT_MESSAGE') {
        const text = msg.text?.trim();
        if (!text) return;
        const dedupKey = `${incomingPlayerId}_${text}_${Math.floor(Date.now() / 1500)}`;
        if (seenChatIdsRef.current.has(dedupKey)) return;
        seenChatIdsRef.current.add(dedupKey);

        setState((prev) => {
          const sender = prev.players.find((p) => p.id === incomingPlayerId);
          if (!sender) return prev;
          const chatMsg = createChatMessage({
            threadPlayerId: incomingPlayerId,
            sender: 'player',
            senderName: sender.name,
            text,
          });
          return {
            ...prev,
            messages: [...prev.messages, chatMsg],
          };
        });
        return;
      }

      if (msg.type === 'MARK_MESSAGES_READ') {
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.threadPlayerId === incomingPlayerId ? { ...m, readByPlayer: true } : m
          ),
        }));
        return;
      }

      if (msg.type === 'CAST_VOTE') {
        setState((prev) => {
          const nom = prev.dayTrack.activeNomination;
          if (!nom || !nom.isOpen) return prev;
          const voter = prev.players.find((p) => p.id === incomingPlayerId);
          if (!voter) return prev;
          const alreadyVoted = nom.votesFor.includes(incomingPlayerId);
          if (msg.vote && !alreadyVoted) {
            if (!voter.alive && !voter.ghostVoteAvailable) return prev;
            return {
              ...prev,
              dayTrack: {
                ...prev.dayTrack,
                activeNomination: {
                  ...nom,
                  votesFor: [...nom.votesFor, incomingPlayerId],
                },
              },
            };
          }
          if (!msg.vote && alreadyVoted) {
            return {
              ...prev,
              dayTrack: {
                ...prev.dayTrack,
                activeNomination: {
                  ...nom,
                  votesFor: nom.votesFor.filter((id) => id !== incomingPlayerId),
                },
              },
            };
          }
          return prev;
        });
      }
    },
    []
  );

  // Démarrage du serveur hybride (Relais WSS chiffré + WebRTC P2P)
  useEffect(() => {
    const server = new HostPeerServer({
      roomCode: state.roomCode,
      allowInitialCodeRotation: isFreshEmptyRoomRef.current,
      onMessage: handleClientMessage,
      onDisconnect: (pid) => {
        setState((prev) => ({
          ...prev,
          players: prev.players.map((p) =>
            p.id === pid ? { ...p, connected: false } : p
          ),
        }));
      },
      onStatusChange: (st, detail) => {
        setConnectionStatus(st);
        setStatusDetail(detail);
      },
      onRoomCodeCollision: () => {
        // Uniquement lors de la création initiale d'un salon vide (jamais en cours de partie)
        if (isFreshEmptyRoomRef.current && stateRef.current.players.length === 0) {
          setState((prev) => ({ ...prev, roomCode: generateRoomCode() }));
        }
      },
    });
    isFreshEmptyRoomRef.current = false;
    serverRef.current = server;
    server.start();

    return () => {
      server.destroy();
      serverRef.current = null;
    };
  }, [state.roomCode, handleClientMessage]);

  // Comptage des messages non lus par le Conteur
  const unreadByPlayer = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of state.messages) {
      if (!m.readByStoryteller && m.sender === 'player') {
        counts[m.threadPlayerId] = (counts[m.threadPlayerId] ?? 0) + 1;
      }
    }
    return counts;
  }, [state.messages]);

  const totalUnread = Object.values(unreadByPlayer).reduce((a, b) => a + b, 0);

  // Marquer un fil comme lu lorsqu'il est ouvert
  useEffect(() => {
    if (activeTab === 'chat' && activeChatThreadId && activeChatThreadId !== 'all') {
      setState((prev) => {
        const hasUnread = prev.messages.some(
          (m) => m.threadPlayerId === activeChatThreadId && !m.readByStoryteller
        );
        if (!hasUnread) return prev;
        return {
          ...prev,
          messages: prev.messages.map((m) =>
            m.threadPlayerId === activeChatThreadId
              ? { ...m, readByStoryteller: true }
              : m
          ),
        };
      });
    }
  }, [activeTab, activeChatThreadId, state.messages]);

  // ==================== ACTIONS DU CONTEUR ====================

  const handleMoveSeat = (playerId: string, dir: 'up' | 'down') => {
    setState((prev) => {
      const ordered = [...prev.players].sort((a, b) => a.seatIndex - b.seatIndex);
      const idx = ordered.findIndex((p) => p.id === playerId);
      if (idx === -1) return prev;
      const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= ordered.length) return prev;
      [ordered[idx], ordered[targetIdx]] = [ordered[targetIdx], ordered[idx]];
      return {
        ...prev,
        players: ordered.map((p, i) => ({ ...p, seatIndex: i })),
      };
    });
  };

  const handleRemovePlayer = (playerId: string) => {
    serverRef.current?.kickPlayer(playerId);
    setState((prev) => {
      const remaining = prev.players
        .filter((p) => p.id !== playerId)
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((p, i) => ({ ...p, seatIndex: i }));
      return { ...prev, players: remaining };
    });
  };

  const handleAddLocalPlayer = (name: string) => {
    setState((prev) => ({
      ...prev,
      players: [
        ...prev.players,
        {
          id: uid('local'),
          name,
          seatIndex: prev.players.length,
          connected: true,
          isLocalOnly: true,
          trueRoleId: null,
          perceivedRoleId: null,
          alignment: 'good',
          isTraveller: false,
          alive: true,
          ghostVoteAvailable: true,
          reminders: [],
        },
      ],
    }));
  };

  const handleAddTraveller = (params: {
    name: string;
    existingPlayerId?: string;
    roleId: string;
    alignment: Alignment;
  }) => {
    const travRole = rolesMap[params.roleId];
    if (!travRole) return;
    setState((prev) => {
      let updatedPlayers: PlayerSeat[];
      let travellerDisplayName = params.name;

      if (params.existingPlayerId) {
        const target = prev.players.find((p) => p.id === params.existingPlayerId);
        if (target) travellerDisplayName = target.name;
        updatedPlayers = prev.players.map((p) =>
          p.id === params.existingPlayerId
            ? {
                ...p,
                isTraveller: true,
                trueRoleId: params.roleId,
                perceivedRoleId: params.roleId,
                alignment: params.alignment,
              }
            : p
        );
      } else {
        updatedPlayers = [
          ...prev.players,
          {
            id: uid('trav'),
            name: params.name,
            seatIndex: prev.players.length,
            connected: true,
            isLocalOnly: true,
            isTraveller: true,
            trueRoleId: params.roleId,
            perceivedRoleId: params.roleId,
            alignment: params.alignment,
            alive: true,
            ghostVoteAvailable: true,
            reminders: [],
          },
        ];
      }

      return {
        ...prev,
        players: updatedPlayers,
        publicLog: appendLog(prev.publicLog, {
          dayNumber: prev.dayNumber,
          phase: prev.phase,
          text: `Voyageur en jeu : ${travellerDisplayName} incarne ${travRole.name} (${travRole.ability})`,
          type: 'traveller',
        }),
      };
    });
  };

  const handleToggleRole = (roleId: string) => {
    setState((prev) => {
      const exists = prev.selectedRoleIds.includes(roleId);
      const nextSelected = exists
        ? prev.selectedRoleIds.filter((id) => id !== roleId)
        : [...prev.selectedRoleIds, roleId];

      // L'Ivrogne peut avoir N'IMPORTE QUEL rôle comme faux rôle (sauf 'drunk').
      // On ne réinitialise le déguisement que si 'drunk' est retiré du sac, ou s'il n'était pas encore défini.
      const nextDrunkDisguise = !nextSelected.includes('drunk')
        ? null
        : prev.drunkDisguiseRoleId && prev.drunkDisguiseRoleId !== 'drunk'
        ? prev.drunkDisguiseRoleId
        : scenario.roles.find(
            (r) => r.team === 'townsfolk' && !nextSelected.includes(r.id)
          )?.id ??
          scenario.roles.find((r) => r.id !== 'drunk')?.id ??
          null;

      const nextBluffs = prev.demonBluffRoleIds.filter(
        (id) => !nextSelected.includes(id) && id !== nextDrunkDisguise
      );

      return {
        ...prev,
        selectedRoleIds: nextSelected,
        drunkDisguiseRoleId: nextDrunkDisguise,
        demonBluffRoleIds: nextBluffs,
      };
    });
  };

  const handleAutoSelectRoles = () => {
    const nonTravCount = state.players.filter((p) => !p.isTraveller).length;
    if (nonTravCount < 2) return;
    const generated = generateBalancedRoleSelection(state.scenarioId, nonTravCount);
    setState((prev) => ({
      ...prev,
      selectedRoleIds: generated.selectedRoleIds,
      drunkDisguiseRoleId: generated.drunkDisguiseRoleId,
      demonBluffRoleIds: generated.demonBluffRoleIds,
    }));
  };

  const handleApplyPreset = (preset: RecommendedPreset) => {
    const unusedTownsfolk = scenario.roles
      .filter(
        (r) =>
          r.team === 'townsfolk' &&
          !preset.roleIds.includes(r.id) &&
          r.id !== preset.drunkDisguiseId
      )
      .sort(() => Math.random() - 0.5);
    const unusedOutsiders = scenario.roles
      .filter((r) => r.team === 'outsider' && !preset.roleIds.includes(r.id))
      .sort(() => Math.random() - 0.5);
    const autoBluffs = [
      ...unusedTownsfolk.slice(0, 2).map((r) => r.id),
      ...unusedOutsiders.slice(0, 1).map((r) => r.id),
    ];

    setState((prev) => ({
      ...prev,
      selectedRoleIds: [...preset.roleIds],
      drunkDisguiseRoleId: preset.drunkDisguiseId ?? null,
      demonBluffRoleIds: autoBluffs,
    }));
  };

  const handleAutoPickBluffs = () => {
    setState((prev) => {
      const unusedTownsfolk = scenario.roles
        .filter(
          (r) =>
            r.team === 'townsfolk' &&
            !prev.selectedRoleIds.includes(r.id) &&
            r.id !== prev.drunkDisguiseRoleId
        )
        .sort(() => Math.random() - 0.5);
      const unusedOutsiders = scenario.roles
        .filter((r) => r.team === 'outsider' && !prev.selectedRoleIds.includes(r.id))
        .sort(() => Math.random() - 0.5);

      const picks = [
        ...unusedTownsfolk.slice(0, 2).map((r) => r.id),
        ...unusedOutsiders.slice(0, 1).map((r) => r.id),
      ];
      if (picks.length < 3) {
        const extra = [...unusedTownsfolk.slice(2), ...unusedOutsiders.slice(1)].map(
          (r) => r.id
        );
        picks.push(...extra.slice(0, 3 - picks.length));
      }
      return { ...prev, demonBluffRoleIds: picks };
    });
  };

  const handleDistributeRoles = () => {
    setState((prev) => {
      const nonTravellers = prev.players.filter((p) => !p.isTraveller);
      if (nonTravellers.length !== prev.selectedRoleIds.length) return prev;

      const bag = [...prev.selectedRoleIds];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }

      let bagIdx = 0;
      const assignedPlayers: PlayerSeat[] = prev.players.map((p) => {
        if (p.isTraveller) {
          return { ...p, alive: true, ghostVoteAvailable: true, reminders: [] };
        }
        const drawnRoleId = bag[bagIdx++];
        const roleDef = rolesMap[drawnRoleId];
        const isDrunk = drawnRoleId === 'drunk';
        const perceivedId = isDrunk
          ? prev.drunkDisguiseRoleId ?? 'washerwoman'
          : drawnRoleId;
        const alignment: Alignment = roleDef
          ? TEAM_LABELS_FR[roleDef.team].defaultAlignment
          : 'good';

        const initialReminders = isDrunk
          ? [
              {
                id: uid('rem'),
                sourceRoleId: 'drunk',
                label: 'Est l’Ivrogne',
                kind: 'drunk' as const,
              },
            ]
          : [];

        return {
          ...p,
          trueRoleId: drawnRoleId,
          perceivedRoleId: perceivedId,
          alignment,
          alive: true,
          ghostVoteAvailable: true,
          reminders: initialReminders,
        };
      });

      // Si la Voyante (fortuneteller) est en jeu, placer automatiquement le jeton "Leurre" sur un joueur bon au hasard (modifiable à tout moment)
      const hasFortuneTeller = assignedPlayers.some(
        (p) => p.trueRoleId === 'fortuneteller'
      );
      if (hasFortuneTeller) {
        const goodCandidates = assignedPlayers.filter((p) => p.alignment === 'good');
        if (goodCandidates.length > 0) {
          const redHerring =
            goodCandidates[Math.floor(Math.random() * goodCandidates.length)];
          for (const p of assignedPlayers) {
            if (p.id === redHerring.id) {
              p.reminders = [
                ...p.reminders,
                {
                  id: uid('rem'),
                  sourceRoleId: 'fortuneteller',
                  label: 'Leurre',
                  kind: 'info',
                },
              ];
            }
          }
        }
      }

      return {
        ...prev,
        players: assignedPlayers,
        rolesDistributed: true,
        playerNightCards: {},
        winner: null,
        publicLog: appendLog(prev.publicLog, {
          dayNumber: prev.dayNumber,
          phase: prev.phase,
          text: 'Les rôles secrets ont été distribués à tous les joueurs.',
          type: 'phase',
        }),
      };
    });
  };

  const handleStartFirstNight = () => {
    setState((prev) => {
      const prevTimer = prev.dayTimer ?? createDefaultDayTimer();
      return {
        ...prev,
        phase: 'firstNight',
        dayNumber: 1,
        completedNightSteps: [],
        pendingNightDeathIds: [],
        impNightVictimId: null,
        dayTrack: createEmptyDayTrack(),
        dayTimer: createDefaultDayTimer(
          prevTimer.durationSeconds,
          prevTimer.visibleToPlayers
        ),
        publicLog: appendLog(prev.publicLog, {
          dayNumber: 1,
          phase: 'firstNight',
          text: 'La Première Nuit tombe sur Ravenswood Bluff. Tous les joueurs ferment les yeux.',
          type: 'phase',
        }),
      };
    });
    setActiveTab('night');
  };

  const handleStartDay = () => {
    setState((prev) => {
      const deadNames = prev.pendingNightDeathIds
        .map((id) => prev.players.find((p) => p.id === id)?.name)
        .filter(Boolean);

      const announcement =
        deadNames.length === 0
          ? `Aube du Jour ${prev.dayNumber} : Personne n’est mort cette nuit.`
          : `Aube du Jour ${prev.dayNumber} : ${deadNames.join(', ')} ${
              deadNames.length > 1 ? 'sont morts' : 'est mort(e)'
            } cette nuit.`;

      // À l'aube, retirer le jeton EN SÉCURITÉ du Moine ainsi que le jeton MORT AUJOURD'HUI de la veille
      const cleanedPlayers = prev.players.map((p) => ({
        ...p,
        reminders: p.reminders.filter(
          (r) => r.sourceRoleId !== 'monk' && r.sourceRoleId !== 'undertaker'
        ),
      }));

      return {
        ...prev,
        phase: 'day',
        players: cleanedPlayers,
        pendingNightDeathIds: [],
        impNightVictimId: null,
        dayTrack: createEmptyDayTrack(),
        publicLog: appendLog(prev.publicLog, {
          dayNumber: prev.dayNumber,
          phase: 'day',
          text: announcement,
          type: deadNames.length > 0 ? 'death' : 'phase',
        }),
      };
    });
    setActiveTab('grimoire');
  };

  const handleStartNextNight = () => {
    setState((prev) => {
      const nextDayNum = prev.dayNumber + 1;
      const prevTimer = prev.dayTimer ?? createDefaultDayTimer();
      // Au crépuscule, l'empoisonnement de la veille prend fin (almanach p. 16)
      const cleanedPlayers = prev.players.map((p) => ({
        ...p,
        reminders: p.reminders.filter(
          (r) => r.sourceRoleId !== 'poisoner' && !(r.sourceRoleId === 'imp' && r.label === 'Mort')
        ),
      }));

      return {
        ...prev,
        phase: 'otherNight',
        dayNumber: nextDayNum,
        players: cleanedPlayers,
        completedNightSteps: [],
        pendingNightDeathIds: [],
        impNightVictimId: null,
        dayTimer: createDefaultDayTimer(
          prevTimer.durationSeconds,
          prevTimer.visibleToPlayers
        ),
        publicLog: appendLog(prev.publicLog, {
          dayNumber: nextDayNum,
          phase: 'otherNight',
          text: `La Nuit ${nextDayNum} tombe. Tous les joueurs ferment les yeux.`,
          type: 'phase',
        }),
      };
    });
    setActiveTab('night');
  };

  // ==================== CONTRÔLES DU MINUTEUR DE JOURNÉE ====================

  const handleTimerStartOrResume = () => {
    setState((prev) => {
      const now = Date.now();
      const cur = prev.dayTimer ?? createDefaultDayTimer();
      if (cur.status === 'paused' && cur.remainingMs > 0) {
        return {
          ...prev,
          dayTimer: {
            ...cur,
            status: 'running',
            endsAtHostMs: now + cur.remainingMs,
          },
        };
      }
      const fullMs = cur.durationSeconds * 1000;
      return {
        ...prev,
        dayTimer: {
          ...cur,
          status: 'running',
          remainingMs: fullMs,
          endsAtHostMs: now + fullMs,
        },
      };
    });
  };

  const handleTimerPause = () => {
    setState((prev) => {
      const now = Date.now();
      const cur = prev.dayTimer ?? createDefaultDayTimer();
      if (cur.status !== 'running') return prev;
      const rem = Math.max(0, (cur.endsAtHostMs ?? now) - now);
      return {
        ...prev,
        dayTimer: {
          ...cur,
          status: 'paused',
          remainingMs: rem,
          endsAtHostMs: null,
        },
      };
    });
  };

  const handleTimerStop = () => {
    setState((prev) => {
      const cur = prev.dayTimer ?? createDefaultDayTimer();
      return {
        ...prev,
        dayTimer: {
          ...cur,
          status: 'stopped',
          remainingMs: cur.durationSeconds * 1000,
          endsAtHostMs: null,
        },
      };
    });
  };

  const handleTimerSetDuration = (newDurationSeconds: number) => {
    const clamped = Math.max(15, Math.min(3600, Math.round(newDurationSeconds)));
    setState((prev) => {
      const now = Date.now();
      const cur = prev.dayTimer ?? createDefaultDayTimer();
      const nextMs = clamped * 1000;
      if (cur.status === 'running') {
        return {
          ...prev,
          dayTimer: {
            ...cur,
            durationSeconds: clamped,
            remainingMs: nextMs,
            endsAtHostMs: now + nextMs,
          },
        };
      }
      return {
        ...prev,
        dayTimer: {
          ...cur,
          durationSeconds: clamped,
          remainingMs: nextMs,
          endsAtHostMs: null,
        },
      };
    });
  };

  const handleTimerAdjustSeconds = (deltaSeconds: number) => {
    setState((prev) => {
      const now = Date.now();
      const cur = prev.dayTimer ?? createDefaultDayTimer();
      if (cur.status === 'stopped') {
        const nextDur = Math.max(15, Math.min(3600, cur.durationSeconds + deltaSeconds));
        return {
          ...prev,
          dayTimer: {
            ...cur,
            durationSeconds: nextDur,
            remainingMs: nextDur * 1000,
            endsAtHostMs: null,
          },
        };
      }
      if (cur.status === 'running') {
        const curRem = Math.max(0, (cur.endsAtHostMs ?? now) - now);
        const nextRem = Math.max(0, Math.min(3600 * 1000, curRem + deltaSeconds * 1000));
        const nextDur = Math.max(cur.durationSeconds, Math.ceil(nextRem / 1000));
        return {
          ...prev,
          dayTimer: {
            ...cur,
            durationSeconds: nextDur,
            remainingMs: nextRem,
            endsAtHostMs: now + nextRem,
          },
        };
      }
      // status === 'paused'
      const nextRem = Math.max(0, Math.min(3600 * 1000, cur.remainingMs + deltaSeconds * 1000));
      const nextDur = Math.max(cur.durationSeconds, Math.ceil(nextRem / 1000));
      return {
        ...prev,
        dayTimer: {
          ...cur,
          durationSeconds: nextDur,
          remainingMs: nextRem,
          endsAtHostMs: null,
        },
      };
    });
  };

  const handleTimerToggleVisibility = () => {
    setState((prev) => {
      const cur = prev.dayTimer ?? createDefaultDayTimer();
      return {
        ...prev,
        dayTimer: {
          ...cur,
          visibleToPlayers: !cur.visibleToPlayers,
        },
      };
    });
  };

  /**
   * Gère la cible unique nocturne du Diablotin :
   * - cliquer sur une nouvelle cible annule automatiquement l'éventuelle cible précédente (missclick)
   * - passer `null` décoche et ressuscite la cible actuelle du Diablotin
   */
  const handleSelectImpNightVictim = (victimId: string | null) => {
    setState((prev) => {
      const prevVictimId = prev.impNightVictimId ?? null;
      if (prevVictimId === victimId) return prev;

      let nextPending = prev.pendingNightDeathIds.filter((id) => id !== prevVictimId);
      if (victimId && !nextPending.includes(victimId)) {
        nextPending = [...nextPending, victimId];
      }

      const nextPlayers = prev.players.map((p) => {
        // Nettoyer la victime précédente du Diablotin (si elle change ou est décochée)
        let reminders = p.reminders.filter(
          (r) => !(r.sourceRoleId === 'imp' && r.label === 'Mort')
        );
        let alive = p.alive;
        let ghostVoteAvailable = p.ghostVoteAvailable;

        if (p.id === prevVictimId) {
          alive = true;
          ghostVoteAvailable = true;
        }

        if (victimId && p.id === victimId) {
          alive = false;
          ghostVoteAvailable = true;
          reminders = [
            ...reminders,
            {
              id: uid('rem'),
              sourceRoleId: 'imp',
              label: 'Mort',
              kind: 'dead' as const,
            },
          ];
        }

        return {
          ...p,
          alive,
          ghostVoteAvailable,
          reminders,
        };
      });

      return {
        ...prev,
        players: nextPlayers,
        pendingNightDeathIds: nextPending,
        impNightVictimId: victimId,
      };
    });
  };

  /**
   * Permet de renseigner ou corriger silencieusement depuis la Feuille de Nuit
   * quel joueur a été exécuté durant la journée écoulée (pour le Fossoyeur).
   */
  const handleSetExecutedTodaySilent = (playerId: string | null) => {
    setState((prev) => {
      const updatedPlayers = prev.players.map((p) => {
        const filteredRem = p.reminders.filter((r) => r.sourceRoleId !== 'undertaker');
        if (playerId && p.id === playerId) {
          return {
            ...p,
            reminders: [
              ...filteredRem,
              {
                id: uid('rem'),
                sourceRoleId: 'undertaker',
                label: 'Mort aujourd’hui',
                kind: 'dead' as const,
              },
            ],
          };
        }
        return { ...p, reminders: filteredRem };
      });

      return {
        ...prev,
        players: updatedPlayers,
        dayTrack: {
          ...prev.dayTrack,
          executedTodayPlayerId: playerId,
        },
      };
    });
  };

  const handleSetAliveState = (
    playerId: string,
    action: 'kill_night' | 'execute_day' | 'kill_ability' | 'revive'
  ) => {
    setState((prev) => {
      const target = prev.players.find((p) => p.id === playerId);
      if (!target) return prev;

      if (action === 'revive') {
        return {
          ...prev,
          players: prev.players.map((p) =>
            p.id === playerId
              ? {
                  ...p,
                  alive: true,
                  ghostVoteAvailable: true,
                  reminders: p.reminders.filter(
                    (r) => !(r.sourceRoleId === 'imp' && r.label === 'Mort')
                  ),
                }
              : p
          ),
          pendingNightDeathIds: prev.pendingNightDeathIds.filter((id) => id !== playerId),
          impNightVictimId:
            prev.impNightVictimId === playerId ? null : prev.impNightVictimId,
        };
      }

      if (action === 'kill_night') {
        const alreadyPending = prev.pendingNightDeathIds.includes(playerId);
        return {
          ...prev,
          players: prev.players.map((p) =>
            p.id === playerId
              ? {
                  ...p,
                  alive: false,
                  ghostVoteAvailable: true,
                }
              : p
          ),
          pendingNightDeathIds: alreadyPending
            ? prev.pendingNightDeathIds
            : [...prev.pendingNightDeathIds, playerId],
        };
      }

      if (action === 'execute_day') {
        // Poser automatiquement "Mort aujourd'hui" pour le Fossoyeur
        const updatedPlayers = prev.players.map((p) => {
          const filteredRem = p.reminders.filter(
            (r) => r.sourceRoleId !== 'undertaker'
          );
          if (p.id === playerId) {
            return {
              ...p,
              alive: false,
              ghostVoteAvailable: true,
              reminders: [
                ...filteredRem,
                {
                  id: uid('rem'),
                  sourceRoleId: 'undertaker',
                  label: 'Mort aujourd’hui',
                  kind: 'dead' as const,
                },
              ],
            };
          }
          return { ...p, reminders: filteredRem };
        });

        return {
          ...prev,
          players: updatedPlayers,
          dayTrack: {
            ...prev.dayTrack,
            executedTodayPlayerId: playerId,
            aboutToDiePlayerId: null,
            activeNomination: null,
          },
          publicLog: appendLog(prev.publicLog, {
            dayNumber: prev.dayNumber,
            phase: prev.phase,
            text: `Exécution sur la Place du Village : ${target.name} a été exécuté(e) et meurt.`,
            type: 'execution',
          }),
        };
      }

      return {
        ...prev,
        players: prev.players.map((p) =>
          p.id === playerId ? { ...p, alive: false, ghostVoteAvailable: true } : p
        ),
        publicLog: appendLog(prev.publicLog, {
          dayNumber: prev.dayNumber,
          phase: prev.phase,
          text: `${target.name} est mort(e).`,
          type: 'death',
        }),
      };
    });
  };

  const handleAddReminder = (params: {
    playerId: string;
    sourceRoleId: string;
    label: string;
    uniquePerGame?: boolean;
  }) => {
    setState((prev) => {
      const kind = classifyReminderKind(params.sourceRoleId, params.label);
      return {
        ...prev,
        players: prev.players.map((p) => {
          const baseReminders = params.uniquePerGame
            ? p.reminders.filter(
                (r) =>
                  !(
                    r.sourceRoleId === params.sourceRoleId &&
                    r.label === params.label
                  )
              )
            : p.reminders;

          if (p.id !== params.playerId) return { ...p, reminders: baseReminders };
          return {
            ...p,
            reminders: [
              ...baseReminders,
              {
                id: uid('rem'),
                sourceRoleId: params.sourceRoleId,
                label: params.label,
                kind,
              },
            ],
          };
        }),
      };
    });
  };

  const handleRemoveReminder = (playerId: string, reminderId: string) => {
    setState((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === playerId
          ? { ...p, reminders: p.reminders.filter((r) => r.id !== reminderId) }
          : p
      ),
    }));
  };

  const handleClearRoleReminders = (sourceRoleId: string) => {
    setState((prev) => ({
      ...prev,
      players: prev.players.map((p) => ({
        ...p,
        reminders: p.reminders.filter((r) => r.sourceRoleId !== sourceRoleId),
      })),
    }));
  };

  const handleChangePlayerRole = (params: {
    playerId: string;
    newTrueRoleId: string;
    newPerceivedRoleId?: string;
    newAlignment?: Alignment;
    notifyPlayer: boolean;
  }) => {
    setState((prev) => ({
      ...prev,
      players: prev.players.map((p) => {
        if (p.id !== params.playerId) return p;
        return {
          ...p,
          trueRoleId: params.newTrueRoleId,
          perceivedRoleId: params.notifyPlayer
            ? params.newPerceivedRoleId ?? params.newTrueRoleId
            : p.perceivedRoleId,
          alignment: params.newAlignment ?? p.alignment,
        };
      }),
    }));
  };

  // Nominations & Votes
  const handleOpenNomination = (nominatorId: string, nomineeId: string) => {
    setState((prev) => {
      const nominator = prev.players.find((p) => p.id === nominatorId);
      const nominee = prev.players.find((p) => p.id === nomineeId);
      if (!nominator || !nominee) return prev;
      return {
        ...prev,
        dayTrack: {
          ...prev.dayTrack,
          nominatorsUsed: [...new Set([...prev.dayTrack.nominatorsUsed, nominatorId])],
          nomineesUsed: [...new Set([...prev.dayTrack.nomineesUsed, nomineeId])],
          activeNomination: {
            nominatorId,
            nomineeId,
            votesFor: [],
            isOpen: true,
          },
        },
        publicLog: appendLog(prev.publicLog, {
          dayNumber: prev.dayNumber,
          phase: prev.phase,
          text: `${nominator.name} nomine ${nominee.name} pour exécution.`,
          type: 'nomination',
        }),
      };
    });
  };

  const handleToggleNominationVote = (voterId: string) => {
    setState((prev) => {
      const nom = prev.dayTrack.activeNomination;
      if (!nom) return prev;
      const exists = nom.votesFor.includes(voterId);
      return {
        ...prev,
        dayTrack: {
          ...prev.dayTrack,
          activeNomination: {
            ...nom,
            votesFor: exists
              ? nom.votesFor.filter((id) => id !== voterId)
              : [...nom.votesFor, voterId],
          },
        },
      };
    });
  };

  const handleResolveNomination = () => {
    setState((prev) => {
      const nom = prev.dayTrack.activeNomination;
      if (!nom) return prev;
      const insights = computeGrimoireInsights(prev);
      const count = nom.votesFor.length;
      const nominee = prev.players.find((p) => p.id === nom.nomineeId);

      // Consommer le jeton de vote fantôme des morts ayant voté pour
      const updatedPlayers = prev.players.map((p) => {
        if (!p.alive && nom.votesFor.includes(p.id)) {
          return { ...p, ghostVoteAvailable: false };
        }
        // Si l'Immaculée a été nominée, marquer sa capacité comme consommée
        if (
          p.id === nom.nomineeId &&
          p.trueRoleId === 'virgin' &&
          !p.reminders.some((r) => r.label.toLowerCase().includes('sans capacité'))
        ) {
          return {
            ...p,
            reminders: [
              ...p.reminders,
              {
                id: uid('rem'),
                sourceRoleId: 'virgin',
                label: 'Sans capacité',
                kind: 'no_ability' as const,
              },
            ],
          };
        }
        return p;
      });

      let nextAboutToDie = prev.dayTrack.aboutToDiePlayerId;
      let nextHighest = prev.dayTrack.highestVoteCount;
      let nextTied = prev.dayTrack.isTied;
      let logResult = `${nominee?.name ?? 'Le nominé'} obtient ${count} voix (majorité : ${
        insights.voteMajorityThreshold
      }).`;

      if (count >= insights.voteMajorityThreshold) {
        if (count > prev.dayTrack.highestVoteCount) {
          nextAboutToDie = nom.nomineeId;
          nextHighest = count;
          nextTied = false;
          logResult += ` ${nominee?.name} est désormais sur la sellette !`;
        } else if (count === prev.dayTrack.highestVoteCount && count > 0) {
          nextAboutToDie = null;
          nextTied = true;
          logResult += ` Égalité à ${count} voix : plus personne n’est sur la sellette !`;
        }
      }

      return {
        ...prev,
        players: updatedPlayers,
        dayTrack: {
          ...prev.dayTrack,
          aboutToDiePlayerId: nextAboutToDie,
          highestVoteCount: nextHighest,
          isTied: nextTied,
          activeNomination: null,
        },
        publicLog: appendLog(prev.publicLog, {
          dayNumber: prev.dayNumber,
          phase: prev.phase,
          text: logResult,
          type: 'nomination',
        }),
      };
    });
  };

  const handleSendStorytellerMessage = (threadPlayerId: string, text: string) => {
    setState((prev) => {
      const chatMsg = createChatMessage({
        threadPlayerId,
        sender: 'storyteller',
        senderName: 'Conteur',
        text,
      });
      return {
        ...prev,
        messages: [...prev.messages, chatMsg],
        publicLog:
          threadPlayerId === 'all'
            ? appendLog(prev.publicLog, {
                dayNumber: prev.dayNumber,
                phase: prev.phase,
                text: `Conteur : ${text}`,
                type: 'announcement',
              })
            : prev.publicLog,
      };
    });
  };

  const handleSendNightCard = (playerId: string, card: NightInfoCardPayload) => {
    setState((prev) => ({
      ...prev,
      playerNightCards: {
        ...prev.playerNightCards,
        [playerId]: [...(prev.playerNightCards[playerId] ?? []), card],
      },
    }));
  };

  const handleDeclareVictory = (team: Alignment, reason: string) => {
    setState((prev) => {
      const prevTimer = prev.dayTimer ?? createDefaultDayTimer();
      return {
        ...prev,
        phase: 'ended',
        winner: { team, reason },
        dayTimer: createDefaultDayTimer(
          prevTimer.durationSeconds,
          prevTimer.visibleToPlayers
        ),
        publicLog: appendLog(prev.publicLog, {
          dayNumber: prev.dayNumber,
          phase: 'ended',
          text: `FIN DE PARTIE — Victoire de l’équipe du ${
            team === 'good' ? 'Bien' : 'Mal'
          } ! (${reason})`,
          type: 'victory',
        }),
      };
    });
  };

  const handleResetToLobby = () => {
    setState((prev) => {
      const prevTimer = prev.dayTimer ?? createDefaultDayTimer();
      return {
        ...prev,
        phase: 'lobby',
        dayNumber: 0,
        rolesDistributed: false,
        completedNightSteps: [],
        pendingNightDeathIds: [],
        impNightVictimId: null,
        dayTrack: createEmptyDayTrack(),
        dayTimer: createDefaultDayTimer(
          prevTimer.durationSeconds,
          prevTimer.visibleToPlayers
        ),
        playerNightCards: {},
        winner: null,
        players: prev.players
          .filter((p) => !(p.isTraveller && p.isLocalOnly))
          .map((p, idx) => ({
            ...p,
            seatIndex: idx,
            isTraveller: false,
            trueRoleId: null,
            perceivedRoleId: null,
            alignment: 'good',
            alive: true,
            ghostVoteAvailable: true,
            reminders: [],
            storytellerNote: '',
          })),
        publicLog: appendLog(prev.publicLog, {
          dayNumber: 0,
          phase: 'lobby',
          text: 'Partie réinitialisée par le Conteur : les rôles et l’état de la manche ont été retirés.',
          type: 'phase',
        }),
      };
    });
    setActiveTab('setup');
  };

  const inspectedPlayer = inspectedPlayerId
    ? state.players.find((p) => p.id === inspectedPlayerId) ?? null
    : null;

  return (
    <div className="min-h-dvh flex flex-col bg-[#0d0914] text-[#f2eadf]">
      {/* Barre supérieure mobile Conteur */}
      <header className="sticky top-0 z-30 bg-[#140e21]/95 backdrop-blur-md border-b border-amber-500/25 px-3.5 py-2.5 pt-safe flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              connectionStatus === 'online'
                ? 'bg-emerald-400'
                : connectionStatus === 'connecting' || connectionStatus === 'reconnecting'
                ? 'bg-amber-400 animate-pulse'
                : 'bg-red-400'
            }`}
          />
          <div className="truncate">
            <span className="font-serif-gothic font-bold text-sm text-amber-200">
              Conteur
            </span>
            <span className="mx-1.5 text-stone-600">•</span>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="font-mono font-black text-xs text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30 inline-flex items-center gap-1"
            >
              {state.roomCode}
              <QrCode className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-stone-500 select-none">
            v{APP_VERSION}
          </span>
          <button
            type="button"
            onClick={onExitToMenu}
            className="p-1.5 rounded-xl text-stone-400 hover:text-white hover:bg-white/10 text-xs flex items-center gap-1"
            title="Retour à l'accueil (la partie reste sauvegardée)"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Contenu principal */}
      <main className="flex-1 max-w-xl w-full mx-auto px-3.5 pt-3.5 pb-20">
        {activeTab === 'setup' && (
          <StorytellerSetupTab
            state={state}
            scenario={scenario}
            onChangeScenario={(sid) =>
              setState((prev) => ({
                ...prev,
                scenarioId: sid,
                selectedRoleIds: [],
                drunkDisguiseRoleId: null,
                demonBluffRoleIds: [],
                rolesDistributed: false,
              }))
            }
            onOpenQr={() => setShowQrModal(true)}
            onMoveSeat={handleMoveSeat}
            onRemovePlayer={handleRemovePlayer}
            onAddLocalPlayer={handleAddLocalPlayer}
            onAddTraveller={handleAddTraveller}
            onToggleRole={handleToggleRole}
            onAutoSelectRoles={handleAutoSelectRoles}
            onApplyPreset={handleApplyPreset}
            onSetDrunkDisguise={(rid) =>
              setState((prev) => ({ ...prev, drunkDisguiseRoleId: rid }))
            }
            onToggleDemonBluff={(rid) =>
              setState((prev) => ({
                ...prev,
                demonBluffRoleIds: prev.demonBluffRoleIds.includes(rid)
                  ? prev.demonBluffRoleIds.filter((x) => x !== rid)
                  : [...prev.demonBluffRoleIds, rid].slice(-3),
              }))
            }
            onAutoPickBluffs={handleAutoPickBluffs}
            onDistributeRoles={handleDistributeRoles}
            onStartFirstNight={handleStartFirstNight}
            onResetGame={handleResetToLobby}
          />
        )}

        {activeTab === 'grimoire' && (
          <GrimoireCircleView
            state={state}
            scenario={scenario}
            unreadByPlayer={unreadByPlayer}
            onSelectPlayer={(p) => setInspectedPlayerId(p.id)}
            onStartDay={handleStartDay}
            onStartNextNight={handleStartNextNight}
            onStartFirstNight={handleStartFirstNight}
            onOpenNominationModal={() => setShowNominationModal(true)}
            onOpenInfoComposer={() =>
              setInfoComposerTarget({ open: true, playerId: null })
            }
            onOpenVictoryModal={() => setShowVictoryModal(true)}
            onTimerStartOrResume={handleTimerStartOrResume}
            onTimerPause={handleTimerPause}
            onTimerStop={handleTimerStop}
            onTimerSetDuration={handleTimerSetDuration}
            onTimerAdjustSeconds={handleTimerAdjustSeconds}
            onTimerToggleVisibility={handleTimerToggleVisibility}
          />
        )}

        {activeTab === 'night' && (
          <NightSheetView
            state={state}
            scenario={scenario}
            onToggleStepDone={(key) =>
              setState((prev) => ({
                ...prev,
                completedNightSteps: prev.completedNightSteps.includes(key)
                  ? prev.completedNightSteps.filter((k) => k !== key)
                  : [...prev.completedNightSteps, key],
              }))
            }
            onPlaceUniqueReminder={({ targetPlayerId, sourceRoleId, label }) =>
              handleAddReminder({
                playerId: targetPlayerId,
                sourceRoleId,
                label,
                uniquePerGame: true,
              })
            }
            onClearRoleReminders={handleClearRoleReminders}
            onSelectImpNightVictim={handleSelectImpNightVictim}
            onSetExecutedToday={handleSetExecutedTodaySilent}
            onShowFullscreenCard={(card) => setFullscreenCard(card)}
            onSendNightCard={handleSendNightCard}
            onOpenCustomInfoForPlayer={(pid, title) =>
              setInfoComposerTarget({ open: true, playerId: pid, title })
            }
            onStartDay={handleStartDay}
          />
        )}

        {activeTab === 'chat' && (
          <StorytellerChatTab
            state={state}
            scenario={scenario}
            activeThreadId={activeChatThreadId}
            onSelectThread={setActiveChatThreadId}
            onSendMessage={handleSendStorytellerMessage}
            unreadByPlayer={unreadByPlayer}
          />
        )}

        {activeTab === 'rules' && (
          <RulesReferenceView
            scenario={scenario}
            currentNonTravellerCount={state.players.filter((p) => !p.isTraveller).length}
          />
        )}
      </main>

      {/* Barre de navigation basse Mobile Conteur */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#140e21]/95 backdrop-blur-md border-t border-amber-500/25 pb-safe">
        <div className="max-w-xl mx-auto grid grid-cols-5">
          {(
            [
              { id: 'setup', label: 'Salon', icon: Users },
              { id: 'grimoire', label: 'Grimoire', icon: BookMarked },
              { id: 'night', label: 'Nuit', icon: Moon },
              { id: 'chat', label: 'Messages', icon: MessageSquare, badge: totalUnread },
              { id: 'rules', label: 'Règles', icon: BookOpen },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-2.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition ${
                  active ? 'text-amber-300' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {'badge' in item && (item.badge ?? 0) > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-black text-[9px] font-black flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modales */}
      {showQrModal && (
        <QrJoinModal
          roomCode={state.roomCode}
          connectionStatus={connectionStatus}
          statusDetail={statusDetail}
          onClose={() => setShowQrModal(false)}
        />
      )}

      {inspectedPlayer && (
        <PlayerInspectorModal
          player={inspectedPlayer}
          state={state}
          scenario={scenario}
          onClose={() => setInspectedPlayerId(null)}
          onSetAliveState={handleSetAliveState}
          onToggleGhostVote={(pid) =>
            setState((prev) => ({
              ...prev,
              players: prev.players.map((p) =>
                p.id === pid
                  ? { ...p, ghostVoteAvailable: !p.ghostVoteAvailable }
                  : p
              ),
            }))
          }
          onToggleAlignment={(pid) =>
            setState((prev) => ({
              ...prev,
              players: prev.players.map((p) =>
                p.id === pid
                  ? { ...p, alignment: p.alignment === 'good' ? 'evil' : 'good' }
                  : p
              ),
            }))
          }
          onAddReminder={handleAddReminder}
          onRemoveReminder={handleRemoveReminder}
          onChangePlayerRole={handleChangePlayerRole}
          onUpdateNote={(pid, note) =>
            setState((prev) => ({
              ...prev,
              players: prev.players.map((p) =>
                p.id === pid ? { ...p, storytellerNote: note } : p
              ),
            }))
          }
          onOpenChatWithPlayer={(pid) => {
            setActiveChatThreadId(pid);
            setActiveTab('chat');
          }}
          onOpenInfoCardForPlayer={(pid) =>
            setInfoComposerTarget({ open: true, playerId: pid })
          }
        />
      )}

      {showNominationModal && (
        <NominationModal
          state={state}
          scenario={scenario}
          onOpenNomination={handleOpenNomination}
          onToggleVote={handleToggleNominationVote}
          onResolveNomination={handleResolveNomination}
          onCancelNomination={() =>
            setState((prev) => ({
              ...prev,
              dayTrack: { ...prev.dayTrack, activeNomination: null },
            }))
          }
          onExecutePlayer={(pid) => handleSetAliveState(pid, 'execute_day')}
          onClose={() => setShowNominationModal(false)}
        />
      )}

      {showVictoryModal && (
        <VictoryModal
          state={state}
          onDeclareVictory={handleDeclareVictory}
          onResetToLobby={handleResetToLobby}
          onClose={() => setShowVictoryModal(false)}
        />
      )}

      {infoComposerTarget.open && (
        <InfoCardComposerModal
          state={state}
          scenario={scenario}
          initialRecipientId={infoComposerTarget.playerId}
          initialTitle={infoComposerTarget.title}
          onShowFullscreen={(card) => {
            setInfoComposerTarget({ open: false, playerId: null });
            setFullscreenCard(card);
          }}
          onSendToPlayer={handleSendNightCard}
          onClose={() => setInfoComposerTarget({ open: false, playerId: null })}
        />
      )}

      {fullscreenCard && (
        <FullscreenInfoCardModal
          card={fullscreenCard}
          scenario={scenario}
          onClose={() => setFullscreenCard(null)}
        />
      )}
    </div>
  );
};
