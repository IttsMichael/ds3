import { describe, it, expect } from 'vitest';
import { BUFF_KINDS, BUFF_SCALES, filterBuffs, nextBuffSort, sortBuffs } from './buffModel';
import { weaponBuffs } from '../data';

const all = { kinds: BUFF_KINDS, scales: BUFF_SCALES, search: '' };
const names = (bs: { name: string }[]) => bs.map((b) => b.name);

describe('filterBuffs', () => {
  it('everything ticked shows every buff', () => {
    expect(filterBuffs(weaponBuffs, all)).toHaveLength(weaponBuffs.length);
  });
  it('by type, scaling and search words', () => {
    expect(names(filterBuffs(weaponBuffs, { ...all, kinds: ['Pyromancy'] }))).toEqual(['Carthus Flame Arc']);
    expect(names(filterBuffs(weaponBuffs, { ...all, scales: ['FTH'] }))).toEqual(['Lightning Blade', 'Darkmoon Blade', 'Dark Blade']);
    expect(names(filterBuffs(weaponBuffs, { ...all, search: 'pine gold' }))).toEqual(['Gold Pine Resin', 'Gold Pine Bundle']);
  });
});

describe('sortBuffs', () => {
  it('effect high first: Gold Pine Bundle (120) leads', () => {
    expect(sortBuffs(weaponBuffs, nextBuffSort(null, 'effect'))[0].name).toBe('Gold Pine Bundle');
  });
  it('FP: resins (no FP) always last, either direction', () => {
    for (const dir of ['asc', 'desc'] as const) {
      const sorted = sortBuffs(weaponBuffs, { key: 'fp', dir });
      expect(sorted[sorted.length - 1].kind).toBe('consumable');
      expect(sorted[0].kind).not.toBe('consumable');
    }
  });
  it('same column flips direction', () => {
    expect(nextBuffSort({ key: 'name', dir: 'asc' }, 'name').dir).toBe('desc');
  });
});
