import type { CalcCorrectGraphEntry } from './types';
import type { BuildStats } from './build';
import { BUILD_STATS } from './build';
import { calcCorrect } from './scaling';

type Graphs = Record<string, CalcCorrectGraphEntry>;
const curve = (graphs: Graphs, id: number, x: number) => Math.floor(calcCorrect(x, graphs[String(id)]));

// Curve ids in CalcCorrectGraph, matched against in-game values (2026-12-02, owner's screenshots):
// 100 Vigor -> HP (40 -> 1213, 27 -> 1000, 28 -> 1019), 101 Attunement -> FP (10 -> 93, 11 -> 98),
// 110 stat total (= SL + 89) -> base resistance (160 -> 130, 176 -> 146), 120 Vigor -> extra frost (40 -> +30).

/** Max HP, unembered, no rings. */
export const maxHp = (graphs: Graphs, vig: number) => curve(graphs, 100, vig);

/** Max FP, no rings. */
export const maxFp = (graphs: Graphs, att: number) => curve(graphs, 101, att);

/** Sum of the nine stats; soul level is this minus 89. */
export const statTotal = (s: BuildStats) => BUILD_STATS.reduce((n, k) => n + s[k], 0);

/**
 * Resistances without armor. Frost adds the Vigor curve 120. Curves 121-124 have the
 * same shape and likely add the other resistances from other stats; which stat drives
 * which is unverified, so they are left out (they are 0 for every stat up to 30).
 */
export function baseResist(graphs: Graphs, s: BuildStats) {
  const base = curve(graphs, 110, statTotal(s));
  return { bleed: base, poison: base, frost: base + curve(graphs, 120, s.vig), curse: base };
}

/** Menu value of an armor cut rate or poise rate: 0.907 -> 9.3. */
export const absorptionShown = (rate: number) => Math.round((1 - rate) * 1000) / 10;
