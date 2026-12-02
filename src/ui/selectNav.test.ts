import { describe, it, expect } from 'vitest';
import { findTypeahead, moveIndex } from './selectNav';

describe('moveIndex', () => {
  it('moves and clamps', () => {
    expect(moveIndex(5, 0, 'ArrowUp')).toBe(0);
    expect(moveIndex(5, 4, 'ArrowDown')).toBe(4);
    expect(moveIndex(50, 3, 'PageDown')).toBe(13);
    expect(moveIndex(5, 2, 'End')).toBe(4);
    expect(moveIndex(5, 2, 'x')).toBeNull();
  });
});

describe('findTypeahead', () => {
  const labels = ['Dagger', 'Claymore', 'Club', 'Dark Sword'];
  it('cycles through matches of a repeated letter', () => {
    expect(findTypeahead(labels, 0, 'c')).toBe(1);
    expect(findTypeahead(labels, 1, 'c')).toBe(2);
    expect(findTypeahead(labels, 2, 'c')).toBe(1);
  });
  it('keeps the current option while a longer query still matches', () => {
    expect(findTypeahead(labels, 1, 'cla')).toBe(1);
    expect(findTypeahead(labels, 0, 'dar')).toBe(3);
    expect(findTypeahead(labels, 0, 'zz')).toBe(-1);
  });
});
