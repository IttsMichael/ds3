import { describe, it, expect } from 'vitest';
import { bestDps, chainDps } from './dps';
import { calculateAR } from './ar';
import { weapons, lookupTables } from '../data';
import type { AttackChain, AttackStep, DamageValues } from './types';

const ar = (physical: number, fire = 0): DamageValues => ({ physical, magic: 0, fire, lightning: 0, dark: 0 });
const mv = (v: number) => [v, v, v, v, v];
const step = (frames: number, hits: number[][], min = frames, max = frames): AttackStep => ({
  frames, framesMin: min, framesMax: max, hits,
});
const chain = (steps: AttackStep[], loop: number[], altLoops: number[][] = []): AttackChain => ({
  twoHanded: false, steps, loop, altLoops, uncertain: [],
});

describe('chainDps', () => {
  it('one hit of 100% every 60 frames deals AR per second', () => {
    const r = chainDps(ar(300), chain([step(60, [mv(100)])], [0]));
    expect(r).toEqual({ dps: 300, dpsMin: 300, dpsMax: 300, damage: 300, seconds: 1 });
  });

  it('applies the motion value per damage type and sums them', () => {
    // 200 × 0.5 + 100 × 2 = 300 damage in 0.5 s
    expect(chainDps(ar(200, 100), chain([step(30, [[50, 0, 200, 0, 0]])], [0])).dps).toBe(600);
  });

  it('counts every hit of a step and only the loop steps', () => {
    // step 0 (not looped) would be much faster; loop = steps 1 and 2
    const c = chain([step(10, [mv(500)]), step(40, [mv(85), mv(85)]), step(50, [mv(100)])], [1, 2]);
    const r = chainDps(ar(100), c);
    // (170 + 100)% of 100 AR = 270 damage in 90 frames = 1.5 s
    expect(r.damage).toBeCloseTo(270);
    expect(r.seconds).toBe(1.5);
    expect(r.dps).toBeCloseTo(180);
  });

  it('gives the range from each step\'s possible frames', () => {
    const r = chainDps(ar(100), chain([step(50, [mv(100)], 40, 60)], [0]));
    expect(r.dps).toBe(120);
    expect(r.dpsMax).toBe(150); // 40 frames
    expect(r.dpsMin).toBe(100); // 60 frames
  });

  it('includes alternative loops in the range', () => {
    // loop 1-2: 200 dmg / 1 s; alternative 0-1-2 adds a slow first attack
    const c = chain([step(60, [mv(100)]), step(30, [mv(100)]), step(30, [mv(100)])], [1, 2], [[0, 1, 2]]);
    const r = chainDps(ar(100), c);
    expect(r.dps).toBe(200);
    expect(r.dpsMin).toBe(150); // 300 dmg / 2 s
    expect(r.dpsMax).toBe(200);
  });
});

describe('bestDps', () => {
  const stats = { str: 20, dex: 20, int: 10, fth: 10, lck: 10 };
  const weapon = (name: string) => {
    const w = weapons.find((x) => x.name === name);
    if (!w) throw new Error(name);
    return w;
  };

  it('is the highest chain, each chain with its own grip', () => {
    const w = weapon('Long Sword');
    const best = bestDps(w, 'Normal', stats, 10, lookupTables)!;
    const all = Object.values(lookupTables.attackChains[String(w.id)]).map(
      (c) => chainDps(calculateAR(w, 'Normal', stats, 10, c!.twoHanded, lookupTables).exact, c!).dps,
    );
    expect(best.dps).toBe(Math.max(...all));
  });

  it('marks a chain with a frame range as not exact', () => {
    // Zweihander (10.0 weight) has weight-dependent early cancels
    expect(bestDps(weapon('Zweihander'), 'Normal', stats, 10, lookupTables)!.exact).toBe(false);
  });

  it('is null for weapons without attack chains', () => {
    expect(bestDps(weapon('Longbow'), 'Normal', stats, 10, lookupTables)).toBeNull();
  });
});

describe('chainDps against an enemy', () => {
  it('applies defense and absorption to every hit', () => {
    const enemy = { name: 'x', defense: [100, 100, 100, 100, 100], multiplier: [0.5, 1, 1, 1, 1, 1, 1, 1] };
    // one 250 AR standard hit per second: 175 after defense, × 0.5 standard multiplier
    const c = chain([step(60, [[100, 100, 100, 100, 100, 0]])], [0]);
    expect(chainDps(ar(250), c, enemy).dps).toBeCloseTo(87.5);
  });

  it('defense hurts many small hits more than few big ones', () => {
    const enemy = { name: 'x', defense: [110, 110, 110, 110, 110], multiplier: [1, 1, 1, 1, 1, 1, 1, 1] };
    const fast = chain([step(30, [mv(100)])], [0]); // 2 hits per second
    const slow = chain([step(60, [mv(200)])], [0]); // 1 hit per second, twice the motion value
    expect(chainDps(ar(200), fast).dps).toBe(chainDps(ar(200), slow).dps); // equal without defense
    expect(chainDps(ar(200), fast, enemy).dps).toBeLessThan(chainDps(ar(200), slow, enemy).dps);
  });
});
