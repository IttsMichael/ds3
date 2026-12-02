import { describe, it, expect } from 'vitest';
import { attunementSlots, classStats, optimalClass, ringStatBonus, soulLevel, withBonus } from './build';
import { classes, ringInfo } from '../data';

const cls = (name: string) => classes.find((c) => c.name === name)!;
const ring = (name: string) => ringInfo.flatMap((r) => r.versions).find((v) => v.name === name)!;

describe('soulLevel', () => {
  it('every class: stat total − soul level = 89 (one level per point)', () => {
    for (const c of classes) {
      const s = classStats(c);
      expect(Object.values(s).reduce((a, b) => a + b, 0) - c.soulLevel).toBe(89);
      expect(soulLevel(c, s)).toBe(c.soulLevel);
    }
  });

  it('adds one level per point above the class start', () => {
    const knight = cls('Knight');
    expect(soulLevel(knight, { ...classStats(knight), vig: 27, str: 40 })).toBe(9 + 15 + 27);
  });
});

describe('ring stat bonus', () => {
  it("Knight's Ring +5 STR, Prisoner's Chain +5 VIG/END/VIT", () => {
    const bonus = ringStatBonus([ring("Knight's Ring"), ring("Prisoner's Chain")]);
    expect(bonus).toEqual({ str: 5, vig: 5, end: 5, vit: 5 });
    const knight = classStats(cls('Knight'));
    expect(withBonus(knight, bonus)).toEqual({ ...knight, str: 18, vig: 17, end: 16, vit: 20 });
  });
});

describe('optimalClass', () => {
  it("Knight's own start stays Knight (SL 9); Deprived would need SL 14", () => {
    const knight = classStats(cls('Knight'));
    const best = optimalClass(classes, knight);
    expect(best.cls.name).toBe('Knight');
    expect(best.soulLevel).toBe(9);
    expect(soulLevel(cls('Deprived'), { ...knight, int: 10, fth: 10, lck: 10 })).toBe(14);
  });

  it('pure INT build: Sorcerer (16 INT start) is cheapest', () => {
    const stats = { vig: 20, att: 20, end: 15, vit: 10, str: 10, dex: 12, int: 40, fth: 8, lck: 12 };
    const best = optimalClass(classes, stats);
    const levels = classes.map((c) => optimalClass([c], stats).soulLevel);
    expect(best.soulLevel).toBe(Math.min(...levels));
    expect(best.cls.name).toBe('Sorcerer');
  });
});

describe('attunementSlots', () => {
  const ring = (name: string) => ringInfo.flatMap((r) => r.versions).find((v) => v.name === name)!;
  // table values (community source), not yet read in game
  it('opens slots at the attunement thresholds', () => {
    expect(attunementSlots(9, [])).toBe(0);
    expect(attunementSlots(10, [])).toBe(1);
    expect(attunementSlots(13, [])).toBe(1);
    expect(attunementSlots(14, [])).toBe(2);
    expect(attunementSlots(99, [])).toBe(10);
  });
  it('adds slot rings and caps at 10', () => {
    expect(attunementSlots(10, [ring('Darkmoon Ring')])).toBe(3);
    expect(attunementSlots(10, [ring("Saint's Ring"), ring('Deep Ring')])).toBe(3);
    expect(attunementSlots(80, [ring('Darkmoon Ring')])).toBe(10);
  });
});
