import { RoleDefinition, ScenarioDefinition } from '../types/scenario';
import { TROUBLE_BREWING_SCENARIO } from './troubleBrewing';

/**
 * Registre central des scénarios (éditions / scripts).
 *
 * Pour ajouter un nouveau scénario plus tard (ex: Bad Moon Rising, Sects & Violets,
 * ou un script personnalisé) :
 * 1. Créez un fichier `src/scenarios/monScenario.ts` exportant un `ScenarioDefinition`
 * 2. Placez ses icônes dans `public/icons/roles/`
 * 3. Ajoutez-le au tableau `BUILT_IN_SCENARIOS` ci-dessous.
 * Toute l'interface (Grimoire, Feuille de nuit, Fiche joueur, Jetons de rappel, Réseau)
 * s'adapte automatiquement !
 */
const BUILT_IN_SCENARIOS: ScenarioDefinition[] = [TROUBLE_BREWING_SCENARIO];

const scenarioMap = new Map<string, ScenarioDefinition>(
  BUILT_IN_SCENARIOS.map((s) => [s.id, s])
);

export const DEFAULT_SCENARIO_ID = TROUBLE_BREWING_SCENARIO.id;

export function registerScenario(scenario: ScenarioDefinition): void {
  scenarioMap.set(scenario.id, scenario);
}

export function listScenarios(): ScenarioDefinition[] {
  return Array.from(scenarioMap.values());
}

export function getScenarioById(id: string): ScenarioDefinition {
  return scenarioMap.get(id) ?? TROUBLE_BREWING_SCENARIO;
}

export function getScenarioRolesMap(scenario: ScenarioDefinition): Record<string, RoleDefinition> {
  const map: Record<string, RoleDefinition> = {};
  for (const r of scenario.roles) {
    map[r.id] = r;
  }
  for (const t of scenario.travellers) {
    map[t.id] = t;
  }
  return map;
}

export function getRoleIcon(
  role: RoleDefinition | undefined,
  alignment?: 'good' | 'evil' | null
): string {
  if (!role) return './app-icon.png';
  if (alignment === 'good') return role.images.good;
  if (alignment === 'evil') return role.images.evil;
  return role.images.default;
}
