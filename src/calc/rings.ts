import type { DamageType, DamageValues, ElementRates, RingInfo } from './types';
import type { RingVersion } from './build';

// Ring effects on damage dealt and taken, PvE only. Rates come from SpEffectParam (ringInfo.json).
// Approximate by the owner's choice (2026-12-03): rings multiply and damageDealt is applied to AR per
// element; not checked in game.

export interface RingConditions {
  /** Red / Blue Tearstone: "HP below 20%". */
  lowHp: boolean;
  /** Lloyd's Sword / Shield: "HP above 99%". */
  fullHp: boolean;
}

export const NO_CONDITIONS: RingConditions = { lowHp: false, fullHp: false };

const TYPES: DamageType[] = ['physical', 'magic', 'fire', 'lightning', 'dark'];
const one = (): ElementRates => ({ physical: 1, magic: 1, fire: 1, lightning: 1, dark: 1 });

/**
 * Share of Flynn's Ring bonus left at a carried weight. The data holds the full bonus; the fall-off is
 * approximate, straight lines through the ring notes' wiki points: full up to 2.4, half at 10, none at 30.
 */
export function flynnShare(weight: number): number {
  if (weight <= 2.4) return 1;
  if (weight <= 10) return 1 - 0.5 * (weight - 2.4) / (10 - 2.4);
  return Math.max(0, 0.5 * (1 - (weight - 10) / 20));
}
const isFlynn = (r: RingVersion) => r.name.startsWith("Flynn's Ring");

export function ringActive(r: RingVersion, c: RingConditions): boolean {
  if (r.condition === 'HP below 20%') return c.lowHp;
  if (r.condition === 'HP above 99%') return c.fullHp;
  return r.condition == null;
}

/** Attack and damage-dealt multipliers per element. `weight`: carried weight, for Flynn's Ring. */
export function damageRates(rings: RingVersion[], c: RingConditions, weight: number): ElementRates {
  const out = one();
  for (const r of rings) {
    if (!ringActive(r, c)) continue;
    const share = isFlynn(r) ? flynnShare(weight) : 1;
    for (const e of r.effects) {
      if (e.kind === 'attackRate' || e.kind === 'damageDealt') for (const t of TYPES) out[t] *= 1 + (e.rates[t] - 1) * share;
    }
  }
  return out;
}

/** Damage taken multipliers per element (physical covers strike, slash and thrust). */
export function takenRates(rings: RingVersion[], c: RingConditions): ElementRates {
  const out = one();
  for (const r of rings) {
    if (!ringActive(r, c)) continue;
    for (const e of r.effects) {
      if (e.kind !== 'damageTaken') continue;
      for (const t of TYPES) out[t] *= e.rates[t];
    }
  }
  return out;
}

/** AR per type times the ring rates, each part floored like AR. */
export function ringDamage(perType: DamageValues, rates: ElementRates): { perType: DamageValues; total: number } {
  const out = {} as DamageValues;
  for (const t of TYPES) out[t] = Math.floor(perType[t] * rates[t]);
  return { perType: out, total: TYPES.reduce((s, t) => s + out[t], 0) };
}

/** Absorption (percent) from armor and a ring damage-taken rate, combined like armor pieces. */
export const absorptionWithRings = (armorPercent: number, rate: number) => (1 - (1 - armorPercent / 100) * rate) * 100;

export const meanTaken = (rates: ElementRates) => TYPES.reduce((s, t) => s + rates[t], 0) / TYPES.length;

export const maxHpRate = (rings: RingVersion[]) =>
  rings.reduce((p, r) => p * r.effects.reduce((q, e) => q * (e.kind === 'maxHp' ? e.rate : 1), 1), 1);

// ---------- Optimize rings ----------

export type RingGoal = 'damage' | 'defense' | 'mix';

export interface RingScore {
  /** AR per type of the best equipped weapon with these rings' stat bonuses, times `rates`. */
  damage: (rings: RingVersion[], rates: ElementRates) => DamageValues;
  /** Max HP with these rings (Vigor bonus and HP rates). */
  hp: (rings: RingVersion[]) => number;
  conditions: RingConditions;
  /** Carried weight for Flynn's Ring: the optimizer assumes no armor (owner's rule), so weapons and ammo only. */
  weight: number;
}

/** Flynn's Ring in the mix while it keeps at least half its bonus (weight with all four rings). */
export const FLYNN_LOW_WEIGHT = 10;

/** Fill free slots in this order when nothing else helps (owner's choice). */
const FILLERS = ['Chloranthy Ring', 'Ring of Favor', 'Ring of Steel Protection'];

const DAMAGE_STATS = new Set(['Strength', 'Dexterity', 'Intelligence', 'Faith', 'Luck']);
const ringWeight = (rings: RingVersion[]) => rings.reduce((s, r) => s + r.weight, 0);
const total = (d: DamageValues) => TYPES.reduce((n, t) => n + d[t], 0);

export const ALTERNATIVES = 5;

/** What a ring set gives: damage of the best weapon, physical and average damage taken rates, max HP. */
export function ringSummary(set: RingVersion[], s: RingScore) {
  const d = s.damage(set, damageRates(set, s.conditions, s.weight + ringWeight(set)));
  const t = takenRates(set, s.conditions);
  return { damage: total(d), physical: d.physical, takenPhysical: t.physical, taken: meanTaken(t), hp: s.hp(set) };
}

/**
 * The best `count` sets of 1 to `max` rings, best first; [[]] when none helps. A set that only adds
 * rings to a listed set without raising the score is left out.
 */
function topSets(candidates: RingVersion[], max: number, score: (rings: RingVersion[]) => number, count: number): RingVersion[][] {
  const all: { set: RingVersion[]; score: number }[] = [];
  const pick = (start: number, set: RingVersion[]) => {
    if (set.length) all.push({ set, score: score(set) });
    if (set.length === max) return;
    for (let i = start; i < candidates.length; i++) pick(i + 1, [...set, candidates[i]]);
  };
  pick(0, []);
  const none = score([]);
  all.sort((a, b) => b.score - a.score || a.set.length - b.set.length);
  const out: typeof all = [];
  for (const x of all) {
    if (out.length === count || x.score <= none + 1e-9) break;
    if (out.some((o) => o.score >= x.score - 1e-9 && o.set.every((r) => x.set.includes(r)))) continue;
    out.push(x);
  }
  return out.length ? out.map((o) => o.set) : [[]];
}

/**
 * Up to `count` four-ring sets, best first, from each ring's base (NG) version.
 * damage: Flynn's Ring always, then the most total damage; equal totals go to more physical. The first
 *   set leaves out fillers whose weight lowers damage (via Flynn's), so it can have fewer than four.
 * defense: hits you can take. First set by HP / physical damage taken (so Prisoner's Chain's Vigor can
 *   beat its extra damage taken); the others by HP / average damage taken over all elements.
 * mix: both Lloyd's, Chloranthy, then Flynn's when light, else HP / defense rings by HP / average taken.
 * Free slots get Chloranthy, Ring of Favor, Ring of Steel Protection (for damage lightest first: Flynn's loses bonus with weight).
 */
export function optimizeRings(goal: RingGoal, rings: RingInfo[], s: RingScore, count = ALTERNATIVES): RingVersion[][] {
  const base = rings.map((r) => r.versions.find((v) => v.level === 0) ?? r.versions[0]);
  const named = (name: string) => base.find((v) => v.name === name)!;
  const has = (r: RingVersion, kinds: string[]) => r.effects.some((e) => kinds.includes(e.kind));
  const ehp = (set: RingVersion[]) => { const x = ringSummary(set, s); return x.hp / x.taken; };
  const taken = (r: RingVersion) => takenRates([r], s.conditions);
  const full = (set: RingVersion[], fillers = FILLERS.map(named)) => {
    const out = [...set];
    for (const f of fillers) if (out.length < 4 && !out.includes(f)) out.push(f);
    return out;
  };
  const unique = (sets: RingVersion[][]) => {
    const seen = new Set<string>();
    return sets.filter((x) => {
      const key = x.map((r) => r.id).sort().join();
      return !seen.has(key) && !!seen.add(key);
    }).slice(0, count);
  };

  if (goal === 'damage') {
    const flynn = named("Flynn's Ring");
    const candidates = base.filter((r) => r !== flynn && (has(r, ['attackRate', 'damageDealt']) || r.effects.some((e) => e.kind === 'stat' && DAMAGE_STATS.has(e.stat))));
    // every ring must add damage itself, compared at the same weight (a light ring that does nothing would
    // otherwise win by leaving Flynn's a little more bonus); checked in the set, as a stat ring may only
    // help once another one meets a requirement
    const atWeight = (set: RingVersion[]) => total(s.damage(set, damageRates(set, s.conditions, s.weight)));
    const useful = (set: RingVersion[]) => set.every((r) => atWeight(set.filter((x) => x !== r)) < atWeight(set));
    // fillers lightest first and scored with the set: their weight lowers Flynn's bonus
    const light = FILLERS.map(named).sort((a, b) => a.weight - b.weight);
    const filled = (set: RingVersion[]) => full([flynn, ...set], light);
    // totals are whole numbers: physical (< 10000) only breaks ties
    const value = (set: RingVersion[]) => { const x = ringSummary(set, s); return x.damage * 1e4 + x.physical; };
    const score = (set: RingVersion[]) => (useful(set) ? value(filled(set)) : -Infinity);
    const sets = topSets(candidates, 3, score, count).map(filled);
    // first set: drop fillers (last added first) while that raises damage, so it may have fewer than four
    let first = sets[0];
    for (let n = first.length; n > 1; n--) {
      const fewer = first.slice(0, -1);
      if (light.includes(first[first.length - 1]) && value(fewer) > value(first)) first = fewer;
      else break;
    }
    return unique([first, ...sets]);
  }

  if (goal === 'defense') {
    // hits you can take: HP / damage taken. First set physical only, the others over all elements.
    const candidates = base.filter((r) => ringActive(r, s.conditions) && (Object.values(taken(r)).some((t) => t < 1) || s.hp([r]) > s.hp([])));
    const physical = (set: RingVersion[]) => s.hp(set) / takenRates(set, s.conditions).physical;
    const [first] = topSets(candidates, 4, physical, 1);
    return unique([first, ...topSets(candidates, 4, ehp, count + 1)].map((x) => full(x)));
  }

  const fixed = [named("Lloyd's Sword Ring"), named("Lloyd's Shield Ring"), named('Chloranthy Ring')];
  const flynn = named("Flynn's Ring");
  const light = s.weight + ringWeight([...fixed, flynn]) <= FLYNN_LOW_WEIGHT;
  const options = base
    .filter((r) => !fixed.includes(r) && (has(r, ['damageTaken', 'maxHp']) || r.effects.some((e) => e.kind === 'stat' && e.stat === 'Vigor')))
    .sort((a, b) => ehp([...fixed, b]) - ehp([...fixed, a]));
  return (light ? [flynn, ...options] : options).slice(0, count).map((r) => [...fixed, r]);
}
