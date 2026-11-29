import { describe, it, expect } from 'vitest';
import { pluralType } from './labels';
import { weapons } from '../data';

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
