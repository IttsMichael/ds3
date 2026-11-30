import { describe, it, expect } from 'vitest';
import { damageAfterDefense, damageAgainst, hitDamage, NO_DEFENSE } from './defense';
import { calculateAR, DAMAGE_TYPES } from './ar';
import { weapons, lookupTables, enemies, attackChains } from '../data';
import type { ChainName, Enemy } from './types';

describe('damageAfterDefense', () => {
  it('follows the curve at its breakpoints', () => {
    expect(damageAfterDefense(10, 100)).toBeCloseTo(1); // r = 0.1: 10%
    expect(damageAfterDefense(100, 100)).toBeCloseTo(40); // r = 1: 19.2/49 × 0.875² + 0.1 = 0.4
    expect(damageAfterDefense(250, 100)).toBeCloseTo(175); // r = 2.5: 70%
    expect(damageAfterDefense(800, 100)).toBeCloseTo(720); // r = 8: 90%
    expect(damageAfterDefense(2000, 100)).toBeCloseTo(1800);
  });

  it('is continuous where the pieces meet', () => {
    for (const r of [0.125, 1, 2.5, 8]) {
      expect(damageAfterDefense(r * 100 - 1e-6, 100)).toBeCloseTo(damageAfterDefense(r * 100 + 1e-6, 100), 4);
    }
  });

  it('no defense or no attack', () => {
    expect(damageAfterDefense(300, 0)).toBe(300);
    expect(damageAfterDefense(0, 100)).toBe(0);
  });
});

describe('hitDamage', () => {
  const enemy: Enemy = {
    name: 'test',
    defense: [100, 100, 100, 100, 100],
    // standard, slash, strike, thrust, magic, fire, lightning, dark
    multiplier: [1, 0.5, 2, 1, 1, 0.8, 1, 1],
  };

  it('uses the physical multiplier of the hit\'s physical type', () => {
    const ar = [250, 0, 0, 0, 0];
    expect(hitDamage(ar, [100, 0, 0, 0, 0, 1], enemy)).toBeCloseTo(175 * 0.5); // slash
    expect(hitDamage(ar, [100, 0, 0, 0, 0, 2], enemy)).toBeCloseTo(175 * 2); // strike
  });

  it('reduces each damage type separately, then applies its multiplier', () => {
    // 250 physical (standard) + 100 fire, both 100% motion value
    expect(hitDamage([250, 0, 100, 0, 0], [100, 100, 100, 100, 100, 0], enemy)).toBeCloseTo(175 + 40 * 0.8);
  });

  it('applies the motion value before defense', () => {
    // 500 × 50% = 250 → 175
    expect(hitDamage([500, 0, 0, 0, 0], [50, 50, 50, 50, 50, 0], enemy)).toBeCloseTo(175);
  });

  it('without defense is AR × motion value', () => {
    expect(hitDamage([200, 0, 100, 0, 0], [113, 113, 113, 113, 113, 0], NO_DEFENSE)).toBeCloseTo(339);
  });
});

describe('damageAgainst', () => {
  const enemy: Enemy = {
    name: 'test',
    defense: [100, 100, 100, 100, 100],
    multiplier: [1, 0.5, 1, 1, 1, 0.8, 1, 1],
  };
  const values = { physical: 250, magic: 0, fire: 100, lightning: 0, dark: 0 };
  const ar = { total: 350, perType: values, exact: values };

  it('gives each damage type after defense and absorption, floored, and their sum', () => {
    // physical 250 → 175, slash × 0.5 = 87.5 → 87; fire 100 → 40 × 0.8 = 32
    const r = damageAgainst(ar, 1, enemy);
    expect(r.perType).toEqual({ physical: 87, magic: 0, fire: 32, lightning: 0, dark: 0 });
    expect(r.total).toBe(119);
  });

  it('uses the weapon\'s physical type', () => {
    expect(damageAgainst(ar, 0, enemy).perType.physical).toBe(175);
  });

  it('without defense equals the attack power', () => {
    expect(damageAgainst(ar, 0, NO_DEFENSE).perType).toEqual(ar.perType);
  });
});

/** Expected values are in-game readings by the project owner, 2026-11-30. */
describe('damage against Iudex Gundyr: in-game readings', () => {
  // Long Sword +0 uninfused, one-handed, Str 13 / Dex 12 (menu AR 124), NG, first phase, no counter hit
  const longSword = weapons.find((w) => w.name === 'Long Sword')!;
  const iudex = enemies.find((e) => e.name === 'Iudex Gundyr')!;
  const ar = calculateAR(longSword, 'Normal', { str: 13, dex: 12, int: 9, fth: 9, lck: 7 }, 0, false, lookupTables);
  const firstHit = (chain: 'oneHandR1' | 'oneHandR2') => attackChains[String(longSword.id)][chain]!.steps[0].hits[0];
  const shown = (mv: number[]) => Math.floor(hitDamage(DAMAGE_TYPES.map((t) => ar.exact[t]), mv, iudex));

  it('menu AR is 124', () => {
    expect(ar.total).toBe(124);
  });

  it('first 1H R1 deals 52', () => {
    expect(shown(firstHit('oneHandR1'))).toBe(52);
  });

  it('first 1H R2 deals 64', () => {
    expect(shown(firstHit('oneHandR2'))).toBe(64);
  });
});

/** Expected values are in-game readings by the project owner, 2026-11-30 (Vordt, NG, first attack from standing). */
describe('damage against Vordt of the Boreal Valley: in-game readings', () => {
  const vordt = enemies.find((e) => e.name === 'Vordt of the Boreal Valley')!;
  // [weapon, infusion, upgrade, str, dex, chain, two-handed, menu AR (physical + other), shown damage per hit]
  const cases: [string, string, number, number, number, ChainName, boolean, number, number[]][] = [
    ['Long Sword', 'Normal', 0, 13, 12, 'oneHandR1', false, 124, [39]], // area scaling (defense 101.3)
    ['Dagger', 'Normal', 0, 10, 12, 'oneHandR1', false, 89, [18]], // AR below defense
    ['Long Sword', 'Normal', 10, 40, 40, 'oneHandR1', false, 416, [216]], // high AR; unrounded AR, floored
    ['Club', 'Normal', 0, 12, 10, 'oneHandR1', false, 118, [45]], // strike
    ['Uchigatana', 'Normal', 0, 11, 16, 'oneHandR1', false, 130, [40]], // slash; unrounded AR, floored
    ['Long Sword', 'Fire', 0, 13, 12, 'oneHandR1', false, 186, [48]], // physical + fire, each reduced separately
    ['Long Sword', 'Normal', 0, 13, 12, 'twoHandR1', true, 130, [45]], // two-handed Str and 2H motion value
    ['Scimitar', 'Normal', 0, 10, 13, 'oneHandR2', false, 103, [10, 17]], // R2 with two hits (shown as 27)
    ['Sellsword Twinblades', 'Normal', 0, 10, 16, 'dualL1', true, 113, [21, 21]], // dual L1, both blades (42)
  ];

  for (const [name, infusion, level, str, dex, chain, twoHanded, menuAR, shown] of cases) {
    it(`${name} ${infusion} +${level} at ${str}/${dex}, ${chain}: AR ${menuAR}, ${shown.join(' + ')}`, () => {
      const w = weapons.find((x) => x.name === name)!;
      const ar = calculateAR(w, infusion, { str, dex, int: 9, fth: 9, lck: 7 }, level, twoHanded, lookupTables);
      expect(ar.total).toBe(menuAR);
      const values = DAMAGE_TYPES.map((t) => ar.exact[t]);
      const hits = attackChains[String(w.id)][chain]!.steps[0].hits;
      expect(hits.map((mv) => Math.floor(hitDamage(values, mv, vordt)))).toEqual(shown);
    });
  }

  it('Fists get the two-handed Str bonus (menu AR 46 one-handed, 56 two-handed at Str 12)', () => {
    const fists = weapons.find((x) => x.name === 'Fists')!;
    const at = (two: boolean) => calculateAR(fists, 'Normal', { str: 12, dex: 10, int: 9, fth: 9, lck: 7 }, 0, two, lookupTables).total;
    expect([at(false), at(true)]).toEqual([46, 56]);
  });
});
