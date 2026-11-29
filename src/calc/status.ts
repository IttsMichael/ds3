import type { LookupTables, Stats, StatusValues, Weapon } from './types';
import { calcCorrect } from './scaling';
import { floorDisplay, getReinforce } from './ar';

/**
 * CalcCorrectGraph used for luck scaling of bleed and poison. No weapon
 * field points to it; it is the only curve that fits all soulsplanner
 * status values (5670 bleed/poison values over 6 luck levels).
 */
export const STATUS_LUCK_GRAPH_ID = 7;

/**
 * Status buildup per hit.
 *
 *   bleed/poison = base × (1 + lckCoeff × lckRate / 100 × CalcCorrect_7(LCK) / 100)
 *   frost        = base (no luck scaling)
 *
 * base comes from the weapon's SpEffect for this upgrade level (extraction).
 * lckCoeff is the weapon's luck scaling coefficient, lckRate the reinforce
 * luck rate (same values as for AR). Requirements and two-handing do not
 * affect it.
 *
 * Sources: fitted to soulsplanner (all bleed/poison/frost values); in game:
 * Long Sword Blood +10 at 30 LCK = 61 bleed.
 */
export function calculateStatus(
  weapon: Weapon,
  infusionName: string,
  stats: Stats,
  upgradeLevel: number,
  tables: LookupTables,
): StatusValues {
  const reinforce = getReinforce(weapon, infusionName, upgradeLevel, tables);
  const infusion = weapon.infusions[infusionName];
  const base = infusion.statusByLevel[upgradeLevel] ?? {};
  const graph = tables.calcCorrectGraph[String(STATUS_LUCK_GRAPH_ID)];
  if (!graph) throw new Error(`Missing CalcCorrectGraph ${STATUS_LUCK_GRAPH_ID}`);

  const luckFactor =
    1 + ((infusion.scaling.lck * reinforce.scalingRates.lck) / 100) * (calcCorrect(stats.lck, graph) / 100);

  const out: StatusValues = {};
  if (base.bleed) out.bleed = floorDisplay(base.bleed * luckFactor);
  if (base.poison) out.poison = floorDisplay(base.poison * luckFactor);
  if (base.frost) out.frost = base.frost;
  return out;
}
