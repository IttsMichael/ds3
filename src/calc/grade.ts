export type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'E';

const THRESHOLDS: [number, Grade][] = [
  [141, 'S'],
  [101, 'A'],
  [81, 'B'],
  [51, 'C'],
  [21, 'D'],
];

/**
 * Effective scaling value: coefficient × reinforce scaling rate, using the
 * game's 32-bit stored values. Math.fround recovers the f32 values from the
 * decimals in our JSON, so 15 × 1.4 is 20.9999997 (E), not 21 (D).
 */
export function scalingValue(coefficient: number, rate: number): number {
  return Math.fround(coefficient) * Math.fround(rate);
}

/**
 * Scaling letter for a coefficient at an upgrade level; null if no scaling.
 * Thresholds: E > 0, D ≥ 21, C ≥ 51, B ≥ 81, A ≥ 101, S ≥ 141.
 * Source: matches all 89,708 letters shown on soulsplanner; not yet checked
 * against the in-game menu.
 */
export function scalingGrade(coefficient: number, rate: number): Grade | null {
  const value = scalingValue(coefficient, rate);
  if (value <= 0) return null;
  for (const [min, grade] of THRESHOLDS) if (value >= min) return grade;
  return 'E';
}
