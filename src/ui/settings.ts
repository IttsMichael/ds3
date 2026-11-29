import type { Stats } from '../calc/types';
import type { Sort } from './tableModel';
import { INFUSION_ORDER } from './tableModel';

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
};

const KEY = 'ds3-toolkit.calculator.v1';

/** Per-browser convenience only; falls back to defaults if storage is unavailable. */
export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const saved = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULT_SETTINGS, ...saved, stats: { ...DEFAULT_SETTINGS.stats, ...saved.stats } };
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
