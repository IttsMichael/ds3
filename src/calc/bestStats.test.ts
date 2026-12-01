import { describe, it, expect } from 'vitest';
import { bestStats, bestStatsWithBuffs, damageStatPoints, type BuffChoice } from './bestStats';
import { applyBuff } from './weaponBuff';
import { spellBuffParts } from './spellBuff';
import { calculateAR } from './ar';
import { calculateSpellBuff } from './spellBuff';
import { weapons, weaponBuffs, lookupTables, classes } from '../data';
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
    expect(cls('Knight')).toMatchObject({ name: 'Knight', soulLevel: 9, stats: { str: 13, dex: 12, int: 9, fth: 9, lck: 7 } });
    expect(deprived.soulLevel).toBe(1);
    expect(cls('Knight').otherStats).toEqual({ vig: 12, att: 10, end: 11, vit: 15 });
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

describe('bestStats with weapon buffs', () => {
  const catalysts = weapons.filter((w) => w.casts.length > 0);
  const opts = (spells: boolean) => ({ consumables: true, spells, buffs: weaponBuffs, catalysts });
  const choice = (buffName: string, catalyst: string, level = 10): BuffChoice => ({ buff: weaponBuffs.find((b) => b.name === buffName)!, catalyst: weapon(catalyst), catalystLevel: level });
  const buffedTotal = (w: Weapon, inf: string, s: Stats, c: BuffChoice) =>
    applyBuff(calculateAR(w, inf, s, 10, false, lookupTables), c.buff, spellBuffParts(c.catalyst!, 'Normal', s, c.catalystLevel, lookupTables)).total;

  it('consumables only, no enemy: same split as without buffs, picks the biggest flat buff', () => {
    const w = weapon('Long Sword');
    const plain = bestStats(w, 'Normal', 10, false, deprived, 61, 0, lookupTables);
    const r = bestStatsWithBuffs(w, 'Normal', 10, false, deprived, 61, 0, lookupTables, undefined, opts(false));
    if (!r.ok || !plain.ok) throw new Error('infeasible');
    expect(r.stats).toEqual(plain.stats);
    expect(r.buff?.buff.name).toBe('Gold Pine Bundle');
    expect(r.buff?.catalyst).toBeUndefined();
  });

  it('infusions that cannot take buffs get none (Long Sword Fire)', () => {
    const r = bestStatsWithBuffs(weapon('Long Sword'), 'Fire', 10, false, deprived, 61, 0, lookupTables, undefined, opts(true));
    expect(r.ok && r.buff).toBeUndefined();
  });

  it('CMW from Sorcerer\'s Staff: matches a brute-force DEX/INT search (Long Sword Normal, 70 points)', () => {
    const w = weapon('Long Sword');
    const c = choice('Crystal Magic Weapon', "Sorcerer's Staff");
    const r = bestStats(w, 'Normal', 10, false, deprived, 71, 0, lookupTables, undefined, c);
    if (!r.ok) throw new Error('infeasible');
    let brute = 0;
    for (let x = 0; x <= 70; x++) {
      const s = { ...deprived.stats, dex: 10 + x, int: 10 + 70 - x };
      if (s.int >= 30 && s.dex <= 99 && s.int <= 99) brute = Math.max(brute, buffedTotal(w, 'Normal', s, c));
    }
    expect(r.stats.int).toBeGreaterThanOrEqual(30); // spell requirement
    expect(r.value).toBe(buffedTotal(w, 'Normal', r.stats, c));
    expect(r.value).toBeGreaterThanOrEqual(brute);
  });

  it('Carthus Flame Arc (INT × FTH): at least as good as every INT/FTH split', () => {
    const w = weapon('Long Sword');
    const c = choice('Carthus Flame Arc', 'Pyromancy Flame');
    const r = bestStats(w, 'Normal', 10, false, deprived, 61, 0, lookupTables, undefined, c);
    if (!r.ok) throw new Error('infeasible');
    let brute = 0;
    for (let x = 0; x <= 60; x++) brute = Math.max(brute, buffedTotal(w, 'Normal', { ...deprived.stats, int: 10 + x, fth: 70 - x }, c));
    expect(r.value).toBeGreaterThanOrEqual(brute);
  });

  it('spells on: with enough points a spell beats the best resin; off: never a spell', () => {
    const w = weapon('Long Sword');
    const on = bestStatsWithBuffs(w, 'Normal', 10, false, deprived, 121, 0, lookupTables, undefined, opts(true));
    const off = bestStatsWithBuffs(w, 'Normal', 10, false, deprived, 121, 0, lookupTables, undefined, opts(false));
    if (!on.ok || !off.ok) throw new Error('infeasible');
    expect(on.buff?.catalyst).toBeDefined();
    expect(on.value).toBeGreaterThan(off.value);
    expect(off.buff?.buff.kind).toBe('consumable');
  });
});
