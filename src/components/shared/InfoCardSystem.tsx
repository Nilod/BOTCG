import React, { useState } from 'react';
import { Eye, Send, Sparkles, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { HostGameState, NightInfoCardPayload, PlayerSeat } from '../../types/game';
import { ScenarioDefinition } from '../../types/scenario';
import { getRoleIcon, getScenarioRolesMap } from '../../scenarios/registry';
import { uid } from '../../state/gameEngine';

/**
 * Affichage plein écran d'une Carte d'Information (remplace les "Info Tokens"
 * physiques de la boîte : VOICI LE DÉMON, VOICI TES SBIRES, CES RÔLES NE SONT PAS EN JEU,
 * VOUS ÊTES, etc. ou s'affiche dans les infos reçues par un joueur).
 */
export const FullscreenInfoCardModal: React.FC<{
  card: NightInfoCardPayload;
  scenario: ScenarioDefinition;
  onClose: () => void;
}> = ({ card, scenario, onClose }) => {
  const rolesMap = getScenarioRolesMap(scenario);

  return (
    <div className="fixed inset-0 z-50 bg-[#08050d] flex flex-col justify-between p-5 select-none">
      <div className="flex justify-end pt-safe">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-stone-200 text-xs font-bold flex items-center gap-1.5"
        >
          <X className="w-4 h-4" />
          Fermer
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6 max-w-md mx-auto w-full">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.25em] text-amber-400/80">
            Information du Conteur
          </p>
          <h2 className="font-serif-gothic text-2xl sm:text-3xl font-extrabold text-amber-200 leading-tight">
            {card.title}
          </h2>
          {card.subtitle && (
            <p className="text-sm text-stone-300">{card.subtitle}</p>
          )}
        </div>

        {/* Rôles montrés */}
        {card.roleIds && card.roleIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-4">
            {card.roleIds.map((rid, idx) => {
              const role = rolesMap[rid];
              if (!role) return null;
              return (
                <div key={`${rid}_${idx}`} className="flex flex-col items-center gap-2">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full token-parchment ring-2 ring-amber-400 flex items-center justify-center shadow-2xl">
                    <img
                      src={getRoleIcon(role)}
                      alt={role.name}
                      className="w-20 h-20 object-contain"
                    />
                  </div>
                  <span className="font-serif-gothic font-bold text-base text-stone-100">
                    {role.name}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Noms de joueurs désignés */}
        {card.playerNames && card.playerNames.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2.5">
            {card.playerNames.map((pname, idx) => (
              <span
                key={idx}
                className="px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 font-bold text-lg"
              >
                {pname}
              </span>
            ))}
          </div>
        )}

        {/* Signal Chiffre (Cuisinier / Empathe / Archiviste 0) */}
        {typeof card.numberSignal === 'number' && (
          <div className="w-28 h-28 rounded-3xl bg-amber-500/15 border-2 border-amber-400 flex items-center justify-center shadow-2xl">
            <span className="font-serif-gothic text-6xl font-black text-amber-300">
              {card.numberSignal}
            </span>
          </div>
        )}

        {/* Signal Oui / Non (Voyante) */}
        {card.yesNoSignal && (
          <div
            className={`px-8 py-5 rounded-3xl border-2 text-4xl font-serif-gothic font-black shadow-2xl ${
              card.yesNoSignal === 'yes'
                ? 'bg-emerald-950/80 border-emerald-400 text-emerald-300'
                : 'bg-rose-950/80 border-rose-400 text-rose-300'
            }`}
          >
            {card.yesNoSignal === 'yes' ? 'OUI' : 'NON'}
          </div>
        )}

        {/* Signal Alignement (Pouce haut / bas) */}
        {card.alignmentSignal && (
          <div
            className={`px-7 py-5 rounded-3xl border-2 flex items-center gap-3 text-2xl font-serif-gothic font-black ${
              card.alignmentSignal === 'good'
                ? 'bg-sky-950/80 border-sky-400 text-sky-300'
                : 'bg-red-950/80 border-red-500 text-red-300'
            }`}
          >
            {card.alignmentSignal === 'good' ? (
              <>
                <ThumbsUp className="w-8 h-8" />
                BON
              </>
            ) : (
              <>
                <ThumbsDown className="w-8 h-8" />
                MALÉFIQUE
              </>
            )}
          </div>
        )}

        {/* Capture Grimoire pour l'Espionne */}
        {card.grimoireSnapshot && (
          <div className="w-full max-h-[56vh] overflow-y-auto rounded-2xl bg-[#161024] border border-amber-500/40 p-3 space-y-1.5 text-left">
            {card.grimoireSnapshot.map((s) => {
              const r = s.roleId ? rolesMap[s.roleId] : undefined;
              return (
                <div
                  key={s.seatIndex}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl bg-black/35 border border-white/5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full token-parchment shrink-0 flex items-center justify-center">
                      {r ? (
                        <img
                          src={getRoleIcon(r)}
                          alt={r.name}
                          className="w-7 h-7 object-contain"
                        />
                      ) : (
                        <span>?</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-stone-100 truncate">
                        #{s.seatIndex + 1} {s.playerName}{' '}
                        {!s.alive && <span className="text-red-400">(Mort)</span>}
                      </p>
                      <p className="text-[11px] text-amber-300 truncate">
                        {r ? r.name : 'Sans rôle'}
                      </p>
                    </div>
                  </div>
                  {(s.reminderTokens ? s.reminderTokens.length > 0 : s.reminders.length > 0) && (
                    <div className="flex flex-wrap justify-end gap-1 max-w-[48%]">
                      {(s.reminderTokens ??
                        s.reminders.map((label) => ({ sourceRoleId: 'custom', label }))
                      ).map((rem, i) => {
                        const remRole = rolesMap[rem.sourceRoleId];
                        return (
                          <span
                            key={i}
                            className="text-[9px] px-1.5 py-0.5 rounded bg-purple-950 text-purple-200 border border-purple-500/40 inline-flex items-center gap-1"
                          >
                            {remRole && (
                              <span className="w-3.5 h-3.5 rounded-full token-parchment inline-flex items-center justify-center shrink-0">
                                <img
                                  src={getRoleIcon(remRole)}
                                  alt={remRole.name}
                                  className="w-3 h-3 object-contain"
                                />
                              </span>
                            )}
                            <span>{rem.label}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-stone-500 pb-safe">
        Gardez le silence pendant la nuit — touchez « Fermer » une fois vu.
      </p>
    </div>
  );
};

/**
 * Compositeur rapide de Cartes d'Information pour le Conteur :
 * permet soit d'afficher une carte plein écran silencieuse de visu (comme les cartons de la boîte),
 * soit de l'envoyer directement sur le téléphone d'un joueur pendant la nuit !
 */
const PRESET_TITLES = [
  'CE JOUEUR EST :',
  '1 DE CES 2 JOUEURS EST :',
  'VOICI LE DÉMON :',
  'VOICI TES SBIRES :',
  'CES RÔLES NE SONT PAS EN JEU :',
  'VOUS ÊTES :',
  'RÉSULTAT DE VOTRE CAPACITÉ :',
];

export const InfoCardComposerModal: React.FC<{
  state: HostGameState;
  scenario: ScenarioDefinition;
  initialRecipientId?: string | null;
  initialTitle?: string;
  onShowFullscreen: (card: NightInfoCardPayload) => void;
  onSendToPlayer: (playerId: string, card: NightInfoCardPayload) => void;
  onClose: () => void;
}> = ({
  state,
  scenario,
  initialRecipientId = null,
  initialTitle = PRESET_TITLES[1],
  onShowFullscreen,
  onSendToPlayer,
  onClose,
}) => {
  const [recipientId, setRecipientId] = useState<string>(
    initialRecipientId ?? state.players[0]?.id ?? ''
  );
  const [title, setTitle] = useState(initialTitle);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [selectedPlayerNames, setSelectedPlayerNames] = useState<string[]>([]);
  const [numberSignal, setNumberSignal] = useState<number | null>(null);
  const [yesNoSignal, setYesNoSignal] = useState<'yes' | 'no' | null>(null);
  const [alignmentSignal, setAlignmentSignal] = useState<'good' | 'evil' | null>(null);

  const toggleRole = (id: string) => {
    setSelectedRoleIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(-3)
    );
  };

  const togglePlayerName = (name: string) => {
    setSelectedPlayerNames((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  };

  const buildCard = (): NightInfoCardPayload => ({
    id: uid('card'),
    timestamp: Date.now(),
    nightNumber: Math.max(1, state.dayNumber),
    title,
    roleIds: selectedRoleIds.length > 0 ? selectedRoleIds : undefined,
    playerNames: selectedPlayerNames.length > 0 ? selectedPlayerNames : undefined,
    numberSignal,
    yesNoSignal,
    alignmentSignal,
  });

  const allRoles = [...scenario.roles, ...scenario.travellers];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#181126] border border-amber-500/40 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/30">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <h3 className="font-serif-gothic font-bold text-amber-200 text-sm">
              Carte d’information nocturne
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Destinataire si envoi numérique */}
          {state.players.length > 0 && (
            <div>
              <label className="block text-stone-400 mb-1 font-semibold">
                Joueur destinataire (pour l’envoi sur son téléphone)
              </label>
              <select
                value={recipientId}
                onChange={(e) => setRecipientId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-stone-100"
              >
                {state.players.map((p: PlayerSeat) => (
                  <option key={p.id} value={p.id}>
                    #{p.seatIndex + 1} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Titre de la carte */}
          <div>
            <label className="block text-stone-400 mb-1 font-semibold">
              Intitulé de la carte
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {PRESET_TITLES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTitle(t)}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition ${
                    title === t
                      ? 'bg-amber-500 text-black border-amber-400'
                      : 'bg-white/5 text-stone-300 border-white/10'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-stone-100"
            />
          </div>

          {/* Joueurs pointés (ex: Lavandière, Archiviste, Détective, Sbires) */}
          {state.players.length > 0 && (
            <div>
              <label className="block text-stone-400 mb-1 font-semibold">
                Joueurs désignés (optionnel)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {state.players.map((p) => {
                  const active = selectedPlayerNames.includes(p.name);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlayerName(p.name)}
                      className={`px-2.5 py-1 rounded-lg border font-semibold transition ${
                        active
                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                          : 'bg-black/30 border-white/10 text-stone-300'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Signaux rapides : Chiffre / Oui-Non / Alignement */}
          <div className="grid grid-cols-3 gap-2">
            <div className="p-2 rounded-xl bg-black/30 border border-white/10">
              <span className="block text-[10px] text-stone-400 mb-1">Chiffre (0–5)</span>
              <div className="flex flex-wrap gap-1">
                {[0, 1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setNumberSignal(numberSignal === n ? null : n)}
                    className={`w-6 h-6 rounded font-bold ${
                      numberSignal === n
                        ? 'bg-amber-500 text-black'
                        : 'bg-white/10 text-stone-200'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-2 rounded-xl bg-black/30 border border-white/10">
              <span className="block text-[10px] text-stone-400 mb-1">Oui / Non</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setYesNoSignal(yesNoSignal === 'yes' ? null : 'yes')}
                  className={`flex-1 py-1 rounded font-bold ${
                    yesNoSignal === 'yes'
                      ? 'bg-emerald-500 text-black'
                      : 'bg-white/10 text-stone-200'
                  }`}
                >
                  OUI
                </button>
                <button
                  type="button"
                  onClick={() => setYesNoSignal(yesNoSignal === 'no' ? null : 'no')}
                  className={`flex-1 py-1 rounded font-bold ${
                    yesNoSignal === 'no'
                      ? 'bg-rose-500 text-white'
                      : 'bg-white/10 text-stone-200'
                  }`}
                >
                  NON
                </button>
              </div>
            </div>

            <div className="p-2 rounded-xl bg-black/30 border border-white/10">
              <span className="block text-[10px] text-stone-400 mb-1">Alignement</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setAlignmentSignal(alignmentSignal === 'good' ? null : 'good')
                  }
                  className={`flex-1 py-1 rounded font-bold ${
                    alignmentSignal === 'good'
                      ? 'bg-sky-500 text-black'
                      : 'bg-white/10 text-stone-200'
                  }`}
                >
                  Bon
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAlignmentSignal(alignmentSignal === 'evil' ? null : 'evil')
                  }
                  className={`flex-1 py-1 rounded font-bold ${
                    alignmentSignal === 'evil'
                      ? 'bg-red-600 text-white'
                      : 'bg-white/10 text-stone-200'
                  }`}
                >
                  Mal
                </button>
              </div>
            </div>
          </div>

          {/* Jetons de rôle à montrer (max 3) */}
          <div>
            <label className="block text-stone-400 mb-1 font-semibold">
              Jetons de rôle à afficher (jusqu’à 3)
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 max-h-48 overflow-y-auto p-1">
              {allRoles.map((r) => {
                const active = selectedRoleIds.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleRole(r.id)}
                    className={`p-1.5 rounded-xl border flex flex-col items-center gap-1 text-center transition ${
                      active
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-black/30 border-white/5 text-stone-300'
                    }`}
                  >
                    <img
                      src={getRoleIcon(r)}
                      alt={r.name}
                      className="w-8 h-8 object-contain"
                    />
                    <span className="text-[10px] leading-tight truncate w-full">
                      {r.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-3 border-t border-white/10 bg-black/40 flex gap-2 pb-safe">
          <button
            type="button"
            onClick={() => onShowFullscreen(buildCard())}
            className="flex-1 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-stone-100 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Eye className="w-4 h-4 text-amber-300" />
            Montrer en plein écran
          </button>
          {recipientId && (
            <button
              type="button"
              onClick={() => {
                onSendToPlayer(recipientId, buildCard());
                onClose();
              }}
              className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              Envoyer au joueur
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
