import type { RingInfo, Stats } from './types';
import type { OtherStats, StartingClass } from './bestStats';

/** All nine stats. */
export type BuildStats = OtherStats & Stats;

/** In-game level-up menu order. */
export const BUILD_STATS: (keyof BuildStats)[] = ['vig', 'att', 'end', 'vit', 'str', 'dex', 'int', 'fth', 'lck'];

export interface WeaponSlot {
  weaponId: number;
  infusion: string;
  level: number;
}

export interface Build {
  className: string;
  stats: BuildStats;
  /** Right hand 1-3, left hand 1-3. */
  right: (WeaponSlot | null)[];
  left: (WeaponSlot | null)[];
  /** Ring version ids (RingInfo versions[].id), 4 slots. */
  rings: (number | null)[];
  gender: 'male' | 'female';
  /** No effect on any value yet. */
  hollowing: number;
  /** Requirements are checked with two-handed STR. */
  twoHanded: boolean;
  /** Buff spells and items by SpEffect id, in slot order (no gaps). */
  spells: number[];
  items: number[];
  /** Armor ids: head, chest, hands, legs. */
  armor: (number | null)[];
  /** Ammo ids: arrow 1, arrow 2, bolt 1, bolt 2. */
  ammo: (number | null)[];
  covenant: number | null;
}

/** Most attunement slots a character can have (also the most spells a build stores). */
export const MAX_SPELLS = 10;
export const MAX_ITEMS = 10;

export const classStats = (cls: StartingClass): BuildStats => ({ ...cls.otherStats, ...cls.stats });

const statSum = (s: BuildStats) => BUILD_STATS.reduce((sum, k) => sum + s[k], 0);

/**
 * Each level is one stat point. Source: every class in CharaInitParam has
 * stat total − soul level = 89 (build_data.py classes, checked in build.test.ts).
 */
export function soulLevel(cls: StartingClass, stats: BuildStats): number {
  return cls.soulLevel + statSum(stats) - statSum(classStats(cls));
}

/** RingInfo stat names (from SpEffectParam fields) to stat keys. */
const RING_STAT: Record<string, keyof BuildStats> = {
  Vigor: 'vig', Attunement: 'att', Endurance: 'end', Vitality: 'vit',
  Strength: 'str', Dexterity: 'dex', Intelligence: 'int', Faith: 'fth', Luck: 'lck',
};

export type RingVersion = RingInfo['versions'][number];

/** Flat stat bonuses of the equipped rings, added up. */
export function ringStatBonus(rings: RingVersion[]): Partial<BuildStats> {
  const bonus: Partial<BuildStats> = {};
  for (const r of rings) {
    for (const e of r.effects) {
      if (e.kind !== 'stat') continue;
      const key = RING_STAT[e.stat];
      if (key) bonus[key] = (bonus[key] ?? 0) + e.value;
    }
  }
  return bonus;
}

/** Stats with ring bonuses. Not capped at 99: unverified in game; AR curves stop at 99 anyway. */
export function withBonus(stats: BuildStats, bonus: Partial<BuildStats>): BuildStats {
  const out = { ...stats };
  for (const k of BUILD_STATS) out[k] += bonus[k] ?? 0;
  return out;
}

/**
 * Starting class that reaches these stats at the lowest soul level. Stats below
 * a class's start are raised to it. Ties keep the earlier class (menu order).
 */
export function optimalClass(classes: StartingClass[], stats: BuildStats): { cls: StartingClass; stats: BuildStats; soulLevel: number } {
  let best: { cls: StartingClass; stats: BuildStats; soulLevel: number } | null = null;
  for (const cls of classes) {
    const base = classStats(cls);
    const s = { ...stats };
    for (const k of BUILD_STATS) s[k] = Math.max(s[k], base[k]);
    const sl = soulLevel(cls, s);
    if (!best || sl < best.soulLevel) best = { cls, stats: s, soulLevel: sl };
  }
  return best!;
}

/**
 * Attunement values at which a new spell slot opens. Source: the community-documented
 * DS3 table (wikis); the thresholds are not in the extracted params. UNVERIFIED in game.
 */
const SLOT_THRESHOLDS = [10, 14, 18, 24, 30, 40, 50, 60, 80, 99];

/**
 * Spell slots for an Attunement value (ring stat bonus included) plus the rings'
 * extra slots (extracted SpEffectParam, ringInfo "slots" effects), at most MAX_SPELLS.
 */
export function attunementSlots(att: number, rings: RingVersion[]): number {
  const base = SLOT_THRESHOLDS.filter((t) => att >= t).length;
  const extra = rings.reduce((sum, r) => sum + r.effects.reduce((n, e) => n + (e.kind === 'slots' ? e.value : 0), 0), 0);
  return Math.min(MAX_SPELLS, base + extra);
}
