import React, { useState } from 'react';
import { BookOpen, Crown, LogIn, RotateCcw, Users, Wifi, X } from 'lucide-react';
import { DEFAULT_SCENARIO_ID, getScenarioById } from '../scenarios/registry';
import { isAndroidHostWebView, isLocalOfflineServerMode } from '../services/localServerBridge';
import { APP_VERSION } from '../version';
import { RulesReferenceView } from './shared/RulesReferenceView';

interface SavedHostSummary {
  roomCode: string;
  playerCount: number;
  phase: string;
}

interface SavedPlayerSummary {
  roomCode: string;
  playerName: string;
  playerId: string;
}

interface LandingScreenProps {
  initialJoinCode?: string;
  savedHost: SavedHostSummary | null;
  savedPlayer: SavedPlayerSummary | null;
  onCreateHostGame: () => void;
  onResumeHostGame: () => void;
  onJoinGame: (roomCode: string, playerName: string) => void;
  onResumePlayerGame: (saved: SavedPlayerSummary) => void;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  initialJoinCode = '',
  savedHost,
  savedPlayer,
  onCreateHostGame,
  onResumeHostGame,
  onJoinGame,
  onResumePlayerGame,
}) => {
  const [mode, setMode] = useState<'menu' | 'join'>(
    initialJoinCode ? 'join' : 'menu'
  );
  const [roomCode, setRoomCode] = useState(initialJoinCode.toUpperCase());
  const [playerName, setPlayerName] = useState(savedPlayer?.playerName ?? '');
  const [showRulesModal, setShowRulesModal] = useState(false);

  const defaultScenario = getScenarioById(DEFAULT_SCENARIO_ID);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim() || !playerName.trim()) return;
    onJoinGame(roomCode.trim().toUpperCase(), playerName.trim());
  };

  return (
    <div className="min-h-dvh grimoire-velvet flex flex-col justify-between p-5 pt-safe pb-safe">
      <div className="max-w-md w-full mx-auto my-auto space-y-6">
        {/* Emblème & Titre */}
        <div className="text-center space-y-2.5 pt-4">
          <div className="w-24 h-24 mx-auto rounded-3xl bg-[#1a112b] border-2 border-amber-500/60 shadow-2xl flex items-center justify-center p-2">
            <img src="./app-icon.png" alt="Grimoire" className="w-full h-full object-contain" />
          </div>
          <h1 className="font-serif-gothic text-3xl font-black text-amber-200 tracking-wide">
            Blood on the Clocktower
          </h1>
          {isAndroidHostWebView() ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/90 border border-emerald-400/50 text-[11px] font-bold text-emerald-300">
              <Wifi className="w-3.5 h-3.5" />
              Hôte Android Hors-Ligne (Serveur Wi-Fi local actif)
            </div>
          ) : isLocalOfflineServerMode() ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/90 border border-emerald-400/50 text-[11px] font-bold text-emerald-300">
              <Wifi className="w-3.5 h-3.5" />
              Connecté au serveur Wi-Fi local du Conteur (Hors-Ligne)
            </div>
          ) : null}
          <p className="text-xs text-stone-300 max-w-xs mx-auto leading-relaxed">
            {isAndroidHostWebView() ? (
              <>
                Mode <strong className="text-emerald-300">100 % hors-ligne</strong> : activez votre
                partage de connexion Wi-Fi (sans données mobiles), créez la partie et faites scanner
                le QR code aux joueurs.
              </>
            ) : (
              <>
                Grimoire mobile sans boîte de jeu. Un téléphone héberge la partie en tant que{' '}
                <strong className="text-amber-300">Conteur</strong>, les autres joueurs rejoignent
                avec le code salon.
              </>
            )}
          </p>
        </div>

        {mode === 'menu' ? (
          <div className="space-y-3">
            {/* Reprendre une session en cours en 1 clic */}
            {savedHost && (
              <button
                type="button"
                onClick={onResumeHostGame}
                className="w-full p-3.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/60 flex items-center justify-between text-left transition"
              >
                <div className="flex items-center gap-3">
                  <RotateCcw className="w-5 h-5 text-amber-300 shrink-0" />
                  <div>
                    <div className="font-bold text-sm text-amber-200">
                      Reprendre mon Grimoire ({savedHost.roomCode})
                    </div>
                    <div className="text-[11px] text-stone-300">
                      Conteur • {savedHost.playerCount} joueur(s) enregistrés
                    </div>
                  </div>
                </div>
              </button>
            )}

            {savedPlayer && (
              <button
                type="button"
                onClick={() => onResumePlayerGame(savedPlayer)}
                className="w-full p-3.5 rounded-2xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 flex items-center justify-between text-left transition"
              >
                <div className="flex items-center gap-3">
                  <RotateCcw className="w-5 h-5 text-sky-300 shrink-0" />
                  <div>
                    <div className="font-bold text-sm text-sky-200">
                      Revenir dans le salon {savedPlayer.roomCode}
                    </div>
                    <div className="text-[11px] text-stone-300">
                      En tant que {savedPlayer.playerName}
                    </div>
                  </div>
                </div>
              </button>
            )}

            {/* Boutons principaux : Héberger (Conteur) ou Rejoindre (Joueur) */}
            <button
              type="button"
              onClick={onCreateHostGame}
              className="w-full p-4 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black shadow-xl flex items-center gap-3.5 text-left transition active:scale-[0.99]"
            >
              <div className="w-11 h-11 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                <Crown className="w-6 h-6" />
              </div>
              <div>
                <div className="font-serif-gothic font-black text-base">
                  Héberger une partie (Conteur)
                </div>
                <div className="text-xs font-medium opacity-85">
                  Choisir les rôles, distribuer le sac et gérer le Grimoire
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('join')}
              className="w-full p-4 rounded-2xl bg-[#1a1229] hover:bg-[#231836] border border-amber-500/35 text-stone-100 shadow-lg flex items-center gap-3.5 text-left transition active:scale-[0.99]"
            >
              <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0 text-amber-300">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <div className="font-serif-gothic font-bold text-base text-amber-200">
                  Rejoindre une partie (Joueur)
                </div>
                <div className="text-xs text-stone-400">
                  Entrer le code à 5 caractères affiché par le Conteur
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              className="w-full py-3 px-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-stone-300 flex items-center justify-center gap-2 transition"
            >
              <BookOpen className="w-4 h-4 text-amber-300" />
              Consulter les Règles & Rôles ({defaultScenario.name})
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleJoinSubmit}
            className="rounded-2xl bg-[#181126] border border-amber-500/40 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif-gothic font-bold text-base text-amber-200">
                Rejoindre la table
              </h2>
              <button
                type="button"
                onClick={() => setMode('menu')}
                className="text-xs text-stone-400 hover:text-white"
              >
                Retour
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-1">
                  Code de la partie
                </label>
                <input
                  type="text"
                  maxLength={8}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="Ex: K7M4P"
                  required
                  className="w-full px-4 py-3 rounded-xl bg-black/55 border border-amber-500/40 font-mono text-xl font-black tracking-[0.25em] uppercase text-amber-300 text-center placeholder:text-stone-600 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-1">
                  Votre prénom / pseudo
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Ex: Alice"
                  required
                  className="w-full px-4 py-3 rounded-xl bg-black/55 border border-white/15 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!roomCode.trim() || !playerName.trim()}
              className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
            >
              <LogIn className="w-4 h-4" />
              Rejoindre la partie
            </button>
          </form>
        )}
      </div>

      <footer className="text-center text-[10px] text-stone-500 pt-4">
        v{APP_VERSION} • Édition incluse : Trouble Brewing • Icônes officielles via Pocket
        Grimoire / The Pandemonium Institute
      </footer>

      {showRulesModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#140e21] border border-amber-500/40 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/35">
              <h3 className="font-serif-gothic font-bold text-sm text-amber-200">
                Fiche de rôles & Règles
              </h3>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1 text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto">
              <RulesReferenceView scenario={defaultScenario} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
