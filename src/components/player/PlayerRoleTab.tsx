import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Flame,
  HelpCircle,
  Moon,
  ShieldQuestion,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { NightInfoCardPayload, PlayerSyncedView } from '../../types/game';
import { ScenarioDefinition, TEAM_LABELS_FR } from '../../types/scenario';
import { getRoleIcon, getScenarioRolesMap } from '../../scenarios/registry';

interface PlayerRoleTabProps {
  view: PlayerSyncedView;
  scenario: ScenarioDefinition;
  onOpenNightCard: (card: NightInfoCardPayload) => void;
  onGoToChat: () => void;
}

export const PlayerRoleTab: React.FC<PlayerRoleTabProps> = ({
  view,
  scenario,
  onOpenNightCard,
  onGoToChat,
}) => {
  // Voile de confidentialité par défaut pour éviter qu'un voisin de canapé voie la couleur du jeton
  const [revealed, setRevealed] = useState(false);

  const rolesMap = getScenarioRolesMap(scenario);
  const myRole = view.me.roleId ? rolesMap[view.me.roleId] : undefined;
  const alignment = view.me.alignment;

  return (
    <div className="space-y-4 pb-8">
      {/* Bannière de Fin de Partie & Révélation du Grimoire */}
      {view.phase === 'ended' && view.winner && (
        <div
          className={`p-4 rounded-2xl border-2 space-y-3 shadow-2xl ${
            view.winner.team === 'good'
              ? 'bg-sky-950/85 border-sky-400 text-sky-100'
              : 'bg-red-950/85 border-red-500 text-red-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Trophy className="w-7 h-7 text-amber-300 shrink-0" />
            <div>
              <h2 className="font-serif-gothic text-lg font-black uppercase">
                Victoire de l’équipe du {view.winner.team === 'good' ? 'Bien' : 'Mal'} !
              </h2>
              <p className="text-xs opacity-90">{view.winner.reason}</p>
            </div>
          </div>

          {view.endGameGrimoireReveal && (
            <div className="pt-2 border-t border-white/15 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                Révélation complète du Grimoire :
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {view.endGameGrimoireReveal.map((entry) => {
                  const tr = entry.trueRoleId ? rolesMap[entry.trueRoleId] : undefined;
                  const pr =
                    entry.trueRoleId === 'drunk' && entry.perceivedRoleId
                      ? rolesMap[entry.perceivedRoleId]
                      : undefined;
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center gap-2 p-2 rounded-xl bg-black/40 border border-white/10 text-xs"
                    >
                      <div className="w-8 h-8 rounded-full token-parchment shrink-0 flex items-center justify-center">
                        {tr && (
                          <img
                            src={getRoleIcon(tr, entry.alignment)}
                            alt={tr.name}
                            className="w-6.5 h-6.5 object-contain"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-stone-100 truncate">
                          {entry.name} {!entry.alive && '💀'}
                        </div>
                        <div
                          className={`text-[11px] truncate ${
                            entry.alignment === 'evil' ? 'text-red-300' : 'text-sky-300'
                          }`}
                        >
                          {tr?.name ?? 'Sans rôle'}
                          {pr ? ` (croyait être ${pr.name})` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bandeau d'état de vie du joueur */}
      {!view.me.alive && (
        <div className="p-3 rounded-2xl bg-zinc-900/90 border border-violet-400/40 text-xs text-stone-200 space-y-1">
          <div className="font-bold text-violet-300 flex items-center justify-between">
            <span>💀 Vous êtes mort(e) — Identité toujours secrète</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                view.me.ghostVoteAvailable
                  ? 'bg-violet-600 text-white'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              Vote fantôme : {view.me.ghostVoteAvailable ? '1 restant' : 'Épuisé'}
            </span>
          </div>
          <p className="text-[11px] text-stone-400 leading-relaxed">
            Dans Blood on the Clocktower, la mort n’est pas la fin : ne révélez pas votre jeton,
            continuez à débattre et utilisez judicieusement votre ultime vote !
          </p>
        </div>
      )}

      {/* Carte de rôle secrète */}
      {!view.rolesDistributed || !myRole ? (
        <div className="rounded-3xl grimoire-velvet border border-amber-500/35 p-8 text-center space-y-3 shadow-xl">
          <div className="w-16 h-16 mx-auto rounded-full bg-amber-500/10 border border-amber-400/40 flex items-center justify-center">
            <Moon className="w-8 h-8 text-amber-300 animate-pulse" />
          </div>
          <h3 className="font-serif-gothic text-lg font-bold text-amber-200">
            Bienvenue à Ravenswood Bluff, {view.me.name}
          </h3>
          <p className="text-xs text-stone-300 leading-relaxed max-w-xs mx-auto">
            Vous êtes assis au <strong>siège #{view.me.seatIndex + 1}</strong>. Le Conteur prépare
            actuellement le sac de rôles… Votre personnage apparaîtra ici dès le tirage !
          </p>
        </div>
      ) : !revealed ? (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="w-full rounded-3xl grimoire-velvet border-2 border-amber-500/45 p-10 text-center space-y-4 shadow-2xl active:scale-[0.99] transition"
        >
          <div className="w-24 h-24 mx-auto rounded-full bg-black/50 border-2 border-amber-400/60 flex items-center justify-center shadow-inner">
            <Eye className="w-10 h-10 text-amber-300" />
          </div>
          <div className="space-y-1">
            <p className="font-serif-gothic text-lg font-bold text-amber-200">
              Rôle secret reçu
            </p>
            <p className="text-xs text-stone-400">
              Assurez-vous que personne ne regarde votre écran, puis touchez pour révéler votre
              personnage.
            </p>
          </div>
        </button>
      ) : (
        <div
          className={`rounded-3xl grimoire-velvet border-2 p-5 space-y-4 shadow-2xl relative ${
            alignment === 'evil' ? 'border-red-500/60' : 'border-sky-400/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] px-2.5 py-1 rounded-full font-extrabold uppercase tracking-wider border ${
                alignment === 'evil'
                  ? 'bg-red-950/90 border-red-500/60 text-red-200'
                  : 'bg-sky-950/90 border-sky-400/60 text-sky-200'
              }`}
            >
              {TEAM_LABELS_FR[myRole.team].singular} •{' '}
              {alignment === 'evil' ? 'Maléfique' : 'Bon'}
            </span>

            <button
              type="button"
              onClick={() => setRevealed(false)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-stone-200 flex items-center gap-1.5"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Cacher
            </button>
          </div>

          <div className="flex flex-col items-center text-center space-y-3 pt-1">
            <div
              className={`w-32 h-32 rounded-full token-parchment flex items-center justify-center shadow-2xl ${
                alignment === 'evil' ? 'ring-4 ring-red-500/80' : 'ring-4 ring-sky-400/80'
              }`}
            >
              <img
                src={getRoleIcon(myRole, alignment)}
                alt={myRole.name}
                className="w-26 h-26 object-contain"
              />
            </div>

            <div>
              <h2 className="font-serif-gothic text-2xl font-black text-stone-100">
                {myRole.name}
              </h2>
              <p className="mt-2 text-sm text-stone-100 font-medium leading-relaxed bg-black/40 p-3 rounded-2xl border border-white/10">
                {myRole.ability}
              </p>
            </div>

            {myRole.flavor && (
              <p className="text-xs italic text-amber-200/80 leading-relaxed px-2">
                {myRole.flavor}
              </p>
            )}
          </div>

          {myRole.almanacNotes && myRole.almanacNotes.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-black/35 border border-white/10 space-y-1.5 text-xs">
              <div className="font-bold text-amber-200 flex items-center gap-1.5">
                <ShieldQuestion className="w-4 h-4 text-amber-400" />
                Précisions de l’almanach
              </div>
              <ul className="list-disc pl-4 space-y-1 text-stone-300 leading-relaxed">
                {myRole.almanacNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Bluffs hors-jeu proposés par le Conteur (visibles uniquement par le Démon) */}
          {view.me.demonBluffRoleIds && view.me.demonBluffRoleIds.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-red-950/40 border border-red-500/45 space-y-2.5 text-xs">
              <div>
                <div className="font-serif-gothic font-bold text-sm text-red-200 flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-red-400 shrink-0" />
                  Vos Bluffs hors-jeu ({view.me.demonBluffRoleIds.length})
                </div>
                <p className="text-[11px] text-stone-300 mt-0.5">
                  Ces personnages bons ne sont pas en jeu : vous pouvez bluffer l’un d’eux en toute
                  sécurité.
                </p>
              </div>

              <div className="space-y-1.5">
                {view.me.demonBluffRoleIds.map((bluffId) => {
                  const bluffRole = rolesMap[bluffId];
                  if (!bluffRole) return null;
                  return (
                    <div
                      key={bluffId}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl bg-black/45 border border-white/10"
                    >
                      <div className="w-10 h-10 rounded-full token-parchment shrink-0 flex items-center justify-center">
                        <img
                          src={getRoleIcon(bluffRole, 'good')}
                          alt={bluffRole.name}
                          className="w-8 h-8 object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sky-300 text-xs">
                            {bluffRole.name}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-950/80 text-sky-200 border border-sky-500/30">
                            {TEAM_LABELS_FR[bluffRole.team].singular}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-300 leading-snug mt-0.5">
                          {bluffRole.ability}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onGoToChat}
            className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-amber-200 font-bold text-xs flex items-center justify-center gap-2"
          >
            <HelpCircle className="w-4 h-4" />
            Une question sur votre rôle ? Écrire en privé au Conteur
          </button>
        </div>
      )}

      {/* Cartes d'informations nocturnes envoyées par le Conteur */}
      {view.nightCards.length > 0 && (
        <div className="rounded-2xl bg-[#181126] border border-amber-500/35 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-amber-200 font-serif-gothic font-bold text-sm">
            <Sparkles className="w-4 h-4 text-amber-400" />
            Informations reçues du Conteur ({view.nightCards.length})
          </div>
          <div className="space-y-1.5">
            {[...view.nightCards].reverse().map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => onOpenNightCard(card)}
                className="w-full p-3 rounded-xl bg-black/40 hover:bg-white/10 border border-white/10 flex items-center justify-between text-left transition"
              >
                <div>
                  <div className="text-xs font-bold text-amber-200">
                    Nuit {card.nightNumber} — {card.title}
                  </div>
                  {card.subtitle && (
                    <div className="text-[11px] text-stone-400">{card.subtitle}</div>
                  )}
                </div>
                <span className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-200 font-bold shrink-0">
                  Ouvrir
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
