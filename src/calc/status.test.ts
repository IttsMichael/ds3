import { describe, it, expect } from 'vitest';
import { calculateStatus } from './status';
import { weapons, lookupTables } from '../data';
import type { Stats, Weapon } from './types';

function weapon(name: string): Weapon {
  const w = weapons.find((x) => x.name === name);
  if (!w) throw new Error(`weapon ${name} not in data`);
  return w;
}

function status(name: string, infusion: string, lck: number, level: number) {
  const stats: Stats = { str: 10, dex: 10, int: 10, fth: 10, lck };
  return calculateStatus(weapon(name), infusion, stats, level, lookupTables);
}

/** Expected values are in-game readings by the project owner, 2026-11-29. */
describe('calculateStatus: in-game readings', () => {
  it('Long Sword Blood +10 at 30 LCK → 61 bleed', () => {
    expect(status('Long Sword', 'Blood', 30, 10)).toEqual({ bleed: 61 });
  });
});

describe('calculateStatus: rules', () => {
  it('uses the first effect slot when a status appears twice', () => {
    // Great Corvian Scythe has bleed 38 in slot 0 and 18 in slot 2 (SpEffectParam).
    expect(weapon('Great Corvian Scythe').infusions.Normal.statusByLevel[10].bleed).toBe(38);
  });

  it('weapons without status return nothing', () => {
    expect(status('Long Sword', 'Normal', 30, 10)).toEqual({});
  });

  it('bleed grows with luck, frost does not', () => {
    expect(status('Long Sword', 'Blood', 60, 10).bleed!).toBeGreaterThan(61);
    const frost = status('Irithyll Straight Sword', 'Normal', 10, 5).frost;
    expect(frost).toBeGreaterThan(0);
    expect(status('Irithyll Straight Sword', 'Normal', 99, 5).frost).toBe(frost);
  });

  it('infusions without luck scaling keep the base value', () => {
    // Raw keeps the luck coefficient but its reinforce luck rate is 0.
    const w = weapon('Uchigatana');
    const raw10 = lookupTables.reinforceParamWeapon[String(w.infusions.Raw.reinforceId + 10)];
    expect(raw10.scalingRates.lck).toBe(0);
    expect(status('Uchigatana', 'Raw', 99, 10).bleed).toBe(w.infusions.Raw.statusByLevel[10].bleed);
  });
});
