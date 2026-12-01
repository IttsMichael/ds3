import { describe, it, expect } from 'vitest';
import { applyBuff, catalystExamples, type CatalystParts } from './weaponBuff';
import { calculateAR } from './ar';
import { spellBuffParts } from './spellBuff';
import { weapons, weaponBuffs, lookupTables } from '../data';
import type { Stats } from './types';

const weapon = (name: string) => weapons.find((w) => w.name === name)!;
const buff = (name: string) => weaponBuffs.find((b) => b.name === name)!;

/** Long Sword +0 uninfused, one-handed, with a buff; Status screen AR. */
function shown(buffName: string, s: Partial<Stats>, catalyst?: [string, number]) {
  const stats: Stats = { str: 10, dex: 10, int: 30, fth: 30, lck: 10, ...s };
  const ar = calculateAR(weapon('Long Sword'), 'Normal', stats, 0, false, lookupTables);
  const parts: CatalystParts = catalyst ? spellBuffParts(weapon(catalyst[0]), 'Normal', stats, catalyst[1], lookupTables) : null;
  return applyBuff(ar, buff(buffName), parts).total;
}

/** Expected values are in-game Status screen readings by the project owner, 2026-12-01. */
describe('weapon buffs: in-game readings, Long Sword +0', () => {
  it('resins and bundles add their flat value (10/16, base 124)', () => {
    const dex16 = { dex: 16 };
    expect(shown('Gold Pine Resin', dex16)).toBe(219);
    expect(shown('Gold Pine Bundle', dex16)).toBe(244);
    expect(shown('Charcoal Pine Bundle', dex16)).toBe(234);
    expect(shown('Human Pine Resin', dex16)).toBe(219);
    expect(shown('Pale Pine Resin', dex16)).toBe(214);
  });

  it('Charcoal Pine Resin at 10/10: 120 → 205', () => {
    expect(shown('Charcoal Pine Resin', {})).toBe(205);
  });

  it('miracles scale with the FTH part only (30/30)', () => {
    expect(shown('Lightning Blade', {}, ["Yorshka's Chime", 0])).toBe(239);
    expect(shown('Darkmoon Blade', {}, ["Yorshka's Chime", 0])).toBe(239);
    expect(shown('Lightning Blade', {}, ["Saint's Talisman", 0])).toBe(238);
    expect(shown('Lightning Blade', {}, ['Sunless Talisman', 0])).toBe(239); // SB 147, FTH part 24.6
    expect(shown('Dark Blade', {}, ["Yorshka's Chime", 0])).toBe(227);
  });

  it('sorceries scale with the INT part (30/30)', () => {
    expect(shown('Crystal Magic Weapon', {}, ["Sorcerer's Staff", 10])).toBe(254);
    expect(shown('Crystal Magic Weapon', {}, ["Sorcerer's Staff", 0])).toBe(243);
    expect(shown('Crystal Magic Weapon', {}, ['Witchtree Branch', 0])).toBe(234);
    expect(shown('Magic Weapon', {}, ["Sorcerer's Staff", 0])).toBe(217);
  });

  it('Carthus Flame Arc multiplies the INT and FTH parts', () => {
    expect(shown('Carthus Flame Arc', {}, ['Pyromancy Flame', 0])).toBe(252);
    expect(shown('Carthus Flame Arc', { fth: 10 }, ['Pyromancy Flame', 0])).toBe(229);
    expect(shown('Carthus Flame Arc', { int: 10 }, ['Pyromancy Flame', 0])).toBe(229);
  });

  it('Blessed Weapon: physical × 1.075, same with any talisman', () => {
    expect(shown('Blessed Weapon', {}, ["Yorshka's Chime", 0])).toBe(129);
    expect(shown('Blessed Weapon', {}, ['Sunless Talisman', 0])).toBe(129);
  });

  it('total floors the unrounded sum (10/12: physical 122.12)', () => {
    expect(shown('Crystal Magic Weapon', { dex: 12 }, ["Sorcerer's Staff", 0])).toBe(244);
    expect(shown('Lightning Blade', { dex: 12 }, ["Saint's Talisman", 0])).toBe(239);
  });
});

describe('catalystExamples', () => {
  const catalysts = weapons.filter((w) => w.casts.length > 0);
  it('only catalysts of the spell kind, null below requirements, matches buffAmount', () => {
    const rows = catalystExamples(buff('Crystal Magic Weapon'), catalysts, [20, 40], lookupTables);
    expect(rows.every((r) => r.catalyst.casts.includes('sorcery'))).toBe(true);
    const staff = rows.find((r) => r.catalyst.name === "Sorcerer's Staff")!;
    expect(staff.values[0]).toBeNull(); // CMW needs 30 INT
    const parts = spellBuffParts(weapon("Sorcerer's Staff"), 'Normal', { str: 99, dex: 99, int: 40, fth: 40, lck: 10 }, 10, lookupTables);
    expect(staff.values[1]).toBeCloseTo(95 * (1 + parts.int / 100));
  });
});
