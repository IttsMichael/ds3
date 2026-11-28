import type {
  DamageType,
  DamageValues,
  ScalingStat,
  Stats,
  InfusionData,
  LookupTables,
} from './types';
import { calcCorrect } from './scaling';

const DAMAGE_TYPES: DamageType[] = ['physical', 'magic', 'fire', 'lightning', 'dark'];
const SCALING_STATS: ScalingStat[] = ['str', 'dex', 'int', 'fth', 'lck'];

export interface ARResult {
  /** Total AR (sum of all damage types). */
  total: number;
  /** Per-damage-type AR breakdown. */
  perType: DamageValues;
}

/**
 * Calculate the attack rating for a weapon at a given upgrade level and stats.
 *
 * Formula per damage type d:
 *   AR_d = baseDamage_d × reinforceAtkRate_d
 *          × (1 + Σ(scalingCoeff_s × reinforceScalingRate_s / 100
 *                    × calcCorrect(stat_s) / 100))
 *
 * Sum is over stats s where AttackElementCorrectParam flags say
 * stat s scales damage type d.
 *
 * Source: ds3-frame-dps compute_dps.py (MIT).
 *
 * @param infusion - The weapon infusion data
 * @param stats - Player stats
 * @param upgradeLevel - Weapon upgrade level (0-10 for normal, 0-5 for twinkling/scale)
 * @param twoHanding - Whether the weapon is two-handed (effective STR = floor(STR * 1.5))
 * @param tables - Lookup tables (CalcCorrectGraph, Reinforce, AttackElementCorrect)
 */
export function calculateAR(
  infusion: InfusionData,
  stats: Stats,
  upgradeLevel: number,
  twoHanding: boolean,
  tables: LookupTables,
): ARResult {
  // Apply two-handing bonus to STR
  const effectiveStats: Stats = { ...stats };
  if (twoHanding) {
    effectiveStats.str = Math.min(99, Math.floor(stats.str * 1.5));
  }

  // Look up reinforce multipliers for this upgrade level
  const reinforceKey = String(infusion.reinforceId + upgradeLevel);
  const reinforce = tables.reinforceParamWeapon[reinforceKey];
  if (!reinforce) {
    // Fallback: no reinforcement data, use base values
    return calculateARWithReinforce(infusion, effectiveStats, null, tables);
  }

  return calculateARWithReinforce(infusion, effectiveStats, reinforce, tables);
}

function calculateARWithReinforce(
  infusion: InfusionData,
  stats: Stats,
  reinforce: LookupTables['reinforceParamWeapon'][string] | null,
  tables: LookupTables,
): ARResult {
  const perType: DamageValues = {
    physical: 0,
    magic: 0,
    fire: 0,
    lightning: 0,
    dark: 0,
  };

  // Look up attack element correct flags
  const atkElemKey = String(infusion.attackElementCorrectId);
  const atkElemFlags = tables.attackElementCorrect[atkElemKey];

  for (const dmgType of DAMAGE_TYPES) {
    const baseDmg = infusion.baseDamage[dmgType];
    if (baseDmg <= 0) continue;

    // Apply reinforce attack rate multiplier
    const atkRate = reinforce ? reinforce.atkRates[dmgType] : 1;
    const reinforcedBase = baseDmg * atkRate;

    // Calculate scaling bonus
    let scalingMultiplier = 0;

    if (atkElemFlags) {
      for (const stat of SCALING_STATS) {
        // Check if this stat scales this damage type
        if (!atkElemFlags[dmgType]?.[stat]) continue;

        const scalingCoeff = infusion.scaling[stat];
        if (scalingCoeff <= 0) continue;

        // Apply reinforce scaling rate
        // Note: luck doesn't have a reinforce scaling rate in the standard table
        let scalingRate = 1;
        if (reinforce && stat in reinforce.scalingRates) {
          scalingRate = reinforce.scalingRates[stat as keyof typeof reinforce.scalingRates];
        }

        // Look up the CalcCorrectGraph for this damage type
        const graphId = String(infusion.calcCorrectGraphIds[dmgType]);
        const graph = tables.calcCorrectGraph[graphId];
        if (!graph) continue;

        const saturation = calcCorrect(stats[stat], graph);

        scalingMultiplier += (scalingCoeff * scalingRate / 100) * (saturation / 100);
      }
    }

    perType[dmgType] = Math.floor(reinforcedBase * (1 + scalingMultiplier));
  }

  const total = DAMAGE_TYPES.reduce((sum, t) => sum + perType[t], 0);

  return { total, perType };
}
