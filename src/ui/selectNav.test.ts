import { describe, it, expect } from 'vitest';
import { filterOptions, moveIndex } from './selectNav';

describe('moveIndex', () => {
  it('moves and clamps', () => {
    expect(moveIndex(5, 0, 'ArrowUp')).toBe(0);
    expect(moveIndex(5, 4, 'ArrowDown')).toBe(4);
    expect(moveIndex(50, 3, 'PageDown')).toBe(13);
    expect(moveIndex(5, 2, 'End')).toBe(4);
    expect(moveIndex(5, 2, 'x')).toBeNull();
  });
});

describe('filterOptions', () => {
  const labels = ['Great Chaos Fire Orb', 'Fire Orb', 'Soul Arrow', 'Great Heavy Soul Arrow'];
  it('matches every word, in any order and case', () => {
    expect(filterOptions(labels, 'orb chaos')).toEqual([0]);
    expect(filterOptions(labels, 'SOUL')).toEqual([2, 3]);
    expect(filterOptions(labels, 'zz')).toEqual([]);
  });
  it('keeps everything for an empty query', () => {
    expect(filterOptions(labels, '  ')).toEqual([0, 1, 2, 3]);
  });
});
