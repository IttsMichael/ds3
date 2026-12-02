import type { QuickItem, Spell } from '../calc/types';

export const SPELL_TYPES = ['Sorcery', 'Pyromancy', 'Miracle', 'Throwable'];

export interface SpellRow {
  slug: string;
  name: string;
  type: string;
  int: number | null;
  fth: number | null;
  fp: number | null;
  slots: number | null;
  /** How many you can hold; null for spells. */
  held: number | null;
  /** Slug of its Buffs page entry, if it is a buff. */
  buff?: string;
  /** Game menu order. */
  order: number;
}

const TYPE: Record<Spell['school'], string> = { sorcery: 'Sorcery', pyromancy: 'Pyromancy', miracle: 'Miracle' };

export function spellRows(spells: Spell[], items: QuickItem[], buffSlugs: Map<string, string>): SpellRow[] {
  const none = { int: null, fth: null, fp: null, slots: null, held: null };
  return [
    ...spells.map((s) => ({ ...none, slug: s.slug, name: s.name, type: TYPE[s.school], int: s.int, fth: s.fth, fp: s.fp, slots: s.slots, buff: buffSlugs.get(s.name), order: s.sortId })),
    // throwables after every spell
    ...items.filter((i) => i.throwable).map((i) => ({ ...none, slug: i.slug, name: i.name, type: 'Throwable', held: i.maxCount, buff: buffSlugs.get(i.name), order: 1e9 + i.sortId })),
  ].sort((a, b) => a.order - b.order);
}

export type SpellSortKey = 'name' | 'type' | 'int' | 'fth' | 'fp' | 'slots' | 'held';
export interface SpellSort {
  key: SpellSortKey;
  dir: 'asc' | 'desc';
}

export function filterSpells(rows: SpellRow[], f: { types: string[]; search: string }): SpellRow[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => f.types.includes(r.type) && words.every((w) => r.name.toLowerCase().includes(w)));
}

const value = (r: SpellRow, key: SpellSortKey): number | string | null => (key === 'type' ? SPELL_TYPES.indexOf(r.type) : r[key]);

/** Rows without the value (spells' held count, throwables' FP) stay last either direction. */
export function sortSpells(rows: SpellRow[], sort: SpellSort | null): SpellRow[] {
  if (!sort) return rows;
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = value(a, sort.key), y = value(b, sort.key);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}

export function nextSpellSort(current: SpellSort | null, key: SpellSortKey): SpellSort {
  if (current?.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'held' ? 'desc' : 'asc' };
}
