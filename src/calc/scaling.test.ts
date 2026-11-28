import { describe, it, expect } from 'vitest';
import { calcCorrect } from './scaling';
import type { CalcCorrectGraphEntry } from './types';

/**
 * CalcCorrectGraph ID 0 (standard physical scaling curve).
 * Source: Paramdex / tzbob/ds3-ar CalcCorrectGraphOut.csv
 */
const GRAPH_0: CalcCorrectGraphEntry = {
  maxVal: [1, 18, 40, 60, 99],
  maxGrowVal: [0, 25, 75, 85, 100],
  adjPt: [1.2, -1.2, 1, 1.5, 1],
};

/**
 * Reference values from ds3-frame-dps (MIT) pre-computed saturation table.
 * These are the expected outputs for Graph ID 0 at various stat levels.
 */
const REFERENCE_VALUES: [number, number][] = [
  [1, 0.0],
  [10, 11.654],
  [20, 30.404],
  [30, 55.588],
  [40, 75.0],
  [50, 80.0],
  [60, 85.0],
  [70, 86.948],
  [80, 90.509],
  [99, 100.0],
];

describe('calcCorrect (CalcCorrectGraph piecewise interpolation)', () => {
  for (const [stat, expected] of REFERENCE_VALUES) {
    it(`Graph 0, stat ${stat} → ${expected}`, () => {
      const result = calcCorrect(stat, GRAPH_0);
      expect(result).toBeCloseTo(expected, 2);
    });
  }

  it('clamps stat at lower bound', () => {
    expect(calcCorrect(0, GRAPH_0)).toBe(0);
    expect(calcCorrect(-5, GRAPH_0)).toBe(0);
  });

  it('clamps stat at upper bound', () => {
    expect(calcCorrect(99, GRAPH_0)).toBe(100);
    expect(calcCorrect(150, GRAPH_0)).toBe(100);
  });

  it('handles linear segment (adjPt = 1) correctly', () => {
    // Between 40 and 60, adjPt = 1 (linear), growth from 75 to 85
    // At stat 50: exactly halfway → 80
    expect(calcCorrect(50, GRAPH_0)).toBeCloseTo(80.0, 2);
  });
});
