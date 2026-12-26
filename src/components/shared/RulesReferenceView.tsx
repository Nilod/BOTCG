import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Search, ShieldAlert, Users } from 'lucide-react';
import {
  RoleDefinition,
  ScenarioDefinition,
  TEAM_LABELS_FR,
  TeamType,
} from '../../types/scenario';
import { OFFICIAL_PLAYER_BREAKDOWN } from '../../scenarios/breakdown';
import { getRoleIcon } from '../../scenarios/registry';

interface RulesReferenceViewProps {
  scenario: ScenarioDefinition;
  currentNonTravellerCount?: number;
}

const TEAM_SECTIONS: Array<{
  team: TeamType;
  colorClass: string;
  borderClass: string;
  badgeClass: string;
}> = [
  {
    team: 'townsfolk',
    colorClass: 'text-sky-300',
    borderClass: 'border-sky-500/30',
    badgeClass: 'bg-sky-950/80 text-sky-200 border-sky-500/40',
  },
  {
    team: 'outsider',
    colorClass: 'text-cyan-300',
    borderClass: 'border-cyan-500/30',
    badgeClass: 'bg-cyan-950/80 text-cyan-200 border-cyan-500/40',
  },
  {
    team: 'minion',
    colorClass: 'text-rose-300',
    borderClass: 'border-rose-500/30',
    badgeClass: 'bg-rose-950/80 text-rose-200 border-rose-500/40',
  },
  {
    team: 'demon',
    colorClass: 'text-red-400',
    borderClass: 'border-red-600/40',
    badgeClass: 'bg-red-950/90 text-red-200 border-red-500/50',
  },
  {
    team: 'traveller',
    colorClass: 'text-amber-300',
    borderClass: 'border-amber-500/30',
    badgeClass: 'bg-amber-950/80 text-amber-200 border-amber-500/40',
  },
];

export const RulesReferenceView: React.FC<RulesReferenceViewProps> = ({
  scenario,
  currentNonTravellerCount,
}) => {
  const [subTab, setSubTab] = useState<'sheet' | 'rules'>('sheet');
  const [search, setSearch] = useState('');
  const [expandedRoleId, setExpandedRoleId] = useState<string | null>(null);

  const allRoles: RoleDefinition[] = [...scenario.roles, ...scenario.travellers];
  const filtered = allRoles.filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      r.name.toLowerCase().includes(q) ||
      r.ability.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 pb-6">
      {/* Sous-navigation Fiche scénario / Règles de base */}
      <div className="flex rounded-xl bg-black/40 p-1 border border-white/10">
        <button
          type="button"
          onClick={() => setSubTab('sheet')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
            subTab === 'sheet'
              ? 'bg-amber-500 text-black shadow'
              : 'text-stone-300 hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Fiche : {scenario.name}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('rules')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
            subTab === 'rules'
              ? 'bg-amber-500 text-black shadow'
              : 'text-stone-300 hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Règles de base
        </button>
      </div>

      {subTab === 'sheet' ? (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un personnage ou un pouvoir…"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500/60"
            />
          </div>

          <p className="text-[11px] text-stone-400 italic px-1">
            * « Chaque nuit* » signifie chaque nuit sauf la première nuit. Touchez un rôle pour
            lire ses précisions d’almanach.
          </p>

          {TEAM_SECTIONS.map(({ team, colorClass, borderClass, badgeClass }) => {
            const rolesInTeam = filtered.filter((r) => r.team === team);
            if (rolesInTeam.length === 0) return null;
            return (
              <div key={team} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className={`font-serif-gothic font-bold text-sm uppercase tracking-wider ${colorClass}`}>
                    {TEAM_LABELS_FR[team].plural} ({rolesInTeam.length})
                  </h3>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border ${badgeClass}`}>
                    {team === 'traveller'
                      ? 'Bon ou Maléfique'
                      : TEAM_LABELS_FR[team].defaultAlignment === 'good'
                      ? 'Équipe du Bien'
                      : 'Équipe du Mal'}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {rolesInTeam.map((role) => {
                    const isOpen = expandedRoleId === role.id;
                    return (
                      <div
                        key={role.id}
                        className={`rounded-xl bg-[#181226]/90 border ${borderClass} overflow-hidden transition`}
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedRoleId(isOpen ? null : role.id)}
                          className="w-full p-2.5 flex items-start gap-3 text-left"
                        >
                          <div className="w-11 h-11 rounded-full token-parchment shrink-0 flex items-center justify-center">
                            <img
                              src={getRoleIcon(role)}
                              alt={role.name}
                              className="w-9 h-9 object-contain"
                              loading="lazy"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className={`font-bold text-sm ${colorClass}`}>
                                {role.name}
                              </span>
                              {isOpen ? (
                                <ChevronUp className="w-4 h-4 text-stone-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-stone-200 leading-snug mt-0.5">
                              {role.ability}
                            </p>
                          </div>
                        </button>

                        {isOpen && (
                          <div className="px-3.5 pb-3 pt-1 border-t border-white/5 bg-black/25 space-y-2 text-xs">
                            {role.flavor && (
                              <p className="italic text-amber-200/80 leading-relaxed">
                                {role.flavor}
                              </p>
                            )}
                            {role.almanacNotes && role.almanacNotes.length > 0 && (
                              <ul className="space-y-1 text-stone-300 list-disc pl-4">
                                {role.almanacNotes.map((note, idx) => (
                                  <li key={idx}>{note}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4 text-xs text-stone-200 leading-relaxed">
          {/* Tableau officiel du nombre de rôles */}
          <div className="rounded-xl bg-[#181226] border border-amber-500/30 p-3.5 space-y-2">
            <h3 className="font-serif-gothic font-bold text-sm text-amber-300">
              Répartition des personnages selon le nombre de joueurs
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-center border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-white/10 text-stone-400">
                    <th className="py-1 text-left">Joueurs</th>
                    {Object.keys(OFFICIAL_PLAYER_BREAKDOWN).map((n) => {
                      const num = Number(n);
                      const active = currentNonTravellerCount === num || (num === 15 && (currentNonTravellerCount ?? 0) >= 15);
                      return (
                        <th
                          key={n}
                          className={`py-1 px-1 ${
                            active ? 'text-amber-300 font-extrabold bg-amber-500/15 rounded-t' : ''
                          }`}
                        >
                          {num === 15 ? '15+' : num}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-white/5 text-sky-300">
                    <td className="py-1 text-left font-semibold">Villageois</td>
                    {Object.entries(OFFICIAL_PLAYER_BREAKDOWN).map(([n, b]) => (
                      <td key={n} className="py-1 px-1">{b.townsfolk}</td>
                    ))}
                  </tr>
                  <tr className="border-b border-white/5 text-cyan-300">
                    <td className="py-1 text-left font-semibold">Marginaux</td>
                    {Object.entries(OFFICIAL_PLAYER_BREAKDOWN).map(([n, b]) => (
                      <td key={n} className="py-1 px-1">{b.outsider}</td>
                    ))}
                  </tr>
                  <tr className="border-b border-white/5 text-rose-300">
                    <td className="py-1 text-left font-semibold">Sbires</td>
                    {Object.entries(OFFICIAL_PLAYER_BREAKDOWN).map(([n, b]) => (
                      <td key={n} className="py-1 px-1">{b.minion}</td>
                    ))}
                  </tr>
                  <tr className="text-red-400">
                    <td className="py-1 text-left font-semibold">Démon</td>
                    {Object.entries(OFFICIAL_PLAYER_BREAKDOWN).map(([n, b]) => (
                      <td key={n} className="py-1 px-1">{b.demon}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-stone-400">
              Attention : certains rôles comme le <strong>Baron (+2 Marginaux)</strong> modifient
              secrètement cette répartition lors de la mise en place.
            </p>
          </div>

          <div className="rounded-xl bg-[#181226] border border-white/10 p-3.5 space-y-2">
            <h4 className="font-serif-gothic font-bold text-sm text-amber-300">
              Conditions de Victoire
            </h4>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                <strong className="text-sky-300">L’équipe du Bien gagne</strong> dès que le{' '}
                <strong>Démon meurt</strong> (ou par la victoire pacifique du Maire à 3 survivants).
              </li>
              <li>
                <strong className="text-red-400">L’équipe du Mal gagne</strong> dès qu’il ne reste
                plus que <strong>2 joueurs vivants</strong> (les Voyageurs ne comptent pas dans ces
                2 survivants), ou si le <strong>Saint</strong> est exécuté.
              </li>
              <li>
                Les joueurs morts gagnent ou perdent avec leur équipe exactement comme les joueurs
                vivants !
              </li>
            </ul>
          </div>

          <div className="rounded-xl bg-[#181226] border border-white/10 p-3.5 space-y-2">
            <h4 className="font-serif-gothic font-bold text-sm text-amber-300">
              Nominations, Votes & Exécutions (Jour)
            </h4>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                Il ne peut y avoir qu’<strong>une seule exécution maximum par jour</strong> (mais
                elle n’est jamais obligatoire).
              </li>
              <li>
                Seuls les <strong>joueurs vivants</strong> peuvent nominer (1 fois max par jour).
                Chaque joueur ne peut être nominé qu’<strong>1 fois max par jour</strong>.
              </li>
              <li>
                Pour être « sur la sellette » (condamné), un nominé doit obtenir un nombre de voix{' '}
                <strong>supérieur ou égal à la moitié des joueurs vivants</strong> ET{' '}
                <strong>strictement supérieur</strong> au précédent record de la journée.
              </li>
              <li>
                En cas d’<strong>égalité</strong> au plus haut score, plus personne n’est condamné
                (il faudra dépasser ce score pour exécuter quelqu’un aujourd’hui).
              </li>
            </ul>
          </div>

          <div className="rounded-xl bg-[#181226] border border-white/10 p-3.5 space-y-2">
            <h4 className="font-serif-gothic font-bold text-sm text-amber-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              La Mort, l’Ivresse & l’Empoisonnement
            </h4>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                <strong>Quand vous mourez</strong> : votre identité <strong>n’est pas révélée</strong>.
                Vous perdez immédiatement votre capacité, vous ne pouvez plus nominer, mais vous
                continuez à parler librement et conservez <strong>1 unique jeton de vote fantôme</strong>{' '}
                pour tout le reste de la partie.
              </li>
              <li>
                <strong>Ivresse & Empoisonnement</strong> : un joueur ivre ou empoisonné n’a plus de
                capacité, mais <strong>ne le sait pas</strong>. Le Conteur fait semblant que sa
                capacité s’active et peut lui donner de fausses informations. En revanche, le
                Conteur ne ment jamais sur les règles du jeu !
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
