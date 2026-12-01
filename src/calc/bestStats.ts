import type { Enemy, LookupTables, ScalingStat, Stats, Weapon, WeaponBuff } from './types';
import { DAMAGE_TYPES, calculateAR, effectiveStats, getReinforce, levelForWeapon, type ARResult } from './ar';
import { calculateSpellBuff, spellBuffParts } from './spellBuff';
import { applyBuff } from './weaponBuff';
import { calcCorrect } from './scaling';
import { damageAgainst } from './defense';

const STATS: ScalingStat[] = ['str', 'dex', 'int', 'fth', 'lck'];
const MAX_STAT = 99;

export interface StartingClass {
  name: string;
  soulLevel: number;
  /** Starting damage stats (CharaInitParam rows 3000-3009). */
  stats: Stats;
  /** Starting Vigor, Attunement, Endurance, Vitality (same rows). */
  otherStats: OtherStats;
}

export interface OtherStats {
  vig: number;
  att: number;
  end: number;
  vit: number;
}

/**
 * Points available for the five damage stats: the class's starting values plus
 * one point per soul level gained, minus points spent elsewhere (Vigor etc.).
 * Each soul level is exactly one stat point.
 */
export function damageStatPoints(cls: StartingClass, soulLevel: number, spare: number): number {
  return STATS.reduce((sum, s) => sum + cls.stats[s], 0) + soulLevel - cls.soulLevel - spare;
}

/** A buff to optimise with; spells are cast from catalyst (Normal infusion) at catalystLevel. */
export interface BuffChoice {
  buff: WeaponBuff;
  catalyst?: Weapon;
  catalystLevel: number;
}

export type BestStats =
  | { ok: true; stats: Stats; value: number; unused: number; buff?: BuffChoice }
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
 *
 * With a buff (AR goal only), the value is the buffed AR (applyBuff). Requirements
 * include the catalyst's and the spell's. A spell scaling with INT or FTH adds
 * its stat-dependent share to that stat's gain, so the knapsack stays exact;
 * Carthus Flame Arc (INT × FTH) is not a sum, so it gets the local search too.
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
  choice?: BuffChoice,
): BestStats {
  const goal = bestStatsGoal(weapon);
  if (goal !== 'ar') choice = undefined;
  const gainFn = statGains(weapon, infusionName, upgradeLevel, twoHanding && goal === 'ar', tables, goal, choice);
  // tabulated once: the knapsack reads each value budget times
  const gain = Object.fromEntries(STATS.map((s) => {
    const table = Array.from({ length: MAX_STAT + 1 }, (_, v) => gainFn[s](v));
    return [s, (v: number) => table[v]];
  })) as Record<ScalingStat, (v: number) => number>;
  const min = minStats(weapon, cls, twoHanding && goal === 'ar', choice);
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
  if (goal === 'spellBuff') {
    const value = calculateSpellBuff(weapon, infusionName, stats, upgradeLevel, tables)!;
    return { ok: true, stats, value, unused: budget - used };
  }

  const buffed = (x: Stats): ARResult => {
    const ar = calculateAR(weapon, infusionName, x, upgradeLevel, twoHanding, tables);
    if (!choice) return ar;
    const parts = choice.catalyst ? spellBuffParts(choice.catalyst, 'Normal', x, choice.catalystLevel, tables) : null;
    return applyBuff(ar, choice.buff, parts);
  };
  const sum = (v: Record<string, number>) => Object.values(v).reduce((a, b) => a + b, 0);
  const score = (x: Stats) => sum(enemy ? damageAgainst(buffed(x), weapon.physType, enemy).exact : buffed(x).exact);
  if (enemy || (choice?.buff.scalesInt && choice.buff.scalesFth)) {
    let current = score(stats);
    for (let improved = true; improved; ) {
      improved = false;
      for (const step of [10, 5, 1])
        for (const a of STATS)
          for (const b of STATS) {
            if (a === b || stats[a] - step < min[a] || stats[b] + step > MAX_STAT) continue;
            const next = { ...stats, [a]: stats[a] - step, [b]: stats[b] + step };
            const d = score(next);
            if (d > current + 1e-9) {
              Object.assign(stats, next);
              current = d;
              improved = true;
            }
          }
    }
  }
  const value = enemy ? damageAgainst(buffed(stats), weapon.physType, enemy).total : buffed(stats).total;
  return { ok: true, stats, value, unused: budget - used, ...(choice && { buff: choice }) };
}

/**
 * Best split over every allowed buff: none, each resin/bundle (consumables),
 * and each buff spell cast from each catalyst that casts its kind (spells).
 * Only for infusions that take buffs (InfusionData.buffable). Catalysts use
 * the same global upgrade setting as the weapon (levelForWeapon).
 */
export function bestStatsWithBuffs(
  weapon: Weapon,
  infusionName: string,
  globalLevel: number,
  twoHanding: boolean,
  cls: StartingClass,
  soulLevel: number,
  spare: number,
  tables: LookupTables,
  enemy: Enemy | undefined,
  options: { consumables: boolean; spells: boolean; buffs: WeaponBuff[]; catalysts: Weapon[] },
): BestStats {
  const level = levelForWeapon(weapon, globalLevel);
  let best = bestStats(weapon, infusionName, level, twoHanding, cls, soulLevel, spare, tables, enemy);
  if (!best.ok || !weapon.infusions[infusionName].buffable || bestStatsGoal(weapon) !== 'ar') return best;

  const choices: BuffChoice[] = [];
  for (const buff of options.buffs) {
    if (!buff.element && buff.physRate === 1) continue; // status-only or Hidden Weapon: no AR
    if (buff.kind === 'consumable') {
      if (options.consumables) choices.push({ buff, catalystLevel: 0 });
    } else if (options.spells) {
      const kind = buff.kind;
      const casters = options.catalysts.filter((c) => c.casts.includes(kind));
      for (const c of usefulCatalysts(buff, casters, globalLevel, tables)) choices.push({ buff, catalyst: c, catalystLevel: levelForWeapon(c, globalLevel) });
    }
  }
  for (const choice of choices) {
    const r = bestStats(weapon, infusionName, level, twoHanding, cls, soulLevel, spare, tables, enemy, choice);
    if (r.ok && r.value > best.value) best = r;
  }
  return best;
}

/**
 * Catalysts not beaten by another one: a catalyst is dropped if another has no
 * higher requirement and at least the same INT / FTH part (whichever the buff
 * scales with) at every stat value. Dropping it cannot change the best result.
 */
function usefulCatalysts(buff: WeaponBuff, catalysts: Weapon[], globalLevel: number, tables: LookupTables): Weapon[] {
  const stats = (['int', 'fth'] as const).filter((s) => (s === 'int' ? buff.scalesInt : buff.scalesFth));
  const curves = catalysts.map((c) =>
    Array.from({ length: MAX_STAT + 1 }, (_, v) => spellBuffParts(c, 'Normal', { str: 0, dex: 0, int: v, fth: v, lck: 0 }, levelForWeapon(c, globalLevel), tables)),
  );
  const reqs = ['str', 'dex', 'int', 'fth'] as const;
  const beats = (i: number, j: number) =>
    reqs.every((r) => catalysts[i].requirements[r] <= catalysts[j].requirements[r]) &&
    stats.every((s) => curves[i].every((p, v) => p[s] >= curves[j][v][s] - 1e-9));
  // on an exact tie keep the first
  return catalysts.filter((_, j) => !catalysts.some((_, i) => i !== j && beats(i, j) && (!beats(j, i) || i < j)));
}

/** Lowest value per stat: the class start, raised to the weapon's requirement. */
function minStats(weapon: Weapon, cls: StartingClass, twoHanding: boolean, choice?: BuffChoice): Stats {
  const min = { ...cls.stats };
  for (const s of ['str', 'dex', 'int', 'fth'] as const) min[s] = Math.max(min[s], weapon.requirements[s]);
  if (choice?.catalyst) for (const s of ['str', 'dex', 'int', 'fth'] as const) min[s] = Math.max(min[s], choice.catalyst.requirements[s]);
  if (choice) for (const s of ['int', 'fth'] as const) min[s] = Math.max(min[s], choice.buff.requirements[s]);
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
  choice?: BuffChoice,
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
      const physRate = d === 'physical' ? (choice?.buff.physRate ?? 1) : 1;
      return base > 0 && rate > 0 && flags[d][s] ? [{ base: base * physRate, g: graph(infusion.calcCorrectGraphIds[d]) }] : [];
    });
    // a scaling spell's share for this stat; for INT × FTH (Flame Arc) the cross term is left to the local search
    const spell = choice?.catalyst && ((s === 'int' && choice.buff.scalesInt) || (s === 'fth' && choice.buff.scalesFth))
      ? (v: number) => (choice.buff.base * spellBuffParts(choice.catalyst!, 'Normal', { str: 0, dex: 0, int: v, fth: v, lck: 0 }, choice.catalystLevel, tables)[s as 'int' | 'fth']) / 100
      : () => 0;
    gains[s] = (v) => terms.reduce((sum, t) => sum + (t.base * rate * calcCorrect(effective(s, v), t.g)) / 100, 0) + spell(v);
  }
  return gains;
}
