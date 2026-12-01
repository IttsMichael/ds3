import { describe, it, expect } from 'vitest';
import { classStats, ringStatBonus, soulLevel, withBonus } from './build';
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
