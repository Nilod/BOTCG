import React, { useEffect, useRef, useState } from 'react';
import { Lock, Megaphone, Send } from 'lucide-react';
import { ChatMessage } from '../../types/game';

interface PlayerChatTabProps {
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onMarkRead: () => void;
}

const PLAYER_QUICK_QUESTIONS = [
  'Comment fonctionne exactement ma capacité ?',
  'Est-ce que ma capacité détecte aussi les joueurs morts ?',
  'Que se passe-t-il si je suis empoisonné(e) ?',
  'Combien de voix faut-il pour exécuter aujourd’hui ?',
];

export const PlayerChatTab: React.FC<PlayerChatTabProps> = ({
  messages,
  onSendMessage,
  onMarkRead,
}) => {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    onMarkRead();
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, onMarkRead]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage(draft.trim());
    setDraft('');
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-148px)] rounded-2xl bg-[#181126] border border-amber-500/35 overflow-hidden">
      <div className="px-3.5 py-2.5 border-b border-white/10 bg-black/35 flex items-center gap-2 text-xs">
        <Lock className="w-4 h-4 text-amber-400 shrink-0" />
        <div>
          <div className="font-serif-gothic font-bold text-amber-200">
            Canal privé avec le Conteur (Game Master)
          </div>
          <div className="text-[11px] text-stone-400">
            Aucun autre joueur ne voit vos questions.
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
        {messages.length === 0 ? (
          <div className="text-center text-stone-400 py-8 px-4 space-y-2">
            <p className="font-semibold text-stone-300">
              Un doute sur une règle ou sur votre personnage ?
            </p>
            <p className="text-[11px]">
              Posez votre question ici discrètement sans quitter votre siège autour du cercle !
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isPublic = msg.threadPlayerId === 'all';
            const isMine = msg.sender === 'player';

            if (isPublic) {
              return (
                <div
                  key={msg.id}
                  className="p-2.5 rounded-xl bg-amber-950/50 border border-amber-400/50 text-amber-100 space-y-0.5"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                    <Megaphone className="w-3 h-3" />
                    Annonce du Conteur au village
                  </div>
                  <p>{msg.text}</p>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] px-3 py-2 rounded-2xl leading-relaxed ${
                    isMine
                      ? 'bg-sky-600 text-white font-medium rounded-br-sm'
                      : 'bg-amber-500/20 border border-amber-400/40 text-stone-100 rounded-bl-sm'
                  }`}
                >
                  {!isMine && (
                    <span className="block text-[10px] font-bold text-amber-300 mb-0.5">
                      Conteur
                    </span>
                  )}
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

      {/* Suggestions rapides de questions */}
      <div className="px-2.5 py-1.5 border-t border-white/5 bg-black/20 flex gap-1.5 overflow-x-auto">
        {PLAYER_QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setDraft(q)}
            className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-stone-300 whitespace-nowrap shrink-0"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-white/10 bg-black/40 flex gap-2"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Poser une question au Conteur…"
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
