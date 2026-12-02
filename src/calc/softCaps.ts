import { DAMAGE_TYPES, SCALING_STATS } from './ar';
import type { LookupTables, ScalingStat, Weapon } from './types';

/**
 * Soft caps: the stat values where a scaling curve of this infusion changes
 * slope. Source: the inner breakpoints (maxVal[1..3]) of the CalcCorrectGraph
 * entries the infusion uses, for the stats that scale each damage type
 * (same lookup as calculateAR). Values are effective stats: when two-handing,
 * STR counts × 1.5 before they apply.
 */
export function softCaps(weapon: Weapon, infusionName: string, tables: LookupTables): Partial<Record<ScalingStat, number[]>> {
  const infusion = weapon.infusions[infusionName];
  const flags = tables.attackElementCorrect[String(infusion.attackElementCorrectId)];
  const caps: Partial<Record<ScalingStat, Set<number>>> = {};
  for (const t of DAMAGE_TYPES) {
    if (infusion.baseDamage[t] <= 0) continue;
    const graph = tables.calcCorrectGraph[String(infusion.calcCorrectGraphIds[t])];
    for (const s of SCALING_STATS) {
      if (!flags?.[t][s] || infusion.scaling[s] <= 0 || !graph) continue;
      for (const v of graph.maxVal.slice(1, 4)) (caps[s] ??= new Set()).add(v);
    }
  }
  return Object.fromEntries(Object.entries(caps).map(([s, set]) => [s, [...set].sort((a, b) => a - b)]));
}
