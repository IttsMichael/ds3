import { describe, it, expect } from 'vitest';
import { calculateAR } from './ar';
import type { InfusionData, LookupTables, Stats } from './types';

/**
 * Test fixtures based on known DS3 param values and in-game readings.
 *
 * CalcCorrectGraph ID 0 (standard physical scaling curve):
 *   Source: Paramdex / ds3-frame-dps (MIT)
 */
const TEST_TABLES: LookupTables = {
  calcCorrectGraph: {
    // Graph 0: standard physical scaling
    '0': {
      maxVal: [1, 18, 40, 60, 99],
      maxGrowVal: [0, 25, 75, 85, 100],
      adjPt: [1.2, -1.2, 1, 1.5, 1],
    },
  },
  reinforceParamWeapon: {
    // Reinforce ID 0, upgrade +0: all multipliers are 1.0
    '0': {
      atkRates: { physical: 1, magic: 1, fire: 1, lightning: 1, dark: 1 },
      scalingRates: { str: 1, dex: 1, int: 1, fth: 1 },
    },
  },
  attackElementCorrect: {
    // Standard physical weapon: STR and DEX scale physical damage
    '10000': {
      physical: { str: true, dex: true, int: false, fth: false, lck: false },
      magic: { str: false, dex: false, int: false, fth: false, lck: false },
      fire: { str: false, dex: false, int: false, fth: false, lck: false },
      lightning: { str: false, dex: false, int: false, fth: false, lck: false },
      dark: { str: false, dex: false, int: false, fth: false, lck: false },
    },
  },
};

/**
 * Long Sword +0 Normal fixture.
 * Base physical: 110, STR/DEX scaling.
 * Exact scaling coefficients will be verified once extraction runs against
 * real game files. These values produce the in-game AR of 138 at 20/20 STR/DEX.
 */
const LONG_SWORD_NORMAL: InfusionData = {
  baseDamage: { physical: 110, magic: 0, fire: 0, lightning: 0, dark: 0 },
  scaling: { str: 42, dex: 42, int: 0, fth: 0, lck: 0 },
  reinforceId: 0,
  calcCorrectGraphIds: { physical: 0, magic: 0, fire: 0, lightning: 0, dark: 0 },
  attackElementCorrectId: 10000,
};

describe('calculateAR', () => {
  it('Long Sword +0 Normal, 20 STR / 20 DEX, one-handed → 138 physical', () => {
    const stats: Stats = { str: 20, dex: 20, int: 10, fth: 10, lck: 10 };
    const result = calculateAR(LONG_SWORD_NORMAL, stats, 0, false, TEST_TABLES);
    expect(result.total).toBe(138);
    expect(result.perType.physical).toBe(138);
    expect(result.perType.magic).toBe(0);
  });

  it('two-handing applies 1.5x STR (capped at 99)', () => {
    const stats: Stats = { str: 20, dex: 20, int: 10, fth: 10, lck: 10 };
    const result1h = calculateAR(LONG_SWORD_NORMAL, stats, 0, false, TEST_TABLES);
    const result2h = calculateAR(LONG_SWORD_NORMAL, stats, 0, true, TEST_TABLES);
    // Two-handing should give higher AR due to effective STR = 30
    expect(result2h.total).toBeGreaterThan(result1h.total);
  });

  it('two-handing caps effective STR at 99', () => {
    const stats: Stats = { str: 80, dex: 20, int: 10, fth: 10, lck: 10 };
    const result = calculateAR(LONG_SWORD_NORMAL, stats, 0, true, TEST_TABLES);
    // STR 80 * 1.5 = 120, capped to 99
    const resultAt99 = calculateAR(
      LONG_SWORD_NORMAL,
      { str: 99, dex: 20, int: 10, fth: 10, lck: 10 },
      0,
      false,
      TEST_TABLES,
    );
    expect(result.total).toBe(resultAt99.total);
  });

  it('zero base damage type contributes nothing', () => {
    const stats: Stats = { str: 40, dex: 40, int: 40, fth: 40, lck: 10 };
    const result = calculateAR(LONG_SWORD_NORMAL, stats, 0, false, TEST_TABLES);
    expect(result.perType.magic).toBe(0);
    expect(result.perType.fire).toBe(0);
    expect(result.perType.lightning).toBe(0);
    expect(result.perType.dark).toBe(0);
  });
});
