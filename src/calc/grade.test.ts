import { describe, it, expect } from 'vitest';
import { scalingGrade } from './grade';

/** Expected letters as shown on soulsplanner (not yet checked in game). */
describe('scalingGrade', () => {
  it('returns null without scaling', () => {
    expect(scalingGrade(0, 1.4)).toBeNull();
  });

  it('uses the thresholds 21 / 51 / 81 / 101 / 141', () => {
    expect(scalingGrade(20, 1)).toBe('E');
    expect(scalingGrade(21, 1)).toBe('D');
    expect(scalingGrade(51, 1)).toBe('C');
    expect(scalingGrade(81, 1)).toBe('B');
    expect(scalingGrade(101, 1)).toBe('A');
    expect(scalingGrade(141, 1)).toBe('S');
  });

  it('uses 32-bit values at the edges', () => {
    // f32(1.4) is just below 1.4 → 20.99… → E (Eleonora +5 DEX on soulsplanner)
    expect(scalingGrade(15, 1.4)).toBe('E');
    // f32(1.35) is just above 1.35 → 81.00… → B (Whip Dark +10)
    expect(scalingGrade(60, 1.35)).toBe('B');
    // f32(1.8) is just below 1.8 → 80.99… → C (Notched Whip Simple +10)
    expect(scalingGrade(45, 1.8)).toBe('C');
  });
});
