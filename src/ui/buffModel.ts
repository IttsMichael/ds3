import type { WeaponBuff } from '../calc/types';
import { buffKind, buffScaling } from './labels';

/** Filter values: types as buffKind shows them, scaling as buffScaling shows it. */
export const BUFF_KINDS = ['Consumable', 'Sorcery', 'Pyromancy', 'Miracle'];
export const BUFF_SCALES = ['INT', 'FTH', 'INT × FTH', '–'];

export type BuffSortKey = 'name' | 'kind' | 'effect' | 'scales' | 'duration' | 'int' | 'fth' | 'fp' | 'slots';
export interface BuffSort {
  key: BuffSortKey;
  dir: 'asc' | 'desc';
}

export interface BuffFilters {
  kinds: string[];
  scales: string[];
  search: string;
}

/** Search words must all appear in the name; type and scaling must be ticked. */
export function filterBuffs(buffs: WeaponBuff[], f: BuffFilters): WeaponBuff[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  return buffs.filter((b) => f.kinds.includes(buffKind(b)) && f.scales.includes(buffScaling(b)) && words.every((w) => b.name.toLowerCase().includes(w)));
}

/** Sort value; null (no value, e.g. FP of a resin) always goes last. */
function value(b: WeaponBuff, key: BuffSortKey): number | string | null {
  switch (key) {
    case 'name': return b.name;
    case 'kind': return BUFF_KINDS.indexOf(buffKind(b));
    case 'effect': return b.element ? b.base : b.status ? b.status.buildup : b.physRate !== 1 ? b.physRate : null;
    case 'scales': return BUFF_SCALES.indexOf(buffScaling(b));
    case 'duration': return b.duration;
    case 'int': return b.kind === 'consumable' ? null : b.requirements.int;
    case 'fth': return b.kind === 'consumable' ? null : b.requirements.fth;
    case 'fp': return b.fpCost;
    case 'slots': return b.slots;
  }
}

/** Stable sort; data order (consumables, sorceries, pyromancy, miracles) without a sort. */
export function sortBuffs(buffs: WeaponBuff[], sort: BuffSort | null): WeaponBuff[] {
  if (!sort) return buffs;
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...buffs].sort((a, b) => {
    const x = value(a, sort.key), y = value(b, sort.key);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}

/** First click: names, types and requirements low first, everything else high first; same column flips. */
export function nextBuffSort(current: BuffSort | null, key: BuffSortKey): BuffSort {
  if (current?.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: ['name', 'kind', 'scales', 'int', 'fth', 'fp', 'slots'].includes(key) ? 'asc' : 'desc' };
}
