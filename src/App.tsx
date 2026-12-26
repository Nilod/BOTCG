import React, { useMemo, useState } from 'react';
import { HostGameState } from './types/game';
import { createInitialHostState, uid } from './state/gameEngine';
import { LandingScreen } from './components/LandingScreen';
import { StorytellerApp } from './components/StorytellerApp';
import { PlayerApp } from './components/PlayerApp';

const HOST_STORAGE_KEY = 'botc_host_state_v1';
const PLAYER_SESSION_KEY = 'botc_last_player_session_v1';
const TAB_PLAYER_KEY = 'botc_tab_player_session_v1';

interface PlayerSession {
  roomCode: string;
  playerName: string;
  playerId: string;
}

function loadSavedHost(): HostGameState | null {
  try {
    const raw = localStorage.getItem(HOST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HostGameState;
    if (parsed && parsed.roomCode && Array.isArray(parsed.players)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function loadSavedPlayer(): PlayerSession | null {
  try {
    const tabRaw = sessionStorage.getItem(TAB_PLAYER_KEY);
    if (tabRaw) return JSON.parse(tabRaw) as PlayerSession;
    const raw = localStorage.getItem(PLAYER_SESSION_KEY);
    if (raw) return JSON.parse(raw) as PlayerSession;
  } catch {
    // ignore
  }
  return null;
}

export const App: React.FC = () => {
  const initialJoinParam = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('join') ?? '').trim().toUpperCase();
  }, []);

  const [savedHost, setSavedHost] = useState<HostGameState | null>(() => loadSavedHost());
  const [savedPlayer, setSavedPlayer] = useState<PlayerSession | null>(() =>
    loadSavedPlayer()
  );

  const [activeSession, setActiveSession] = useState<
    | { role: 'landing' }
    | { role: 'storyteller'; initialState: HostGameState }
    | { role: 'player'; session: PlayerSession }
  >({ role: 'landing' });

  const clearUrlJoinParam = () => {
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const handleCreateNewHost = () => {
    clearUrlJoinParam();
    const fresh = createInitialHostState();
    try {
      localStorage.setItem(HOST_STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    setSavedHost(fresh);
    setActiveSession({ role: 'storyteller', initialState: fresh });
  };

  const handleResumeHost = () => {
    const latest = loadSavedHost() ?? savedHost;
    if (!latest) {
      handleCreateNewHost();
      return;
    }
    clearUrlJoinParam();
    setActiveSession({ role: 'storyteller', initialState: latest });
  };

  const handleJoinAsPlayer = (roomCode: string, playerName: string) => {
    clearUrlJoinParam();
    // Réutiliser l'identifiant du joueur si c'est le même salon et le même prénom sur cet onglet/appareil
    const existingTab = (() => {
      try {
        const r = sessionStorage.getItem(TAB_PLAYER_KEY);
        return r ? (JSON.parse(r) as PlayerSession) : null;
      } catch {
        return null;
      }
    })();

    let playerId: string;
    if (
      existingTab &&
      existingTab.roomCode === roomCode &&
      existingTab.playerName.toLowerCase() === playerName.toLowerCase()
    ) {
      playerId = existingTab.playerId;
    } else if (
      !existingTab &&
      savedPlayer &&
      savedPlayer.roomCode === roomCode &&
      savedPlayer.playerName.toLowerCase() === playerName.toLowerCase()
    ) {
      playerId = savedPlayer.playerId;
    } else {
      playerId = uid('player');
    }

    const session: PlayerSession = { roomCode, playerName, playerId };
    try {
      sessionStorage.setItem(TAB_PLAYER_KEY, JSON.stringify(session));
      localStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
    setSavedPlayer(session);
    setActiveSession({ role: 'player', session });
  };

  const handleResumePlayer = (session: PlayerSession) => {
    clearUrlJoinParam();
    try {
      sessionStorage.setItem(TAB_PLAYER_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
    setActiveSession({ role: 'player', session });
  };

  const handleExitToMenu = () => {
    setSavedHost(loadSavedHost());
    setSavedPlayer(loadSavedPlayer());
    setActiveSession({ role: 'landing' });
  };

  if (activeSession.role === 'storyteller') {
    return (
      <StorytellerApp
        initialState={activeSession.initialState}
        onExitToMenu={handleExitToMenu}
      />
    );
  }

  if (activeSession.role === 'player') {
    return (
      <PlayerApp
        roomCode={activeSession.session.roomCode}
        playerId={activeSession.session.playerId}
        playerName={activeSession.session.playerName}
        onExitToMenu={handleExitToMenu}
      />
    );
  }

  return (
    <LandingScreen
      initialJoinCode={initialJoinParam}
      savedHost={
        savedHost
          ? {
              roomCode: savedHost.roomCode,
              playerCount: savedHost.players.length,
              phase: savedHost.phase,
            }
          : null
      }
      savedPlayer={savedPlayer}
      onCreateHostGame={handleCreateNewHost}
      onResumeHostGame={handleResumeHost}
      onJoinGame={handleJoinAsPlayer}
      onResumePlayerGame={handleResumePlayer}
    />
  );
};
