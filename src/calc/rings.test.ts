import { describe, it, expect } from 'vitest';
import { ringInfo, weapons, lookupTables, classes } from '../data';
import { calculateAR } from './ar';
import { classStats, ringStatBonus, withBonus } from './build';
import { maxHp } from './player';
import {
  NO_CONDITIONS, absorptionWithRings, damageRates, maxHpRate, optimizeRings, ringDamage, ringSummary, takenRates,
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

  it('rates multiply', () => {
    const rs = [ring('Fire Clutch Ring'), ring("Lloyd's Sword Ring")];
    expect(damageRates(rs, { ...NO_CONDITIONS, fullHp: true }, 0).fire).toBeCloseTo(1.15 * 1.1);
    expect(takenRates([ring('Fire Clutch Ring'), ring('Carthus Bloodring')], NO_CONDITIONS).physical).toBeCloseTo(1.1 * 1.3);
  });

  it("Flynn's Ring: full up to 2.4 weight, half at 10, none from 30", () => {
    const flynn = (w: number) => damageRates([ring("Flynn's Ring")], NO_CONDITIONS, w).physical;
    expect(flynn(2.4)).toBeCloseTo(1.15);
    expect(flynn(10)).toBeCloseTo(1.075);
    expect(flynn(20)).toBeCloseTo(1.0375);
    expect(flynn(30)).toBe(1);
    expect(flynn(50)).toBe(1);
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
    damage: (rs, rates) => ringDamage(calculateAR(claymore, 'Heavy', withBonus(stats, ringStatBonus(rs)), 10, false, lookupTables).perType, rates).perType,
    hp: (rs) => maxHp(lookupTables.calcCorrectGraph, stats.vig + (ringStatBonus(rs).vig ?? 0)) * maxHpRate(rs),
    conditions,
    weight,
  });

  it('only base (NG) versions', () => {
    for (const goal of ['damage', 'defense', 'mix'] as const) {
      for (const r of optimizeRings(goal, ringInfo, score(30)).flat()) expect(r.level).toBe(0);
    }
  });

  const fillers = ['Chloranthy Ring', 'Ring of Favor', 'Ring of Steel Protection'];

  it('always four rings', () => {
    for (const goal of ['damage', 'defense', 'mix'] as const) {
      // damage: the first set may leave slots empty (see below)
      for (const set of optimizeRings(goal, ringInfo, score(30)).slice(goal === 'damage' ? 1 : 0)) expect(set).toHaveLength(4);
    }
  });

  it("damage: Flynn's Ring in every set; Heavy Claymore takes the Strength ring; Red Tearstone only with low HP", () => {
    for (const set of optimizeRings('damage', ringInfo, score(30))) expect(names(set)).toContain("Flynn's Ring");
    const plain = names(optimizeRings('damage', ringInfo, score(30))[0]);
    expect(plain).toContain("Knight's Ring");
    expect(plain).not.toContain('Red Tearstone Ring');
    expect(names(optimizeRings('damage', ringInfo, score(30, { ...NO_CONDITIONS, lowHp: true }))[0])).toContain('Red Tearstone Ring');
  });

  it('damage: nothing else helps → fillers', () => {
    const none: RingScore = { ...score(0), damage: () => ({ physical: 100, magic: 0, fire: 0, lightning: 0, dark: 0 }) };
    expect(names(optimizeRings('damage', ringInfo, none)[0])).toEqual(["Flynn's Ring", ...fillers].sort());
  });

  it('damage: equal totals go to physical', () => {
    // fake weapon: Knight's Ring adds 15 physical, Fire Clutch 15 fire
    const split: RingScore = {
      ...score(0),
      damage: (rs, r) => ({ physical: Math.floor(100 * r.physical) + (rs.some((x) => x.name === "Knight's Ring") ? 15 : 0), magic: 0, fire: Math.floor(100 * r.fire), lightning: 0, dark: 0 }),
    };
    const sets = optimizeRings('damage', ringInfo, split).map(names);
    expect(sets[0]).toEqual(expect.arrayContaining(["Knight's Ring", 'Fire Clutch Ring']));
    const knightOnly = sets.findIndex((x) => x.includes("Knight's Ring") && !x.includes('Fire Clutch Ring'));
    const clutchOnly = sets.findIndex((x) => x.includes('Fire Clutch Ring') && !x.includes("Knight's Ring"));
    expect(knightOnly).toBeGreaterThan(0);
    expect(knightOnly).toBeLessThan(clutchOnly);
  });

  it('defense: first set by HP / physical taken; the others by HP / average taken', () => {
    const c = { ...NO_CONDITIONS, fullHp: true };
    const sets = optimizeRings('defense', ringInfo, score(30, c));
    const physEhp = (set: typeof sets[0]) => ringSummary(set, score(30, c)).hp / takenRates(set, c).physical;
    expect(names(sets[0])).toContain("Lloyd's Shield Ring");
    for (const set of sets.slice(1)) expect(physEhp(set)).toBeLessThanOrEqual(physEhp(sets[0]) + 1e-9);
    expect(sets.slice(1).flat().some((r) => r.name.includes('Stoneplate'))).toBe(true);
    // no full HP: no Lloyd's Shield
    expect(names(optimizeRings('defense', ringInfo, score(30))[0])).not.toContain("Lloyd's Shield Ring");
  });

  it("defense: Vigor 10 takes Prisoner's Chain (+5 Vigor beats +4% taken)", () => {
    const low = { ...classStats(knight), vig: 10 };
    const s: RingScore = { ...score(30, { ...NO_CONDITIONS, fullHp: true }), hp: (rs) => maxHp(lookupTables.calcCorrectGraph, low.vig + (ringStatBonus(rs).vig ?? 0)) * maxHpRate(rs) };
    expect(names(optimizeRings('defense', ringInfo, s)[0])).toContain("Prisoner's Chain");
  });

  it("damage: never below the mix when both carry Flynn's (filler weight counts)", () => {
    // fake weapon: stat rings do nothing, so the damage set is Flynn's, Lloyd's Sword and two fillers
    const s: RingScore = { ...score(1, { ...NO_CONDITIONS, fullHp: true }), damage: (_, r) => ({ physical: Math.floor(355 * r.physical), magic: 0, fire: 0, lightning: 0, dark: 0 }) };
    const mix = optimizeRings('mix', ringInfo, s)[0];
    expect(names(mix)).toContain("Flynn's Ring");
    expect(ringSummary(optimizeRings('damage', ringInfo, s)[0], s).damage).toBeGreaterThanOrEqual(ringSummary(mix, s).damage);
  });

  it('damage: no ring just for being light (Raw Broadsword gets no Scholar or Priestess Ring)', () => {
    const broadsword = weapons.find((w) => w.name === 'Broadsword')!;
    const s: RingScore = {
      ...score(1, { ...NO_CONDITIONS, fullHp: true }),
      damage: (rs, rates) => ringDamage(calculateAR(broadsword, 'Raw', withBonus(stats, ringStatBonus(rs)), 10, false, lookupTables).perType, rates).perType,
    };
    const all = optimizeRings('damage', ringInfo, s).flat().map((r) => r.name);
    expect(all).not.toContain('Scholar Ring');
    expect(all).not.toContain('Priestess Ring');
  });

  it("damage: first set leaves out fillers whose weight lowers Flynn's bonus; the rest have four", () => {
    const s: RingScore = { ...score(1, { ...NO_CONDITIONS, fullHp: true }), damage: (_, r) => ({ physical: Math.floor(355 * r.physical), magic: 0, fire: 0, lightning: 0, dark: 0 }) };
    const [first, ...rest] = optimizeRings('damage', ringInfo, s);
    expect(names(first)).toEqual(["Flynn's Ring", "Lloyd's Sword Ring"].sort());
    for (const set of rest) expect(set).toHaveLength(4);
    for (const set of rest) expect(ringSummary(set, s).damage).toBeLessThanOrEqual(ringSummary(first, s).damage);
  });

  it('damage: fillers that cost nothing stay in the first set', () => {
    // past 30 weight Flynn's gives nothing, so filler weight cannot lower damage
    expect(optimizeRings('damage', ringInfo, score(40))[0]).toHaveLength(4);
  });

  it("damage: a stat ring that only helps with another one still counts (Heavy Claymore at Dex 12, requirement 13)", () => {
    const st = { ...classStats(knight), str: 40, dex: 12 };
    const s: RingScore = {
      ...score(9, { ...NO_CONDITIONS, fullHp: true }),
      damage: (rs, rates) => ringDamage(calculateAR(claymore, 'Heavy', withBonus(st, ringStatBonus(rs)), 10, false, lookupTables).perType, rates).perType,
    };
    expect(names(optimizeRings('damage', ringInfo, s)[0])).toEqual(expect.arrayContaining(["Knight's Ring", "Hunter's Ring"]));
  });

  it("mix: both Lloyd's, Chloranthy, then Flynn's when light, else the best HP/defense ring", () => {
    const fixed = ["Lloyd's Sword Ring", "Lloyd's Shield Ring", 'Chloranthy Ring'];
    expect(names(optimizeRings('mix', ringInfo, score(1))[0])).toEqual([...fixed, "Flynn's Ring"].sort());
    const heavy = optimizeRings('mix', ringInfo, score(40))[0];
    expect(names(heavy.slice(0, 3))).toEqual([...fixed].sort());
    expect(heavy[3].name).not.toBe("Flynn's Ring");
    expect(heavy).toHaveLength(4);
  });

  it('alternatives: up to five distinct sets, best first, none just adding rings that do nothing', () => {
    for (const goal of ['defense', 'mix'] as const) {
      const sets = optimizeRings(goal, ringInfo, score(5));
      expect(sets.length).toBeGreaterThan(1);
      expect(sets.length).toBeLessThanOrEqual(5);
      expect(new Set(sets.map((x) => names(x).join())).size).toBe(sets.length);
    }
    const s = score(5);
    const dmg = optimizeRings('damage', ringInfo, s).map((x) => ringSummary(x, s).damage);
    expect(dmg).toEqual([...dmg].sort((a, b) => b - a));
    // Red Tearstone does nothing without low HP: never appears
    expect(optimizeRings('damage', ringInfo, s).flat().map((r) => r.name)).not.toContain('Red Tearstone Ring');
  });
});
