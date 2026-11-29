import { describe, it, expect } from 'vitest';
import { calculateSpellBuff } from './spellBuff';
import { weapons, lookupTables } from '../data';
import type { Stats, Weapon } from './types';

function weapon(name: string): Weapon {
  const w = weapons.find((x) => x.name === name);
  if (!w) throw new Error(`weapon ${name} not in data`);
  return w;
}

function sb(name: string, s: Partial<Stats>, level: number) {
  const stats: Stats = { str: 10, dex: 10, int: 10, fth: 10, lck: 10, ...s };
  return calculateSpellBuff(weapon(name), 'Normal', stats, level, lookupTables);
}

/** Expected values are in-game readings by the project owner, 2026-11-29. */
describe('calculateSpellBuff: in-game readings', () => {
  it("Sorcerer's Staff +10 at 60 INT → 226 (exact 226, binary float gives 225.999…)", () => {
    expect(sb("Sorcerer's Staff", { int: 60 }, 10)).toBe(226);
  });

  it("Saint's Talisman +10 at 10 FTH (below requirement) → 60", () => {
    expect(sb("Saint's Talisman", { fth: 10 }, 10)).toBe(60);
  });

  it('Sunless Talisman +5 at 40 INT / 40 FTH → 222 (FTH uses the lightning curve)', () => {
    expect(sb('Sunless Talisman', { int: 40, fth: 40 }, 5)).toBe(222);
  });
});

describe('calculateSpellBuff: rules', () => {
  it('is null for weapons that cannot cast', () => {
    expect(sb('Long Sword', {}, 10)).toBeNull();
  });

  it('loses 40 per unmet INT/FTH requirement, ignoring STR/DEX', () => {
    const w = weapon("Caitha's Chime");
    expect(w.requirements.int).toBeGreaterThan(10);
    expect(w.requirements.fth).toBeGreaterThan(10);
    expect(sb("Caitha's Chime", { int: 10, fth: 10 }, 5)).toBe(20);
    expect(sb("Caitha's Chime", { int: 99, fth: 10 }, 5)).toBe(60);
    expect(sb("Caitha's Chime", { str: 1, int: 99, fth: 99 }, 5)).toBeGreaterThan(100);
  });
});
