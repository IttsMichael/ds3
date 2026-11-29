import { describe, it, expect } from 'vitest';
import { calculateAR, levelForWeapon, floorDisplay } from './ar';
import { weapons, lookupTables } from '../data';
import type { Stats, Weapon } from './types';

function weapon(name: string): Weapon {
  const w = weapons.find((x) => x.name === name);
  if (!w) throw new Error(`weapon ${name} not in data`);
  return w;
}

function stats(str: number, dex: number, int = 10, fth = 10, lck = 10): Stats {
  return { str, dex, int, fth, lck };
}

function ar(name: string, infusion: string, s: Stats, level: number, twoHanding = false) {
  return calculateAR(weapon(name), infusion, s, level, twoHanding, lookupTables);
}

/**
 * Expected values are in-game readings (equipment menu) by the project owner,
 * 2026-11-29, unless noted otherwise. Do not change them to make a test pass.
 */
describe('calculateAR: in-game readings', () => {
  it('Long Sword +0, 20 STR / 20 DEX, one-handed → 138', () => {
    // Expected value from the first version of this test (source of the reading not recorded).
    const r = ar('Long Sword', 'Normal', stats(20, 20), 0);
    expect(r.perType.physical).toBe(138);
    expect(r.total).toBe(138);
  });

  it('paired: Sellsword Twinblades +10, 20/20 → 259 one-handed and two-handed', () => {
    expect(ar('Sellsword Twinblades', 'Normal', stats(20, 20), 10, false).total).toBe(259);
    expect(ar('Sellsword Twinblades', 'Normal', stats(20, 20), 10, true).total).toBe(259);
  });

  it('paired: Winged Knight Twinaxes +10, 14 STR / 12 DEX two-handed → 146 (STR requirement 20 not met)', () => {
    expect(ar('Winged Knight Twinaxes', 'Normal', stats(14, 12), 10, true).total).toBe(146);
  });

  it('Reinforced Club +10, 30 STR one-handed → 332 (exact value 332.99997 is floored)', () => {
    expect(ar('Reinforced Club', 'Normal', stats(30, 10), 10).total).toBe(332);
  });

  it('below requirement: Claymore +10, 10 STR / 20 DEX → 165', () => {
    expect(ar('Claymore', 'Normal', stats(10, 20), 10).total).toBe(165);
  });

  it('luck scaling: Hollow Long Sword +10, 10/10/10/10/30, not hollowed → 281', () => {
    expect(ar('Long Sword', 'Hollow', stats(10, 10, 10, 10, 30), 10).total).toBe(281);
  });
});

describe('calculateAR: rules', () => {
  it('requirement penalty only hits damage types scaled by the unmet stat', () => {
    // Battle Axe needs 12 STR. Chaos fire scales with INT/FTH only.
    const low = ar('Battle Axe', 'Chaos', stats(10, 10, 30, 30), 10);
    const met = ar('Battle Axe', 'Chaos', stats(12, 10, 30, 30), 10);
    expect(low.perType.fire).toBe(met.perType.fire);
    expect(low.perType.physical).toBeLessThan(met.perType.physical);
  });

  it('two-handing a normal weapon uses STR × 1.5, capped at 99', () => {
    const w = 'Zweihander';
    expect(ar(w, 'Normal', stats(20, 20), 10, true).total).toBe(ar(w, 'Normal', stats(30, 20), 10).total);
    expect(ar(w, 'Normal', stats(80, 20), 10, true).total).toBe(ar(w, 'Normal', stats(99, 20), 10).total);
  });

  it('two-handing lets STR × 1.5 meet the requirement', () => {
    // Zweihander needs 19 STR; 13 × 1.5 = 19.
    const oneHanded = ar('Zweihander', 'Normal', stats(13, 20), 10);
    const twoHanded = ar('Zweihander', 'Normal', stats(13, 20), 10, true);
    expect(twoHanded.total).toBeGreaterThan(oneHanded.total);
    expect(twoHanded.total).toBe(ar('Zweihander', 'Normal', stats(19, 20), 10).total);
  });

  it('total is the sum of floored per-type values', () => {
    const r = ar('Long Sword', 'Lightning', stats(30, 30, 30, 30), 10);
    expect(r.total).toBe(Object.values(r.perType).reduce((a, b) => a + b, 0));
    expect(r.perType.lightning).toBeGreaterThan(0);
  });

  it('rejects upgrade levels above the weapon maximum', () => {
    expect(weapon('Eleonora').maxUpgrade).toBe(5);
    expect(() => ar('Eleonora', 'Normal', stats(20, 20), 6)).toThrow(/max \+5/);
    expect(() => ar('Long Sword', 'Normal', stats(20, 20), 11)).toThrow();
    expect(() => ar('Long Sword', 'Normal', stats(20, 20), -1)).toThrow();
  });

  it('rejects infusions the weapon does not have', () => {
    expect(() => ar('Eleonora', 'Sharp', stats(20, 20), 5)).toThrow(/no Sharp/);
  });
});

describe('levelForWeapon', () => {
  it('maps a global level to half for +5 weapons, as soulsplanner does', () => {
    expect(levelForWeapon(weapon('Eleonora'), 10)).toBe(5);
    expect(levelForWeapon(weapon('Eleonora'), 7)).toBe(3);
    expect(levelForWeapon(weapon('Eleonora'), 1)).toBe(0);
    expect(levelForWeapon(weapon('Long Sword'), 7)).toBe(7);
  });
});

describe('floorDisplay', () => {
  it('absorbs binary noise but not real fractions', () => {
    expect(floorDisplay(225.99999999999997)).toBe(226);
    expect(floorDisplay(332.99997)).toBe(332);
    expect(floorDisplay(12.5)).toBe(12);
  });
});
