import type { DamageType, DamageValues, ElementRates, RingInfo } from './types';
import type { RingVersion } from './build';

// Ring effects on damage dealt and taken. Rates come from SpEffectParam (ringInfo.json).
// UNVERIFIED in game: that several rings multiply, that damageDealt applies per element to AR, and that
// the "multiplayer" value is the PvP one. Ask the owner for in-game values before trusting these.

export interface RingConditions {
  pvp: boolean;
  /** Red / Blue Tearstone: "HP below 20%". */
  lowHp: boolean;
  /** Lloyd's Sword / Shield: "HP above 99%". */
  fullHp: boolean;
}

export const NO_CONDITIONS: RingConditions = { pvp: false, lowHp: false, fullHp: false };

const TYPES: DamageType[] = ['physical', 'magic', 'fire', 'lightning', 'dark'];
const one = (): ElementRates => ({ physical: 1, magic: 1, fire: 1, lightning: 1, dark: 1 });

/**
 * Flynn's Ring: the data holds the full bonus. Ring notes (wiki, unverified): full only below
 * about 2.4 carried weight, then it falls off. The fall-off is not known, so above this it counts as 0.
 */
export const FLYNN_FULL_WEIGHT = 2.4;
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
    if (!ringActive(r, c) || (isFlynn(r) && weight > FLYNN_FULL_WEIGHT)) continue;
    for (const e of r.effects) {
      const rates = e.kind === 'attackRate' ? e.rates : e.kind === 'damageDealt' ? (c.pvp ? e.multiplayer ?? e.rates : e.rates) : null;
      if (rates) for (const t of TYPES) out[t] *= rates[t];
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
      const rates = c.pvp ? e.multiplayer ?? e.rates : e.rates;
      for (const t of TYPES) out[t] *= rates[t];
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
  /** Damage of the best equipped weapon with these rings' stat bonuses, times `rates`. */
  damage: (rings: RingVersion[], rates: ElementRates) => number;
  /** Max HP with these rings (Vigor bonus and HP rates). */
  hp: (rings: RingVersion[]) => number;
  conditions: RingConditions;
  /** Carried weight without rings. */
  weight: number;
}

/** Flynn's Ring in the mix when the weight with all four rings is at most this. Owner's rule; threshold is a placeholder. */
export const FLYNN_LOW_WEIGHT = 10;

const DAMAGE_STATS = new Set(['Strength', 'Dexterity', 'Intelligence', 'Faith', 'Luck']);
const ringWeight = (rings: RingVersion[]) => rings.reduce((s, r) => s + r.weight, 0);

/** Every set of up to `max` rings; the first set reaching the best score wins, so fewer rings beat more on ties. */
function bestSet(candidates: RingVersion[], max: number, score: (rings: RingVersion[]) => number): RingVersion[] {
  let best: RingVersion[] = [];
  let bestScore = score(best);
  for (let size = 1; size <= Math.min(max, candidates.length); size++) {
    const pick = (start: number, set: RingVersion[]) => {
      if (set.length === size) {
        const s = score(set);
        if (s > bestScore + 1e-9) [best, bestScore] = [set, s];
        return;
      }
      for (let i = start; i < candidates.length; i++) pick(i + 1, [...set, candidates[i]]);
    };
    pick(0, []);
  }
  return best;
}

/** Ring sets use each ring's base (NG) version. Returns up to four ring versions. */
export function optimizeRings(goal: RingGoal, rings: RingInfo[], s: RingScore): RingVersion[] {
  const base = rings.map((r) => r.versions.find((v) => v.level === 0) ?? r.versions[0]);
  const named = (name: string) => base.find((v) => v.name === name)!;
  const has = (r: RingVersion, kinds: string[]) => r.effects.some((e) => kinds.includes(e.kind));
  const defenseScore = (set: RingVersion[]) => -meanTaken(takenRates(set, s.conditions));
  const ehp = (set: RingVersion[]) => s.hp(set) / meanTaken(takenRates(set, s.conditions));

  if (goal === 'damage') {
    const candidates = base.filter((r) => has(r, ['attackRate', 'damageDealt']) || r.effects.some((e) => e.kind === 'stat' && DAMAGE_STATS.has(e.stat)));
    return bestSet(candidates, 4, (set) => s.damage(set, damageRates(set, s.conditions, s.weight + ringWeight(set))));
  }
  if (goal === 'defense') return bestSet(base.filter((r) => has(r, ['damageTaken'])), 4, defenseScore);

  const fixed = [named("Lloyd's Sword Ring"), named("Lloyd's Shield Ring"), named('Chloranthy Ring')];
  const flynn = named("Flynn's Ring");
  if (s.weight + ringWeight([...fixed, flynn]) <= FLYNN_LOW_WEIGHT) return [...fixed, flynn];
  const options = base.filter((r) => !fixed.includes(r) && (has(r, ['damageTaken', 'maxHp']) || r.effects.some((e) => e.kind === 'stat' && e.stat === 'Vigor')));
  const fourth = options.reduce((a, b) => (ehp([...fixed, b]) > ehp([...fixed, a]) ? b : a));
  return [...fixed, fourth];
}
