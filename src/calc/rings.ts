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

/** What a ring set gives: damage of the best weapon, average damage taken rate, max HP. */
export function ringSummary(set: RingVersion[], s: RingScore) {
  const d = s.damage(set, damageRates(set, s.conditions, s.weight + ringWeight(set)));
  return { damage: total(d), physical: d.physical, taken: meanTaken(takenRates(set, s.conditions)), hp: s.hp(set) };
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
 * damage: Flynn's Ring always, then the most total damage; equal totals go to more physical.
 * defense: first set only physical (lowest physical taken, then most HP); the others may add
 *   elemental absorption, ranked by HP / average damage taken. Physical rings are in every set.
 * mix: both Lloyd's, Chloranthy, then Flynn's when light, else HP / defense rings by HP / average taken.
 * Free slots get Chloranthy, Ring of Favor, Ring of Steel Protection.
 */
export function optimizeRings(goal: RingGoal, rings: RingInfo[], s: RingScore, count = ALTERNATIVES): RingVersion[][] {
  const base = rings.map((r) => r.versions.find((v) => v.level === 0) ?? r.versions[0]);
  const named = (name: string) => base.find((v) => v.name === name)!;
  const has = (r: RingVersion, kinds: string[]) => r.effects.some((e) => kinds.includes(e.kind));
  const ehp = (set: RingVersion[]) => { const x = ringSummary(set, s); return x.hp / x.taken; };
  const taken = (r: RingVersion) => takenRates([r], s.conditions);
  const fillers = FILLERS.map(named);
  const full = (set: RingVersion[]) => {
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
    // totals are whole numbers: physical (< 10000) only breaks ties
    const score = (set: RingVersion[]) => { const x = ringSummary([flynn, ...set], s); return x.damage * 1e4 + x.physical; };
    return unique(topSets(candidates, 3, score, count).map((set) => full([flynn, ...set])));
  }

  if (goal === 'defense') {
    const hpUp = (r: RingVersion) => s.hp([r]) > s.hp([]) && Object.values(taken(r)).every((t) => t <= 1);
    const physical = base.filter((r) => ringActive(r, s.conditions) && taken(r).physical < 1 && Object.values(taken(r)).every((t) => t <= 1))
      .sort((a, b) => taken(a).physical - taken(b).physical)
      .slice(0, 4);
    const hpRings = base.filter((r) => !physical.includes(r) && hpUp(r)).sort((a, b) => s.hp([b]) - s.hp([a]));
    const first = full([...physical, ...hpRings].slice(0, 4));
    const free = 4 - physical.length;
    const elemental = base.filter((r) => !physical.includes(r) && has(r, ['damageTaken']) && ringActive(r, s.conditions)
      && Object.values(taken(r)).every((t) => t <= 1) && Object.values(taken(r)).some((t) => t < 1));
    const others = free ? topSets([...hpRings, ...elemental.filter((r) => !hpRings.includes(r))], free, (set) => ehp([...physical, ...set]), count) : [];
    return unique([first, ...others.map((set) => full([...physical, ...set]))]);
  }

  const fixed = [named("Lloyd's Sword Ring"), named("Lloyd's Shield Ring"), named('Chloranthy Ring')];
  const flynn = named("Flynn's Ring");
  const light = s.weight + ringWeight([...fixed, flynn]) <= FLYNN_LOW_WEIGHT;
  const options = base
    .filter((r) => !fixed.includes(r) && (has(r, ['damageTaken', 'maxHp']) || r.effects.some((e) => e.kind === 'stat' && e.stat === 'Vigor')))
    .sort((a, b) => ehp([...fixed, b]) - ehp([...fixed, a]));
  return (light ? [flynn, ...options] : options).slice(0, count).map((r) => [...fixed, r]);
}
