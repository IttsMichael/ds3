import type { CalcCorrectGraphEntry } from './types';

/** Formula source: ds3-frame-dps (MIT), confirmed against CalcCorrectGraph param structure. */
export function calcCorrect(stat: number, graph: CalcCorrectGraphEntry): number {
  const { maxVal, maxGrowVal, adjPt } = graph;

  if (stat <= maxVal[0]) return maxGrowVal[0];
  if (stat >= maxVal[4]) return maxGrowVal[4];

  let i = 0;
  for (i = 0; i < 4; i++) {
    if (stat < maxVal[i + 1]) break;
  }

  const statMin = maxVal[i];
  const statMax = maxVal[i + 1];
  const growMin = maxGrowVal[i];
  const growMax = maxGrowVal[i + 1];
  const adj = adjPt[i];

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
