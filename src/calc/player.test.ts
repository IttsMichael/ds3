import { describe, it, expect } from 'vitest';
import graphs from '../../data/calcCorrectGraph.json';
import armor from '../../data/armor.json';
import { absorptionShown, baseDefense, combineArmor, baseResist, defenseShare, maxFp, maxHp, statTotal } from './player';

const g = graphs as any;
// In-game values from the owner's screenshots (2026-12-02), unembered, nothing equipped.
const A = { vig: 40, att: 10, end: 10, vit: 10, str: 10, dex: 10, int: 30, fth: 30, lck: 10 }; // SL 71
const B = { vig: 27, att: 10, end: 23, vit: 16, str: 14, dex: 12, int: 32, fth: 32, lck: 10 }; // SL 87

describe('player values', () => {
  it('HP', () => {
    expect(maxHp(g, 40)).toBe(1213);
    expect(maxHp(g, 27)).toBe(1000);
    expect(maxHp(g, 28)).toBe(1019);
  });
  it('FP', () => {
    expect(maxFp(g, 10)).toBe(93);
    expect(maxFp(g, 11)).toBe(98);
  });
  it('stat total is SL + 89', () => {
    expect(statTotal(A)).toBe(71 + 89);
    expect(statTotal(B)).toBe(87 + 89);
  });
  it('resistances', () => {
    expect(baseResist(g, A)).toEqual({ bleed: 130, poison: 130, frost: 160, curse: 130 });
    expect(baseResist(g, B)).toEqual({ bleed: 146, poison: 146, frost: 146, curse: 146 });
    expect(baseResist(g, { ...B, vit: 17 })).toEqual({ bleed: 147, poison: 147, frost: 147, curse: 147 });
  });
  it('Drang Armor as the menu shows it', () => {
    const d = armor.find((a) => a.name === 'Drang Armor')!;
    expect(Object.values(d.cutRates).map(absorptionShown)).toEqual([9.3, 8.6, 7.7, 5.5, 9.7, 7.5, 10.9, 9.7]);
    expect(absorptionShown(d.poiseRate)).toBe(0.8);
    // resistance with armor = base + armor (A: bleed 172, poison 192, frost 226, curse 175)
    const r = baseResist(g, A);
    expect([r.bleed + d.resist.bleed, r.poison + d.resist.poison, r.frost + d.resist.frost, r.curse + d.resist.curse]).toEqual([172, 192, 226, 175]);
  });

  // Level-up screen previews (2026-12-02): [stat raised, physical, magic, fire, lightning, dark]
  const def = (d: ReturnType<typeof baseDefense>) => [d.physical, d.magic, d.fire, d.lightning, d.dark];
  const up = (s: typeof A, k: keyof typeof A) => ({ ...s, [k]: s[k] + 1 });
  it.each([
    ['A', null, [111, 125, 111, 111, 125]],
    ['A', 'vig', [112, 125, 112, 112, 125]], ['A', 'att', [112, 125, 112, 112, 125]],
    ['A', 'end', [112, 125, 112, 112, 125]], ['A', 'vit', [112, 125, 112, 112, 125]],
    ['A', 'str', [112, 125, 112, 112, 125]], ['A', 'dex', [112, 125, 112, 112, 125]],
    ['A', 'int', [112, 127, 112, 112, 125]], ['A', 'fth', [112, 125, 112, 112, 127]],
    ['A', 'lck', [112, 125, 112, 112, 125]],
    ['B', null, [122, 134, 120, 126, 134]],
    ['B', 'vig', [122, 135, 120, 126, 135]], ['B', 'att', [122, 135, 120, 126, 135]],
    ['B', 'end', [122, 135, 120, 127, 135]], ['B', 'vit', [124, 135, 120, 126, 135]],
    ['B', 'str', [122, 135, 121, 126, 135]], ['B', 'dex', [122, 135, 120, 126, 135]],
    ['B', 'int', [122, 137, 120, 126, 135]], ['B', 'fth', [122, 135, 120, 126, 137]],
    ['B', 'lck', [122, 135, 120, 126, 135]],
  ] as const)('defense %s +%s', (who, stat, expected) => {
    const s = who === 'A' ? A : B;
    expect(def(baseDefense(g, stat ? up(s, stat) : s))).toEqual(expected);
  });

  it('full Herald set as the status screen shows it', () => {
    const set = armor.filter((a) => a.name.startsWith('Herald'));
    expect(set).toHaveLength(4);
    const c = combineArmor(set);
    expect(Object.values(c.absorption).map((v) => v.toFixed(3))).toEqual(['24.454', '17.892', '24.800', '23.215', '17.830', '17.186', '7.694', '16.242']);
    expect(c.poise.toFixed(2)).toBe('18.36');
    const r = baseResist(g, A);
    expect([r.bleed + c.resist.bleed, r.poison + c.resist.poison, r.frost + c.resist.frost, r.curse + c.resist.curse]).toEqual([248, 206, 245, 178]);
    // with every slot filled the status screen shows the level-up defense
    expect(def(baseDefense(g, A))).toEqual([111, 125, 111, 111, 125]);
  });
});

describe('defense with empty armor slots', () => {
  // [head, chest, hands, legs] worn → status screen physical / magic, full 111 / 125 (DefenseInfoPage, measured)
  const measured: [boolean[], number, number][] = [
    [[false, false, false, false], 66, 74],
    [[false, false, true, false], 69, 78],
    [[true, false, false, false], 73, 82],
    [[false, false, false, true], 75, 85],
    [[false, true, false, false], 82, 92],
    [[false, false, true, true], 79, 89],
    [[true, true, false, false], 91, 103],
    [[true, true, true, true], 111, 125],
  ];
  it('matches every measured combination', () => {
    for (const [worn, phys, magic] of measured) {
      expect(Math.floor(111 * defenseShare(worn))).toBe(phys);
      expect(Math.floor(125 * defenseShare(worn))).toBe(magic);
    }
  });
  it('unmeasured: empty share plus single-slot gains, below full', () => {
    expect(defenseShare([true, false, true, false])).toBeCloseTo(0.595 + 0.065 + 0.03);
    expect(defenseShare([true, true, true, false])).toBeLessThan(1);
  });
});
