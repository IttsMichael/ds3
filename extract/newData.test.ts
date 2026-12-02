import { describe, it, expect } from 'vitest';
import armor from '../data/armor.json';
import ammo from '../data/ammo.json';
import covenants from '../data/covenants.json';

// Extracted data, not yet used by the site: checks that the filters keep real items only.
describe('armor.json', () => {
  it('has only named, obtainable pieces in four slots', () => {
    expect(new Set(armor.map((a) => a.slot))).toEqual(new Set(['head', 'chest', 'hands', 'legs']));
    expect(armor.some((a) => a.name.startsWith('(') || /test|load check/i.test(a.name))).toBe(false);
    expect(new Set(armor.map((a) => a.slug)).size).toBe(armor.length);
  });
  it('keeps the real copy of names that also have stat-less dummy rows', () => {
    const legs = armor.filter((a) => a.name === 'Iron Leggings');
    expect(legs).toHaveLength(1);
    expect(legs[0].weight).toBe(5);
  });
  it('reads values from the right fields (Lothric Knight Armor)', () => {
    const a = armor.find((x) => x.name === 'Lothric Knight Armor')!;
    expect(a).toMatchObject({ slot: 'chest', weight: 15, poiseRate: 0.792, resist: { bleed: 75, poison: 43, frost: 58, curse: 34 } });
    expect(a.cutRates.physical).toBe(0.84);
    expect(a.cutRates.slash).toBe(0.816);
  });
});

describe('ammo.json', () => {
  it('has arrows, greatarrows and bolts without test rows', () => {
    const kinds = (k: string) => ammo.filter((a) => a.kind === k).map((a) => a.name);
    expect(kinds('greatarrow')).toEqual(['Dragonslayer Greatarrow', 'Dragonslayer Lightning Arrow', 'Onislayer Greatarrow', 'Millwood Greatarrow']);
    expect(kinds('bolt')).toContain('Heavy Bolt');
    expect(ammo.some((a) => /test|debug|load/i.test(a.name))).toBe(false);
    expect(ammo.find((a) => a.name === 'Fire Arrow')!.damage).toMatchObject({ physical: 25, fire: 40 });
    expect(ammo.find((a) => a.name === 'Poison Arrow')!.status).toEqual({ poison: 30 });
  });
});

describe('covenants.json', () => {
  it('lists the nine covenants', () => {
    expect(covenants.map((c) => c.name)).toEqual([
      'Blade of the Darkmoon', 'Watchdogs of Farron', 'Aldrich Faithful', 'Warrior of Sunlight', 'Mound-makers',
      'Way of Blue', 'Blue Sentinels', "Rosaria's Fingers", 'Spears of the Church',
    ]);
  });
});
