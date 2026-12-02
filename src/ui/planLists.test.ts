import { describe, it, expect } from 'vitest';
import { otherBuffs, weaponBuffs } from '../data';
import { LINK_DATA, SPELL_OPTIONS } from './planLists';

describe('planner lists', () => {
  it('every buff that old links can hold maps to a spell or item id', () => {
    const spellBuffs = [...weaponBuffs.filter((b) => b.kind !== 'consumable'), ...otherBuffs.filter((b) => b.kind !== 'item' && b.kind !== 'weapon art')];
    const itemBuffs = [...weaponBuffs.filter((b) => b.kind === 'consumable'), ...otherBuffs.filter((b) => b.kind === 'item')];
    expect(LINK_DATA.legacySpells.size).toBe(spellBuffs.length);
    expect(LINK_DATA.legacyItems.size).toBe(itemBuffs.length);
  });
  it('groups spells by school', () => {
    expect(SPELL_OPTIONS.map((g) => g.group)).toEqual(['Sorceries', 'Miracles', 'Pyromancies']);
    expect(SPELL_OPTIONS.reduce((n, g) => n + g.options.length, 0)).toBe(106);
  });
});
