import { describe, it, expect } from 'vitest';
import { weapons, lookupTables } from '../data';
import { TYPICAL_ENEMY } from '../calc/defense';
import {
  buildRows,
  filterRows,
  groupRows,
  nextSort,
  bestByForSort,
  sortRows,
  weaponTypes,
  INFUSION_ORDER,
  type Filters,
} from './tableModel';

const settings = { stats: { str: 10, dex: 10, int: 10, fth: 10, lck: 10 }, level: 10, twoHanding: false, enemy: TYPICAL_ENEMY, enemyOnAR: false };
const rows = buildRows(weapons, settings, lookupTables);
const allFilters = (): Filters => ({
  groups: new Set(weaponTypes(weapons)),
  infusions: new Set(INFUSION_ORDER),
  effectiveOnly: false,
  buffableOnly: false,
  bestOnly: false,
  search: '',
});

describe('buildRows', () => {
  it('has one row per weapon and existing infusion', () => {
    const expected = weapons.reduce((n, w) => n + Object.keys(w.infusions).length, 0);
    expect(rows.length).toBe(expected);
  });

  it('uses each weapon’s own level (+5 weapons at half)', () => {
    expect(rows.find((r) => r.weapon.name === 'Eleonora')!.level).toBe(5);
    expect(rows.find((r) => r.weapon.name === 'Long Sword')!.level).toBe(10);
  });

  it('shows scaling only for stats that affect the weapon', () => {
    const ls = rows.find((x) => x.weapon.name === 'Long Sword' && x.infusion === 'Normal')!;
    expect(ls.weapon.infusions.Normal.scaling.lck).toBeGreaterThan(0); // unused luck coefficient
    expect(ls.scaling.lck.grade).toBeNull();
    expect(ls.scaling.str.grade).toBe('C');
    const hollow = rows.find((x) => x.weapon.name === 'Long Sword' && x.infusion === 'Hollow')!;
    expect(hollow.scaling.lck.grade).not.toBeNull();
    const blood = rows.find((x) => x.weapon.name === 'Uchigatana' && x.infusion === 'Blood')!;
    expect(blood.scaling.lck.grade).not.toBeNull(); // luck raises bleed
  });

  it('marks unmet requirements', () => {
    const r = rows.find((x) => x.weapon.name === 'Claymore' && x.infusion === 'Normal')!;
    expect([...r.unmet]).toEqual(['str', 'dex']);
  });
});

describe('filterRows', () => {
  it('filters by group and infusion', () => {
    const f = { ...allFilters(), groups: new Set(['Katana']), infusions: new Set(['Sharp']) };
    const out = filterRows(rows, f);
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((r) => r.weapon.weaponType === 'Katana' && r.infusion === 'Sharp')).toBe(true);
  });

  it('effective only hides weapons whose requirements are not met', () => {
    const out = filterRows(rows, { ...allFilters(), effectiveOnly: true });
    expect(out.some((r) => r.weapon.name === 'Claymore')).toBe(false);
    expect(out.some((r) => r.weapon.name === 'Long Sword')).toBe(true);
  });

  it('buffable only uses the buffable flag', () => {
    const out = filterRows(rows, { ...allFilters(), buffableOnly: true });
    expect(out.some((r) => r.weapon.name === 'Butcher Knife')).toBe(false);
    expect(out.some((r) => r.weapon.name === "Dragonslayer's Axe")).toBe(true);
    expect(out.every((r) => r.weapon.infusions[r.infusion].buffable)).toBe(true);
  });

  it('buffable only with best only picks the best buffable infusion', () => {
    const out = filterRows(rows, { ...allFilters(), buffableOnly: true, bestOnly: true });
    const ls = rows.filter((r) => r.weapon.name === 'Long Sword' && r.weapon.infusions[r.infusion].buffable);
    const best = out.find((r) => r.weapon.name === 'Long Sword')!;
    expect(best.weapon.infusions[best.infusion].buffable).toBe(true);
    expect(best.ar.total).toBe(Math.max(...ls.map((r) => r.ar.total)));
  });

  it('best only keeps one row per weapon with the highest total', () => {
    const out = filterRows(rows, { ...allFilters(), bestOnly: true });
    expect(new Set(out.map((r) => r.weapon.id)).size).toBe(out.length);
    const ls = rows.filter((r) => r.weapon.name === 'Long Sword');
    const best = out.find((r) => r.weapon.name === 'Long Sword')!;
    expect(best.ar.total).toBe(Math.max(...ls.map((r) => r.ar.total)));
  });

  it('best only by DPS keeps the infusion with the highest DPS', () => {
    const out = filterRows(rows, { ...allFilters(), bestOnly: true, bestBy: 'dps' });
    const ls = rows.filter((r) => r.weapon.name === 'Long Sword');
    const best = out.find((r) => r.weapon.name === 'Long Sword')!;
    expect(best.dps!.dps).toBe(Math.max(...ls.map((r) => r.dps!.dps)));
  });

  it('best infusion follows the sort: DPS only when sorting by DPS', () => {
    expect(bestByForSort({ key: 'dps', dir: 'desc' })).toBe('dps');
    expect(bestByForSort({ key: 'dps', dir: 'asc' })).toBe('dps');
    expect(bestByForSort({ key: 'ar.total', dir: 'desc' })).toBe('ar');
    expect(bestByForSort(null)).toBe('ar');
  });

  it('search matches every word in name and infusion', () => {
    const out = filterRows(rows, { ...allFilters(), search: 'sharp uchi' });
    expect(out.map((r) => `${r.weapon.name} ${r.infusion}`)).toEqual(['Uchigatana Sharp']);
  });
});

describe('sorting', () => {
  it('first click uses the column default, second click flips', () => {
    expect(nextSort(null, 'ar.total')).toEqual({ key: 'ar.total', dir: 'desc' });
    expect(nextSort(null, 'name')).toEqual({ key: 'name', dir: 'asc' });
    expect(nextSort({ key: 'ar.total', dir: 'desc' }, 'ar.total')).toEqual({ key: 'ar.total', dir: 'asc' });
    expect(nextSort({ key: 'ar.total', dir: 'desc' }, 'req.str')).toEqual({ key: 'req.str', dir: 'asc' });
  });

  it('sorts numbers both ways and puts missing values last', () => {
    const desc = sortRows(rows, { key: 'spellBuff', dir: 'desc' });
    const asc = sortRows(rows, { key: 'spellBuff', dir: 'asc' });
    expect(desc[0].spellBuff!).toBeGreaterThanOrEqual(desc[1].spellBuff!);
    expect(asc[0].spellBuff!).toBeLessThanOrEqual(asc[1].spellBuff!);
    expect(desc[desc.length - 1].spellBuff).toBeNull();
    expect(asc[asc.length - 1].spellBuff).toBeNull();
  });

  it('without a sort uses the game menu order', () => {
    const out = sortRows(rows, null);
    for (let i = 1; i < out.length; i++) expect(out[i].weapon.sortId).toBeGreaterThanOrEqual(out[i - 1].weapon.sortId);
  });
});

describe('groupRows', () => {
  it('keeps the sort inside each weapon class, classes in menu order', () => {
    const sorted = sortRows(rows, { key: 'ar.total', dir: 'desc' });
    const groups = groupRows(sorted, true);
    expect(groups.map((g) => g.type)).toEqual(weaponTypes(weapons));
    for (const g of groups) {
      for (let i = 1; i < g.rows.length; i++) expect(g.rows[i].ar.total).toBeLessThanOrEqual(g.rows[i - 1].ar.total);
    }
  });

  it('one unnamed group when groups are off', () => {
    expect(groupRows(rows, false)).toEqual([{ type: null, rows }]);
  });
});
