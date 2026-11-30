import type { Enemy, LookupTables, ScalingStat, Stats, Weapon } from './types';
import { DAMAGE_TYPES, calculateAR, effectiveStats, getReinforce } from './ar';
import { calculateSpellBuff } from './spellBuff';
import { calcCorrect } from './scaling';
import { damageAgainst } from './defense';

const STATS: ScalingStat[] = ['str', 'dex', 'int', 'fth', 'lck'];
const MAX_STAT = 99;

export interface StartingClass {
  name: string;
  soulLevel: number;
  /** Starting damage stats (CharaInitParam rows 3000-3009). */
  stats: Stats;
}

/**
 * Points available for the five damage stats: the class's starting values plus
 * one point per soul level gained, minus points spent elsewhere (Vigor etc.).
 * Each soul level is exactly one stat point.
 */
export function damageStatPoints(cls: StartingClass, soulLevel: number, spare: number): number {
  return STATS.reduce((sum, s) => sum + cls.stats[s], 0) + soulLevel - cls.soulLevel - spare;
}

export type BestStats =
  | { ok: true; stats: Stats; value: number; unused: number }
  /** Not enough points to meet the weapon's requirements. */
  | { ok: false; soulLevelNeeded: number };

/** What is maximised: total AR, or spell buff for catalysts. */
export function bestStatsGoal(weapon: Weapon): 'ar' | 'spellBuff' {
  return weapon.castsSpells ? 'spellBuff' : 'ar';
}

/**
 * Stat split with the highest total AR (spell buff for catalysts) for one
 * infusion, given the class (minimum values), soul level and points kept for
 * other stats. Requirements must be met (two-handing counts STR × 1.5).
 *
 * Both formulas are a sum of one term per stat once requirements are met
 * (see calculateAR / calculateSpellBuff), so an exact knapsack over the stats
 * finds the best split. Ties go to the split using fewer points.
 * shortcut: optimises the unrounded value; the menu floors each damage type,
 * so a split up to 1 AR per damage type lower can exist. Fine unless exact ties matter.
 *
 * With an enemy (AR goal only), the value is one hit's damage against it
 * (damageAgainst). That is not a sum per stat (each damage type goes through
 * the defense curve), so the AR-best split is improved by moving points
 * between stats while the damage rises.
 * shortcut: local search, can miss a better split far away; upgrade to a search
 * over the split between damage types if a brute-force check ever finds one.
 */
export function bestStats(
  weapon: Weapon,
  infusionName: string,
  upgradeLevel: number,
  twoHanding: boolean,
  cls: StartingClass,
  soulLevel: number,
  spare: number,
  tables: LookupTables,
  enemy?: Enemy,
): BestStats {
  const goal = bestStatsGoal(weapon);
  const gain = statGains(weapon, infusionName, upgradeLevel, twoHanding && goal === 'ar', tables, goal);
  const min = minStats(weapon, cls, twoHanding && goal === 'ar');
  const budget = damageStatPoints(cls, soulLevel, spare);
  const minTotal = STATS.reduce((sum, s) => sum + min[s], 0);
  if (minTotal > budget) return { ok: false, soulLevelNeeded: soulLevel + minTotal - budget };

  // best[b] = highest value using exactly b points over the stats so far.
  let best = new Array<number>(budget + 1).fill(-Infinity);
  best[0] = 0;
  const picks: number[][] = [];
  for (const s of STATS) {
    const next = new Array<number>(budget + 1).fill(-Infinity);
    const pick = new Array<number>(budget + 1).fill(0);
    for (let b = 0; b <= budget; b++) {
      if (best[b] === -Infinity) continue;
      for (let v = min[s]; v <= MAX_STAT && b + v <= budget; v++) {
        const value = best[b] + gain[s](v);
        if (value > next[b + v] + 1e-9) {
          next[b + v] = value;
          pick[b + v] = v;
        }
      }
    }
    picks.push(pick);
    best = next;
  }

  let used = 0;
  for (let b = 0; b <= budget; b++) if (best[b] > best[used] + 1e-9) used = b;

  const stats = { str: 0, dex: 0, int: 0, fth: 0, lck: 0 };
  for (let i = STATS.length - 1, b = used; i >= 0; i--) {
    stats[STATS[i]] = picks[i][b];
    b -= picks[i][b];
  }
  if (enemy && goal === 'ar') {
    const ar = (x: Stats) => calculateAR(weapon, infusionName, x, upgradeLevel, twoHanding, tables);
    const damage = (x: Stats) => Object.values(damageAgainst(ar(x), weapon.physType, enemy).exact).reduce((a, b) => a + b, 0);
    let current = damage(stats);
    for (let improved = true; improved; ) {
      improved = false;
      for (const step of [10, 5, 1])
        for (const a of STATS)
          for (const b of STATS) {
            if (a === b || stats[a] - step < min[a] || stats[b] + step > MAX_STAT) continue;
            const next = { ...stats, [a]: stats[a] - step, [b]: stats[b] + step };
            const d = damage(next);
            if (d > current + 1e-9) {
              Object.assign(stats, next);
              current = d;
              improved = true;
            }
          }
    }
    return { ok: true, stats, value: damageAgainst(ar(stats), weapon.physType, enemy).total, unused: budget - used };
  }
  const value =
    goal === 'ar'
      ? calculateAR(weapon, infusionName, stats, upgradeLevel, twoHanding, tables).total
      : calculateSpellBuff(weapon, infusionName, stats, upgradeLevel, tables)!;
  return { ok: true, stats, value, unused: budget - used };
}

/** Lowest value per stat: the class start, raised to the weapon's requirement. */
function minStats(weapon: Weapon, cls: StartingClass, twoHanding: boolean): Stats {
  const min = { ...cls.stats };
  for (const s of ['str', 'dex', 'int', 'fth'] as const) min[s] = Math.max(min[s], weapon.requirements[s]);
  if (twoHanding && !weapon.paired) {
    // smallest STR whose ×1.5 meets the requirement
    let str = cls.stats.str;
    while (effectiveStats(weapon, { ...min, str }, true).str < weapon.requirements.str) str++;
    min.str = str;
  }
  return min;
}

/** Each stat's share of the value as a function of that stat alone. */
function statGains(
  weapon: Weapon,
  infusionName: string,
  upgradeLevel: number,
  twoHanding: boolean,
  tables: LookupTables,
  goal: 'ar' | 'spellBuff',
): Record<ScalingStat, (v: number) => number> {
  const reinforce = getReinforce(weapon, infusionName, upgradeLevel, tables);
  const infusion = weapon.infusions[infusionName];
  const graph = (id: number) => {
    const g = tables.calcCorrectGraph[String(id)];
    if (!g) throw new Error(`Missing CalcCorrectGraph ${id}`);
    return g;
  };
  const effective = (s: ScalingStat, v: number) =>
    s === 'str' ? effectiveStats(weapon, { str: v, dex: 0, int: 0, fth: 0, lck: 0 }, twoHanding).str : v;

  const gains = {} as Record<ScalingStat, (v: number) => number>;
  for (const s of STATS) {
    const rate = (infusion.scaling[s] * reinforce.scalingRates[s]) / 100;
    if (goal === 'spellBuff') {
      const id = s === 'int' ? infusion.calcCorrectGraphIds.magic : infusion.calcCorrectGraphIds.lightning;
      gains[s] = (s === 'int' || s === 'fth') && rate > 0 ? (v) => rate * calcCorrect(v, graph(id)) : () => 0;
      continue;
    }
    const flags = tables.attackElementCorrect[String(infusion.attackElementCorrectId)];
    const terms = DAMAGE_TYPES.flatMap((d) => {
      const base = infusion.baseDamage[d] * reinforce.atkRates[d];
      return base > 0 && rate > 0 && flags[d][s] ? [{ base, g: graph(infusion.calcCorrectGraphIds[d]) }] : [];
    });
    gains[s] = (v) => terms.reduce((sum, t) => sum + (t.base * rate * calcCorrect(effective(s, v), t.g)) / 100, 0);
  }
  return gains;
}
