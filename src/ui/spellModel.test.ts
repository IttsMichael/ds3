import { describe, it, expect } from 'vitest';
import { SPELL_TYPES, filterSpells, nextSpellSort, sortSpells, spellRows } from './spellModel';
import { items, otherBuffs, spells, weaponBuffs } from '../data';

const buffSlugs = new Map([...weaponBuffs, ...otherBuffs].map((b) => [b.name, b.slug]));
const rows = spellRows(spells, items, buffSlugs);
const all = { types: SPELL_TYPES, search: '' };
const names = (rs: { name: string }[]) => rs.map((r) => r.name);

describe('spellRows', () => {
  it('every spell plus the throwables, throwables last', () => {
    const thrown = rows.filter((r) => r.type === 'Throwable');
    expect(rows).toHaveLength(spells.length + thrown.length);
    expect(names(thrown)).toEqual(expect.arrayContaining(['Firebomb', 'Throwing Knife', 'Lightning Urn', 'Church Guardian Shiv', 'Rope Black Firebomb']));
    expect(names(thrown)).not.toContain('Estus Flask');
    expect(rows.findIndex((r) => r.type === 'Throwable')).toBe(spells.length);
  });
  it('buff spells link to their buff page; others do not', () => {
    expect(rows.find((r) => r.name === 'Magic Weapon')!.buff).toBe('magic-weapon');
    expect(rows.find((r) => r.name === 'Soul Arrow')!.buff).toBeUndefined();
    expect(rows.filter((r) => r.buff)).toHaveLength(36);
  });
  it('Soul Arrow: 7 FP, 1 slot, 10 Int; Firebomb: 20 held, no FP', () => {
    expect(rows.find((r) => r.name === 'Soul Arrow')).toMatchObject({ type: 'Sorcery', fp: 7, slots: 1, int: 10, held: null });
    expect(rows.find((r) => r.name === 'Firebomb')).toMatchObject({ fp: null, int: null, held: 20 });
  });
});

describe('filter and sort', () => {
  it('by type and search words', () => {
    expect(filterSpells(rows, { ...all, types: ['Throwable'] }).every((r) => r.type === 'Throwable')).toBe(true);
    expect(names(filterSpells(rows, { ...all, search: 'heavy great' }))).toEqual(['Great Heavy Soul Arrow']);
  });
  it('rows without FP stay last either direction', () => {
    for (const dir of ['asc', 'desc'] as const) {
      const sorted = sortSpells(rows, { key: 'fp', dir });
      expect(sorted[sorted.length - 1].fp).toBeNull();
      expect(sorted[0].fp).not.toBeNull();
    }
  });
  it('clicking a header twice flips it', () => {
    expect(nextSpellSort(nextSpellSort(null, 'fp'), 'fp')).toEqual({ key: 'fp', dir: 'desc' });
  });
});
