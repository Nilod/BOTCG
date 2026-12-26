import { RoleDefinition } from '../types/scenario';

export interface TeamBreakdown {
  townsfolk: number;
  outsider: number;
  minion: number;
  demon: number;
  traveller: number;
}

/**
 * Tableau officiel de répartition des personnages selon le nombre de joueurs
 * (Livre de règles page 7 / Feuille des Voyageurs).
 * Au-delà de 15 joueurs, l'excédent joue des Voyageurs.
 */
export const OFFICIAL_PLAYER_BREAKDOWN: Record<number, Omit<TeamBreakdown, 'traveller'>> = {
  5: { townsfolk: 3, outsider: 0, minion: 1, demon: 1 },
  6: { townsfolk: 3, outsider: 1, minion: 1, demon: 1 },
  7: { townsfolk: 5, outsider: 0, minion: 1, demon: 1 },
  8: { townsfolk: 5, outsider: 1, minion: 1, demon: 1 },
  9: { townsfolk: 5, outsider: 2, minion: 1, demon: 1 },
  10: { townsfolk: 7, outsider: 0, minion: 2, demon: 1 },
  11: { townsfolk: 7, outsider: 1, minion: 2, demon: 1 },
  12: { townsfolk: 7, outsider: 2, minion: 2, demon: 1 },
  13: { townsfolk: 9, outsider: 0, minion: 3, demon: 1 },
  14: { townsfolk: 9, outsider: 1, minion: 3, demon: 1 },
  15: { townsfolk: 9, outsider: 2, minion: 3, demon: 1 },
};

export function getBaseBreakdown(totalNonTravellerPlayers: number): TeamBreakdown {
  if (totalNonTravellerPlayers < 5) {
    // Mode test / mini-partie à moins de 5 joueurs pour faciliter l'essai rapide
    const tf = Math.max(1, totalNonTravellerPlayers - 1);
    return {
      townsfolk: tf,
      outsider: 0,
      minion: 0,
      demon: totalNonTravellerPlayers >= 2 ? 1 : 0,
      traveller: 0,
    };
  }
  const capped = Math.min(15, totalNonTravellerPlayers);
  const traveller = Math.max(0, totalNonTravellerPlayers - 15);
  const row = OFFICIAL_PLAYER_BREAKDOWN[capped];
  return { ...row, traveller };
}

/**
 * Calcule la répartition attendue en tenant compte des modificateurs de mise en place
 * comme le Baron ([+2 Étrangers] en remplacement de 2 Villageois).
 */
export function getAdjustedBreakdown(
  totalNonTravellerPlayers: number,
  selectedRoleIds: string[],
  rolesById: Record<string, RoleDefinition>
): {
  base: TeamBreakdown;
  adjusted: TeamBreakdown;
  outsiderDelta: number;
} {
  const base = getBaseBreakdown(totalNonTravellerPlayers);
  let outsiderDelta = 0;

  for (const id of selectedRoleIds) {
    const role = rolesById[id];
    if (role?.setupModifier?.outsiderDelta) {
      outsiderDelta += role.setupModifier.outsiderDelta;
    }
  }

  const adjustedOutsiders = Math.max(0, base.outsider + outsiderDelta);
  const actualShift = adjustedOutsiders - base.outsider;
  const adjustedTownsfolk = Math.max(0, base.townsfolk - actualShift);

  return {
    base,
    adjusted: {
      ...base,
      townsfolk: adjustedTownsfolk,
      outsider: adjustedOutsiders,
    },
    outsiderDelta,
  };
}
