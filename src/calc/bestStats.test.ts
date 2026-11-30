import { describe, it, expect } from 'vitest';
import { bestStats, damageStatPoints } from './bestStats';
import { calculateAR } from './ar';
import { calculateSpellBuff } from './spellBuff';
import { weapons, lookupTables, classes } from '../data';
import type { Stats, Weapon } from './types';
import { NO_DEFENSE, TYPICAL_ENEMY, damageAgainst } from './defense';

const weapon = (name: string): Weapon => weapons.find((w) => w.name === name)!;
const cls = (name: string) => classes.find((c) => c.name === name)!;
const deprived = cls('Deprived');
const sum = (s: Stats) => s.str + s.dex + s.int + s.fth + s.lck;

/** Every split of the free points over two stats, others at their minimum: the true best AR. */
function bruteForce2(w: Weapon, inf: string, a: keyof Stats, b: keyof Stats, base: Stats, points: number, twoHanding = false) {
  let best = 0;
  for (let x = base[a]; x <= 99; x++) {
    const y = Math.min(99, base[b] + points - (x - base[a]));
    if (y < base[b]) break;
    best = Math.max(best, calculateAR(w, inf, { ...base, [a]: x, [b]: y }, 10, twoHanding, lookupTables).total);
  }
  return best;
}

describe('classes (CharaInitParam)', () => {
  it('Knight starts at SL 9 with 13/12/9/9/7; Deprived at SL 1 with all 10', () => {
    expect(cls('Knight')).toEqual({ name: 'Knight', soulLevel: 9, stats: { str: 13, dex: 12, int: 9, fth: 9, lck: 7 } });
    expect(deprived.soulLevel).toBe(1);
    expect(classes).toHaveLength(10);
  });
});

describe('damageStatPoints', () => {
  it('one point per soul level gained, minus points kept for other stats', () => {
    expect(damageStatPoints(deprived, 1, 0)).toBe(50);
    expect(damageStatPoints(deprived, 101, 30)).toBe(120);
  });
});

describe('bestStats', () => {
  it('Deprived at SL 1: no points to spend, stays at the starting stats', () => {
    const r = bestStats(weapon('Long Sword'), 'Normal', 10, false, deprived, 1, 0, lookupTables);
    expect(r).toEqual({ ok: true, stats: { str: 10, dex: 10, int: 10, fth: 10, lck: 10 }, value: calculateAR(weapon('Long Sword'), 'Normal', deprived.stats, 10, false, lookupTables).total, unused: 0 });
  });

  it('matches a brute-force search over STR/DEX (Long Sword Normal, Claymore Heavy, 2H Zweihander)', () => {
    for (const [name, inf, points, twoH] of [['Long Sword', 'Normal', 60, false], ['Claymore', 'Heavy', 80, false], ['Zweihander', 'Normal', 70, true]] as const) {
      const w = weapon(name);
      const r = bestStats(w, inf, 10, twoH, deprived, 1 + points, 0, lookupTables);
      if (!r.ok) throw new Error('infeasible');
      // only STR/DEX scale here, so the rest stays at 10
      expect(r.stats.int + r.stats.fth + r.stats.lck).toBe(30);
      const min = { ...deprived.stats, str: Math.max(10, twoH ? Math.ceil(w.requirements.str / 1.5) : w.requirements.str), dex: Math.max(10, w.requirements.dex) };
      const brute = bruteForce2(w, inf, 'str', 'dex', min, 50 + points - sum(min), twoH);
      // rounding: the optimiser works on unrounded AR (see bestStats.ts)
      expect(r.value).toBeGreaterThanOrEqual(brute - 1);
      expect(r.value).toBeLessThanOrEqual(brute);
    }
  });

  it('matches a brute-force search over all four requirement stats (Long Sword Dark, 30 points)', () => {
    const w = weapon('Long Sword');
    let brute = 0;
    for (let a = 0; a <= 30; a++) for (let b = 0; a + b <= 30; b++) for (let c = 0; a + b + c <= 30; c++) for (let d = 0; a + b + c + d <= 30; d++) {
      const s = { str: 10 + a, dex: 10 + b, int: 10 + c, fth: 10 + d, lck: 10 + 30 - a - b - c - d };
      brute = Math.max(brute, calculateAR(w, 'Dark', s, 10, false, lookupTables).total);
    }
    const r = bestStats(w, 'Dark', 10, false, deprived, 31, 0, lookupTables);
    if (!r.ok) throw new Error('infeasible');
    expect(r.value).toBeGreaterThanOrEqual(brute - 1);
    expect(r.value).toBeLessThanOrEqual(brute);
  });

  it('meets requirements, counting two-handed STR × 1.5', () => {
    const ledo = weapon("Ledo's Great Hammer");
    const one = bestStats(ledo, 'Normal', 5, false, deprived, 200, 0, lookupTables);
    const two = bestStats(ledo, 'Normal', 5, true, deprived, 200, 0, lookupTables);
    if (!one.ok || !two.ok) throw new Error('infeasible');
    expect(one.stats.str).toBeGreaterThanOrEqual(ledo.requirements.str);
    expect(Math.floor(two.stats.str * 1.5)).toBeGreaterThanOrEqual(ledo.requirements.str);
  });

  it('reports the soul level needed when requirements cannot be met', () => {
    const ledo = weapon("Ledo's Great Hammer");
    const r = bestStats(ledo, 'Normal', 5, false, deprived, 1, 0, lookupTables);
    expect(r.ok).toBe(false);
    const needed = (r as { soulLevelNeeded: number }).soulLevelNeeded;
    expect(bestStats(ledo, 'Normal', 5, false, deprived, needed, 0, lookupTables).ok).toBe(true);
    expect(bestStats(ledo, 'Normal', 5, false, deprived, needed - 1, 0, lookupTables).ok).toBe(false);
  });

  it('catalysts: maximises spell buff; Sorcerer\'s Staff puts everything into INT', () => {
    const staff = weapon("Sorcerer's Staff");
    const r = bestStats(staff, 'Normal', 10, false, deprived, 41, 0, lookupTables);
    if (!r.ok) throw new Error('infeasible');
    expect(r.stats).toEqual({ str: 10, dex: 10, int: 50, fth: 10, lck: 10 });
    expect(r.value).toBe(calculateSpellBuff(staff, 'Normal', r.stats, 10, lookupTables));
  });

  it('leaves points unused once every scaling stat is at 99', () => {
    const r = bestStats(weapon('Long Sword'), 'Raw', 10, false, deprived, 802, 0, lookupTables);
    if (!r.ok) throw new Error('infeasible');
    expect(r.unused).toBeGreaterThan(0);
    expect(r.stats.int).toBe(10);
  });
});

describe('bestStats against an enemy', () => {
  const damage = (w: Weapon, inf: string, s: Stats, enemy: typeof TYPICAL_ENEMY) => damageAgainst(calculateAR(w, inf, s, 10, false, lookupTables), w.physType, enemy).total;

  it('no defense: same split as the AR search', () => {
    const w = weapon('Long Sword');
    const ar = bestStats(w, 'Lightning', 10, false, deprived, 61, 0, lookupTables);
    const vs = bestStats(w, 'Lightning', 10, false, deprived, 61, 0, lookupTables, NO_DEFENSE);
    expect(vs).toEqual(ar);
  });

  it('split damage at defense 110: at least as good as every STR/FTH split (Long Sword Lightning, Dark, Fire)', () => {
    for (const inf of ['Lightning', 'Dark', 'Fire']) {
      const w = weapon('Long Sword');
      const r = bestStats(w, inf, 10, false, deprived, 61, 0, lookupTables, TYPICAL_ENEMY);
      if (!r.ok) throw new Error('infeasible');
      const min = { ...deprived.stats, str: Math.max(10, w.requirements.str), dex: Math.max(10, w.requirements.dex) };
      const points = 110 - sum(min);
      let brute = 0;
      for (const a of ['str', 'int'] as const)
        for (let x = 0; x <= points; x++) {
          const s = { ...min, [a]: min[a] + x, fth: min.fth + points - x };
          if (s[a] <= 99 && s.fth <= 99) brute = Math.max(brute, damage(w, inf, s, TYPICAL_ENEMY));
        }
      expect(r.value).toBe(damage(w, inf, r.stats, TYPICAL_ENEMY));
      expect(r.value).toBeGreaterThanOrEqual(brute);
    }
  });
});
