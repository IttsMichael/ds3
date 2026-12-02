import type {
  DamageType,
  DamageValues,
  ScalingStat,
  Stats,
  Weapon,
  LookupTables,
  ReinforceEntry,
} from './types';
import { calcCorrect } from './scaling';

export const DAMAGE_TYPES: DamageType[] = ['physical', 'magic', 'fire', 'lightning', 'dark'];
export const SCALING_STATS: ScalingStat[] = ['str', 'dex', 'int', 'fth', 'lck'];
const REQUIREMENT_STATS = ['str', 'dex', 'int', 'fth'] as const;

/**
 * Multiplier for a damage type when a stat that scales it is below the
 * weapon's requirement (scaling is then dropped entirely).
 * Source: fits all 4384 below-requirement rows on soulsplanner; confirmed in
 * game: Claymore +10 at 10 STR / 20 DEX = 165, Winged Knight Twinaxes +10 at
 * 14 STR two-handed = 146.
 */
export const REQUIREMENT_PENALTY = 0.6;

/**
 * Values are floored for display. The formulas use decimal constants such as
 * 1.4, so binary floating point can land just below an integer
 * (225.99999999999997). This tolerance absorbs that noise only: Reinforced
 * Club +10 at 30 STR is 332.99997 and shows 332 in game.
 */
const FLOOR_EPSILON = 1e-6;

export function floorDisplay(value: number): number {
  return Math.floor(value + FLOOR_EPSILON);
}

export interface ARResult {
  /** Total AR (sum of the floored per-type values). */
  total: number;
  /** Per-damage-type AR breakdown, floored as the menu shows it. */
  perType: DamageValues;
  /**
   * Per-damage-type AR before flooring. Damage is computed from these: in game
   * Long Sword +0 at 13/12 (menu AR 124, real 124.76) hits Iudex Gundyr for 52
   * and 64 (1H R1, R2), which only the unrounded values give (see defense.test.ts).
   */
  exact: DamageValues;
}

/** Throws if the level or infusion is not valid for this weapon. */
export function getReinforce(
  weapon: Weapon,
  infusionName: string,
  upgradeLevel: number,
  tables: LookupTables,
): ReinforceEntry {
  const infusion = weapon.infusions[infusionName];
  if (!infusion) {
    throw new Error(`${weapon.name} has no ${infusionName} infusion`);
  }
  if (!Number.isInteger(upgradeLevel) || upgradeLevel < 0 || upgradeLevel > weapon.maxUpgrade) {
    throw new Error(`${weapon.name} cannot be +${upgradeLevel} (max +${weapon.maxUpgrade})`);
  }
  const reinforce = tables.reinforceParamWeapon[String(infusion.reinforceId + upgradeLevel)];
  if (!reinforce) {
    throw new Error(`Missing reinforce row ${infusion.reinforceId + upgradeLevel} for ${weapon.name}`);
  }
  return reinforce;
}

/**
 * Stats as the game uses them for AR: two-handing a non-paired weapon
 * counts STR × 1.5 (floored, max 99) for both scaling and requirements.
 * Paired weapons get no bonus (in game: Sellsword Twinblades +10 at
 * 20/20 is 259 one- and two-handed).
 */
export function effectiveStats(weapon: Weapon, stats: Stats, twoHanding: boolean): Stats {
  if (!twoHanding || weapon.paired) return { ...stats };
  return { ...stats, str: Math.min(99, Math.floor(stats.str * 1.5)) };
}

/** Requirement stats below the weapon's requirements (after two-handing). */
export function unmetRequirements(weapon: Weapon, stats: Stats): ScalingStat[] {
  return REQUIREMENT_STATS.filter((s) => stats[s] < weapon.requirements[s]);
}

/**
 * Attack rating per damage type d:
 *   base_d = baseDamage_d × reinforce.atkRate_d
 *   AR_d   = base_d × (1 + Σ_s coeff_s × reinforce.scalingRate_s / 100
 *                          × CalcCorrect_d(stat_s) / 100)
 * over stats s that AttackElementCorrectParam flags for d. If any flagged
 * stat is below requirement, AR_d = base_d × 0.6 instead.
 *
 * Sources: formula shape from ds3-frame-dps (MIT); curve ids, luck rate and
 * penalty verified against soulsplanner (every weapon × infusion × level
 * across 19 settings) and in-game readings listed in ar.test.ts.
 */
export function calculateAR(
  weapon: Weapon,
  infusionName: string,
  stats: Stats,
  upgradeLevel: number,
  twoHanding: boolean,
  tables: LookupTables,
): ARResult {
  const reinforce = getReinforce(weapon, infusionName, upgradeLevel, tables);
  const infusion = weapon.infusions[infusionName];
  const st = effectiveStats(weapon, stats, twoHanding);
  const unmet = unmetRequirements(weapon, st);
  const flags = tables.attackElementCorrect[String(infusion.attackElementCorrectId)];
  if (!flags) throw new Error(`Missing AttackElementCorrect ${infusion.attackElementCorrectId}`);

  const perType: DamageValues = { physical: 0, magic: 0, fire: 0, lightning: 0, dark: 0 };
  const exact: DamageValues = { ...perType };

  for (const dmgType of DAMAGE_TYPES) {
    const base = infusion.baseDamage[dmgType] * reinforce.atkRates[dmgType];
    if (base <= 0) continue;

    if (unmet.some((s) => flags[dmgType][s])) {
      exact[dmgType] = base * REQUIREMENT_PENALTY;
      perType[dmgType] = floorDisplay(exact[dmgType]);
      continue;
    }

    const graph = tables.calcCorrectGraph[String(infusion.calcCorrectGraphIds[dmgType])];
    if (!graph) throw new Error(`Missing CalcCorrectGraph ${infusion.calcCorrectGraphIds[dmgType]}`);

    let bonus = 0;
    for (const stat of SCALING_STATS) {
      const coeff = infusion.scaling[stat];
      if (!flags[dmgType][stat] || coeff <= 0) continue;
      bonus += (coeff * reinforce.scalingRates[stat]) / 100 * (calcCorrect(st[stat], graph) / 100);
    }
    exact[dmgType] = base * (1 + bonus);
    perType[dmgType] = floorDisplay(exact[dmgType]);
  }

  const total = DAMAGE_TYPES.reduce((sum, t) => sum + perType[t], 0);
  return { total, perType, exact };
}

/**
 * Map one global upgrade setting (0-10) to a weapon's own level, the way
 * soulsplanner and heyobi do: +5 weapons use half the level (+10 → +5,
 * +7 → +3), since they upgrade with twice-as-rare materials.
 */
export function levelForWeapon(weapon: Weapon, globalLevel: number): number {
  const level = weapon.maxUpgrade === 5 ? Math.floor(globalLevel / 2) : globalLevel;
  return Math.max(0, Math.min(weapon.maxUpgrade, level));
}
