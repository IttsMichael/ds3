import type { CalcCorrectGraphEntry } from './types';

/**
 * Evaluate a CalcCorrectGraph piecewise curve at a given stat value.
 *
 * The curve has 5 thresholds (maxVal) with corresponding output values
 * (maxGrowVal) and curvature adjustments (adjPt). Between each pair
 * of thresholds, the output is interpolated with an exponential curve
 * controlled by the adjustment point.
 *
 * Formula source: ds3-frame-dps (MIT), confirmed against CalcCorrectGraph
 * param structure.
 *
 * @param stat - The stat value (1-99)
 * @param graph - The CalcCorrectGraph entry
 * @returns The scaling multiplier (0-100 range, where 100 = full scaling)
 */
export function calcCorrect(stat: number, graph: CalcCorrectGraphEntry): number {
  const { maxVal, maxGrowVal, adjPt } = graph;

  // Clamp stat to valid range
  if (stat <= maxVal[0]) return maxGrowVal[0];
  if (stat >= maxVal[4]) return maxGrowVal[4];

  // Find which segment we're in
  let i = 0;
  for (i = 0; i < 4; i++) {
    if (stat < maxVal[i + 1]) break;
  }

  // Interpolate within segment [i, i+1]
  const statMin = maxVal[i];
  const statMax = maxVal[i + 1];
  const growMin = maxGrowVal[i];
  const growMax = maxGrowVal[i + 1];
  const adj = adjPt[i];

  // Ratio of how far through this segment we are
  const ratio = (stat - statMin) / (statMax - statMin);

  // Apply curvature: if adj > 0, curve bows upward; if < 0, downward
  let curvedRatio: number;
  if (adj > 0) {
    curvedRatio = Math.pow(ratio, adj);
  } else if (adj < 0) {
    curvedRatio = 1 - Math.pow(1 - ratio, -adj);
  } else {
    curvedRatio = ratio;
  }

  return growMin + (growMax - growMin) * curvedRatio;
}
