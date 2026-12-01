import { describe, it, expect } from 'vitest';
import { buffEffect, buffScaling, pluralType } from './labels';
import { weapons, weaponBuffs } from '../data';

describe('pluralType', () => {
  it('adds an s to regular categories', () => {
    expect(pluralType('Dagger')).toBe('Daggers');
    expect(pluralType('Straight Sword')).toBe('Straight Swords');
    expect(pluralType('Katana')).toBe('Katanas');
  });

  it('handles irregular plurals', () => {
    expect(pluralType('Staff')).toBe('Staves');
    expect(pluralType('Torch')).toBe('Torches');
    expect(pluralType('Flame')).toBe('Pyromancy Flames');
  });

  it('gives every category in the data a distinct label', () => {
    const types = [...new Set(weapons.map((w) => w.weaponType))];
    expect(new Set(types.map(pluralType)).size).toBe(types.length);
  });
});

describe('buff labels', () => {
  const buff = (name: string) => weaponBuffs.find((b) => b.name === name)!;
  it('effect: element, status, physical rate or invisible', () => {
    expect(buffEffect(buff('Gold Pine Bundle'))).toBe('+120 lightning');
    expect(buffEffect(buff('Rotten Pine Resin'))).toBe('45 poison per hit');
    expect(buffEffect(buff('Blessed Weapon'))).toBe('Physical ×1.075');
    expect(buffEffect(buff('Hidden Weapon'))).toBe('Invisible weapon');
  });
  it('scaling', () => {
    expect(buffScaling(buff('Carthus Flame Arc'))).toBe('INT × FTH');
    expect(buffScaling(buff('Crystal Magic Weapon'))).toBe('INT');
    expect(buffScaling(buff('Dark Blade'))).toBe('FTH');
    expect(buffScaling(buff('Charcoal Pine Resin'))).toBe('–');
  });
});
