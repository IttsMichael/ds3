import { describe, it, expect } from 'vitest';
import { ringInfo, weapons, lookupTables, classes } from '../data';
import { calculateAR } from './ar';
import { classStats, ringStatBonus, withBonus } from './build';
import { maxHp } from './player';
import {
  FLYNN_FULL_WEIGHT, NO_CONDITIONS, absorptionWithRings, damageRates, maxHpRate, optimizeRings, ringDamage, takenRates,
  type RingScore,
} from './rings';

// Expected values are the extracted SpEffectParam rates (ringInfo.json), not in-game readings.
const ring = (name: string) => ringInfo.flatMap((r) => r.versions).find((v) => v.name === name)!;
const names = (rs: { name: string }[]) => rs.map((r) => r.name).sort();

describe('ring rates', () => {
  it('conditions switch Tearstone and Lloyd rings on', () => {
    const rs = [ring('Red Tearstone Ring'), ring("Lloyd's Sword Ring")];
    expect(damageRates(rs, NO_CONDITIONS, 0).physical).toBe(1);
    expect(damageRates(rs, { ...NO_CONDITIONS, lowHp: true }, 0).fire).toBeCloseTo(1.2);
    expect(damageRates(rs, { ...NO_CONDITIONS, fullHp: true }, 0).dark).toBeCloseTo(1.1);
  });

  it('PvP uses the multiplayer value; rates multiply', () => {
    const rs = [ring('Fire Clutch Ring'), ring("Lloyd's Sword Ring")];
    const c = { ...NO_CONDITIONS, fullHp: true };
    expect(damageRates(rs, c, 0).fire).toBeCloseTo(1.15 * 1.1);
    expect(damageRates(rs, { ...c, pvp: true }, 0).fire).toBeCloseTo(1.08 * 1.1);
    expect(takenRates([ring('Fire Clutch Ring')], { ...NO_CONDITIONS, pvp: true }).physical).toBeCloseTo(1.15);
    // no multiplayer value: same in PvP
    expect(takenRates([ring('Carthus Bloodring')], { ...NO_CONDITIONS, pvp: true }).magic).toBeCloseTo(1.3);
  });

  it("Flynn's Ring only at full bonus weight", () => {
    expect(damageRates([ring("Flynn's Ring")], NO_CONDITIONS, FLYNN_FULL_WEIGHT).physical).toBeCloseTo(1.15);
    expect(damageRates([ring("Flynn's Ring")], NO_CONDITIONS, FLYNN_FULL_WEIGHT + 0.1).physical).toBe(1);
  });

  it('damage floors per type; absorption combines like armor', () => {
    expect(ringDamage({ physical: 301, magic: 0, fire: 100, lightning: 0, dark: 0 }, { physical: 1.1, magic: 1, fire: 1.15, lightning: 1, dark: 1 }))
      .toEqual({ perType: { physical: 331, magic: 0, fire: 114, lightning: 0, dark: 0 }, total: 445 });
    expect(absorptionWithRings(20, 0.8)).toBeCloseTo(36);
    expect(maxHpRate([ring('Life Ring'), ring('Ring of Favor')])).toBeCloseTo(1.07 * 1.03);
  });
});

describe('optimize rings', () => {
  const knight = classes.find((c) => c.name === 'Knight')!;
  const claymore = weapons.find((w) => w.name === 'Claymore')!;
  const stats = { ...classStats(knight), vig: 30, str: 30, dex: 30 };
  const score = (weight: number, conditions = NO_CONDITIONS): RingScore => ({
    damage: (rs, rates) => ringDamage(calculateAR(claymore, 'Heavy', withBonus(stats, ringStatBonus(rs)), 10, false, lookupTables).perType, rates).total,
    hp: (rs) => maxHp(lookupTables.calcCorrectGraph, stats.vig + (ringStatBonus(rs).vig ?? 0)) * maxHpRate(rs),
    conditions,
    weight,
  });

  it('only base (NG) versions', () => {
    for (const goal of ['damage', 'defense', 'mix'] as const) {
      for (const r of optimizeRings(goal, ringInfo, score(30))) expect(r.level).toBe(0);
    }
  });

  it('damage: Heavy Claymore takes the Strength ring; Red Tearstone only with low HP', () => {
    const plain = names(optimizeRings('damage', ringInfo, score(30)));
    expect(plain).toContain("Knight's Ring");
    expect(plain).not.toContain('Red Tearstone Ring');
    expect(names(optimizeRings('damage', ringInfo, score(30, { ...NO_CONDITIONS, lowHp: true })))).toContain('Red Tearstone Ring');
  });

  it('defense: Lloyd\'s Shield only with full HP', () => {
    expect(names(optimizeRings('defense', ringInfo, score(30)))).not.toContain("Lloyd's Shield Ring");
    expect(names(optimizeRings('defense', ringInfo, score(30, { ...NO_CONDITIONS, fullHp: true })))).toContain("Lloyd's Shield Ring");
  });

  it("mix: both Lloyd's, Chloranthy, then Flynn's when light, else the best HP/defense ring", () => {
    const fixed = ["Lloyd's Sword Ring", "Lloyd's Shield Ring", 'Chloranthy Ring'];
    expect(names(optimizeRings('mix', ringInfo, score(1)))).toEqual([...fixed, "Flynn's Ring"].sort());
    const heavy = optimizeRings('mix', ringInfo, score(40));
    expect(names(heavy.slice(0, 3))).toEqual([...fixed].sort());
    expect(heavy[3].name).not.toBe("Flynn's Ring");
    expect(heavy).toHaveLength(4);
  });
});
