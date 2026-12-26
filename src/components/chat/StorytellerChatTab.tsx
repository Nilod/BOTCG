import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Megaphone, MessageSquare, Send } from 'lucide-react';
import { HostGameState } from '../../types/game';
import { ScenarioDefinition } from '../../types/scenario';
import { getRoleIcon, getScenarioRolesMap } from '../../scenarios/registry';
import { isPlayerDrunk, isPlayerPoisoned } from '../../state/gameEngine';

interface StorytellerChatTabProps {
  state: HostGameState;
  scenario: ScenarioDefinition;
  activeThreadId: string | null;
  onSelectThread: (threadId: string | null) => void;
  onSendMessage: (threadPlayerId: string, text: string) => void;
  unreadByPlayer: Record<string, number>;
}

const STORYTELLER_QUICK_REPLIES = [
  'Oui, tout à fait !',
  'Non, cela ne fonctionne pas ainsi selon les règles.',
  'Si tu es ivre ou empoisonné(e), ta capacité n’a pas d’effet mais je ne peux pas te dire si tu l’es.',
  'Les joueurs morts perdent leur capacité mais gardent 1 vote fantôme.',
];

export const StorytellerChatTab: React.FC<StorytellerChatTabProps> = ({
  state,
  scenario,
  activeThreadId,
  onSelectThread,
  onSendMessage,
  unreadByPlayer,
}) => {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const rolesMap = getScenarioRolesMap(scenario);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThreadId, state.messages.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThreadId || !draft.trim()) return;
    onSendMessage(activeThreadId, draft.trim());
    setDraft('');
  };

  // Vue Liste des conversations si aucun fil n'est ouvert
  if (!activeThreadId) {
    const orderedPlayers = [...state.players].sort((a, b) => {
      const unreadDiff = (unreadByPlayer[b.id] ?? 0) - (unreadByPlayer[a.id] ?? 0);
      if (unreadDiff !== 0) return unreadDiff;
      return a.seatIndex - b.seatIndex;
    });

    return (
      <div className="space-y-3 pb-8">
        <button
          type="button"
          onClick={() => onSelectThread('all')}
          className="w-full p-3.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 flex items-center justify-between text-left transition"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-amber-500 text-black flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <div className="font-serif-gothic font-bold text-sm text-amber-200">
                Annonce publique à tout le village
              </div>
              <div className="text-[11px] text-stone-300">
                Envoyer un rappel de règle ou une annonce visible par tous
              </div>
            </div>
          </div>
        </button>

        <div className="space-y-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400 px-1">
            Questions privées des joueurs ({orderedPlayers.length})
          </h3>

          {orderedPlayers.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#181126] border border-white/10 text-center text-xs text-stone-400">
              Les fils de discussion privés apparaîtront dès que des joueurs rejoindront la partie.
            </div>
          ) : (
            orderedPlayers.map((p) => {
              const role = p.trueRoleId ? rolesMap[p.trueRoleId] : undefined;
              const unread = unreadByPlayer[p.id] ?? 0;
              const threadMsgs = state.messages.filter((m) => m.threadPlayerId === p.id);
              const lastMsg = threadMsgs[threadMsgs.length - 1];

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectThread(p.id)}
                  className={`w-full p-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition ${
                    unread > 0
                      ? 'bg-amber-950/35 border-amber-400/60'
                      : 'bg-[#181126] hover:bg-[#221835] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full token-parchment shrink-0 flex items-center justify-center">
                      {role ? (
                        <img
                          src={getRoleIcon(role, p.alignment)}
                          alt={role.name}
                          className="w-8 h-8 object-contain"
                        />
                      ) : (
                        <MessageSquare className="w-4 h-4 text-stone-700" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-stone-100 truncate">
                        #{p.seatIndex + 1} {p.name}{' '}
                        <span className="text-xs font-normal text-amber-300">
                          ({role?.name ?? 'Sans rôle'}
                          {isPlayerPoisoned(p) ? ' • ☠ Empoisonné' : ''}
                          {isPlayerDrunk(p) ? ' • 🍺 Ivrogne' : ''})
                        </span>
                      </div>
                      <div className="text-xs text-stone-400 truncate mt-0.5">
                        {lastMsg ? lastMsg.text : 'Aucun message — toucher pour écrire en privé'}
                      </div>
                    </div>
                  </div>

                  {unread > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-500 text-black font-black text-xs shrink-0">
                      {unread}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // Vue Conversation ouverte (avec un joueur ou 'all')
  const targetPlayer =
    activeThreadId === 'all'
      ? null
      : state.players.find((p) => p.id === activeThreadId) ?? null;
  const targetRole = targetPlayer?.trueRoleId
    ? rolesMap[targetPlayer.trueRoleId]
    : undefined;
  const perceivedRole =
    targetPlayer?.trueRoleId === 'drunk' && targetPlayer.perceivedRoleId
      ? rolesMap[targetPlayer.perceivedRoleId]
      : undefined;

  const threadMessages = state.messages.filter(
    (m) => m.threadPlayerId === activeThreadId
  );

  return (
    <div className="flex flex-col h-[calc(100dvh-148px)] rounded-2xl bg-[#181126] border border-amber-500/35 overflow-hidden">
      {/* En-tête contextuel (rappelle le vrai rôle + poison/ivrogne au Conteur !) */}
      <div className="px-3 py-2.5 border-b border-white/10 bg-black/35 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => onSelectThread(null)}
          className="p-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-stone-200"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        {activeThreadId === 'all' ? (
          <div>
            <div className="font-serif-gothic font-bold text-sm text-amber-200">
              Annonce publique à tous les joueurs
            </div>
            <div className="text-[11px] text-stone-400">
              Tous les téléphones connectés verront ce message
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            {targetRole && (
              <div className="w-9 h-9 rounded-full token-parchment shrink-0 flex items-center justify-center">
                <img
                  src={getRoleIcon(targetRole, targetPlayer?.alignment)}
                  alt={targetRole.name}
                  className="w-7 h-7 object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold text-sm text-stone-100 truncate">
                {targetPlayer?.name ?? 'Joueur'}
              </div>
              <div className="text-[11px] text-amber-300 truncate">
                Vrai rôle : {targetRole?.name ?? 'Aucun'}
                {perceivedRole ? ` (croit être ${perceivedRole.name})` : ''}
                {targetPlayer && isPlayerPoisoned(targetPlayer) ? ' • ☠ EMPOISONNÉ' : ''}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
        {threadMessages.length === 0 ? (
          <p className="text-center text-stone-500 py-8">
            Début de la discussion privée. Le Conteur donne toujours des réponses exactes sur les
            règles (même aux joueurs ivres ou empoisonnés !).
          </p>
        ) : (
          threadMessages.map((msg) => {
            const isMine = msg.sender === 'storyteller';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] px-3 py-2 rounded-2xl leading-relaxed ${
                    isMine
                      ? 'bg-amber-500 text-black font-medium rounded-br-sm'
                      : 'bg-black/55 border border-white/10 text-stone-100 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[10px] text-stone-500 mt-0.5 px-1">
                  {new Date(msg.timestamp).toLocaleTimeString('fr-FR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Réponses rapides règles */}
      {activeThreadId !== 'all' && (
        <div className="px-2.5 py-1.5 border-t border-white/5 bg-black/20 flex gap-1.5 overflow-x-auto">
          {STORYTELLER_QUICK_REPLIES.map((qr) => (
            <button
              key={qr}
              type="button"
              onClick={() => setDraft(qr)}
              className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-stone-300 whitespace-nowrap shrink-0"
            >
              {qr}
            </button>
          ))}
        </div>
      )}

      {/* Champ d'envoi */}
      <form
        onSubmit={handleSend}
        className="p-2.5 border-t border-white/10 bg-black/40 flex gap-2"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            activeThreadId === 'all'
              ? 'Écrire une annonce publique…'
              : `Répondre en privé à ${targetPlayer?.name ?? 'ce joueur'}…`
          }
          className="flex-1 px-3.5 py-2 rounded-xl bg-black/60 border border-white/15 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-35 text-black font-extrabold flex items-center justify-center"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
