import type { Enemy, Stats } from '../calc/types';
import { TYPICAL_ENEMY } from '../calc/defense';
import type { Sort } from './tableModel';
import { INFUSION_ORDER } from './tableModel';
import { BUFF_CATEGORIES, BUFF_SCALES, BUFF_TYPES, type BuffSort } from './buffModel';
import { RING_CATEGORIES, type RingSort } from './ringModel';

export interface Settings {
  stats: Stats;
  level: number;
  twoHanding: boolean;
  effectiveOnly: boolean;
  buffableOnly: boolean;
  bestOnly: boolean;
  showGroups: boolean;
  /** Weapon classes shown; null = all (also covers classes added later). */
  groups: string[] | null;
  infusions: string[];
  search: string;
  sort: Sort | null;
  /** Target for DPS. */
  enemy: Enemy;
  /** Also show attack power as damage against the enemy. */
  enemyOnAR: boolean;
  /** Best-stats search: starting class and free points for the five damage stats. */
  build: BuildSettings;
  /** Weapon ids whose page has the best-stats section open. */
  bestStatsOpen: number[];
  /** Best-stats search counts the best resin or bundle (buffable infusions). */
  buffs: boolean;
  /** …and buff spells cast from a catalyst, whose stats then count too. */
  spellBuffs: boolean;
  /** Buffs page: ticked categories, types and scaling, search and sort. */
  buffCategories: string[];
  buffTypes: string[];
  buffScales: string[];
  buffSearch: string;
  buffSort: BuffSort | null;
  /** Rings page: ticked categories, NG+ versions shown, search and sort. */
  ringCategories: string[];
  ringNgPlus: boolean;
  ringSearch: string;
  ringSort: RingSort | null;
}

export interface BuildSettings {
  className: string;
  /** Free levels for STR/DEX/INT/FTH/LCK on top of the class start. */
  points: number;
}

export const DEFAULT_SETTINGS: Settings = {
  stats: { str: 20, dex: 20, int: 10, fth: 10, lck: 10 },
  level: 10,
  twoHanding: false,
  effectiveOnly: false,
  buffableOnly: false,
  bestOnly: true,
  showGroups: true,
  groups: null,
  infusions: [...INFUSION_ORDER],
  search: '',
  sort: { key: 'ar.total', dir: 'desc' },
  enemy: TYPICAL_ENEMY,
  enemyOnAR: false,
  build: { className: 'Deprived', points: 60 },
  bestStatsOpen: [],
  buffs: true,
  spellBuffs: false,
  buffCategories: [...BUFF_CATEGORIES],
  buffTypes: [...BUFF_TYPES],
  buffScales: [...BUFF_SCALES],
  buffSearch: '',
  buffSort: null,
  ringCategories: [...RING_CATEGORIES],
  ringNgPlus: false,
  ringSearch: '',
  ringSort: null,
};

const KEY = 'ds3-toolkit.calculator.v1';

/** Per-browser convenience only; falls back to defaults if storage is unavailable. */
export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const saved = JSON.parse(raw) as Partial<Settings>;
    const enemy = isEnemy(saved.enemy) ? saved.enemy : DEFAULT_SETTINGS.enemy;
    return { ...DEFAULT_SETTINGS, ...saved, stats: { ...DEFAULT_SETTINGS.stats, ...saved.stats }, enemy, build: { ...DEFAULT_SETTINGS.build, ...saved.build }, bestStatsOpen: Array.isArray(saved.bestStatsOpen) ? saved.bestStatsOpen : [] };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // storage blocked (private mode etc.): settings just are not remembered
  }
}

/** Saved data may be old or edited by hand: check the enemy's shape. */
function isEnemy(e: unknown): e is Enemy {
  const x = e as Enemy | undefined;
  const numbers = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v));
  return !!x && typeof x.name === 'string' && numbers(x.defense, 5) && numbers(x.multiplier, 8);
}
