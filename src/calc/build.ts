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
}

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
