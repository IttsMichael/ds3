import type { CalcCorrectGraphEntry } from './types';
import type { BuildStats } from './build';
import { BUILD_STATS } from './build';
import { calcCorrect } from './scaling';

type Graphs = Record<string, CalcCorrectGraphEntry>;
const curve = (graphs: Graphs, id: number, x: number) => Math.floor(calcCorrect(x, graphs[String(id)]));

// Curve ids in CalcCorrectGraph, matched against in-game values (2026-12-02, owner's screenshots):
// 100 Vigor -> HP (40 -> 1213, 27 -> 1000, 28 -> 1019), 101 Attunement -> FP (10 -> 93, 11 -> 98),
// 110 stat total (= SL + 89) -> base resistance (160 -> 130, 176 -> 146), 120 Vigor -> extra frost (40 -> +30).
// Defense: 102 stat total + one stat curve per type, summed, then floored; fits all 26 level-up
// previews (see player.test.ts). 132-135 are identical curves, so which id belongs to which type is
// not observable; the stat for each type is.

/** Max HP, unembered, no rings. */
export const maxHp = (graphs: Graphs, vig: number) => curve(graphs, 100, vig);

export const maxFp = (graphs: Graphs, att: number) => curve(graphs, 101, att);

/**
 * Base stamina by Endurance. No CalcCorrectGraph curve gives these. Source: the owner's level-up
 * previews 2026-12-03 (9-40 and 45-99 below), identical to the Fextralife Endurance table for 9-40,
 * which adds 41. Other values are unknown: a straight line fits all points above 40 but is not
 * confirmed between them. Written by the save editor and confirmed in game: Endurance 23 → 24
 * showed 120 stamina (owner, 2026-12-03).
 */
const STAMINA: Record<number, number> = {
  ...Object.fromEntries([92, 94, 95, 97, 98, 100, 102, 104, 106, 108, 110, 112, 114, 116, 118, 120, 122, 125, 127, 129, 132, 134, 136, 139, 141, 144, 146, 149, 152, 154, 157, 160, 160].map((s, i) => [i + 9, s])),
  45: 160, 50: 161, 60: 163, 70: 165, 80: 166, 90: 168, 99: 170,
};

/** Undefined where the value is not known (see STAMINA). */
export const maxStamina = (end: number): number | undefined => STAMINA[end];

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

export function baseDefense(graphs: Graphs, s: BuildStats) {
  const c = (id: number, x: number) => calcCorrect(x, graphs[String(id)]);
  const base = c(102, statTotal(s));
  const phys = Math.floor(base + c(130, s.str) + c(131, s.vit));
  return {
    physical: phys, strike: phys, slash: phys, thrust: phys,
    magic: Math.floor(base + c(132, s.int)),
    fire: Math.floor(base + c(134, s.str)),
    lightning: Math.floor(base + c(135, s.end)),
    dark: Math.floor(base + c(133, s.fth)),
  };
}

/**
 * Armor pieces combined: absorption and poise multiply ((1 - product of rates) x 100),
 * resistances add. Matches the status screen with full Herald set (2026-12-02):
 * 24.454 physical, 7.694 lightning, poise 18.36, armor resist 118 / 76 / 85 / 48.
 */
export function combineArmor(pieces: { cutRates: Record<string, number>; poiseRate: number; resist: Record<string, number> }[]) {
  const absorption: Record<string, number> = {};
  for (const t of ['physical', 'strike', 'slash', 'thrust', 'magic', 'fire', 'lightning', 'dark'])
    absorption[t] = (1 - pieces.reduce((p, a) => p * a.cutRates[t], 1)) * 100;
  const resist: Record<string, number> = { bleed: 0, poison: 0, frost: 0, curse: 0 };
  for (const a of pieces) for (const k in resist) resist[k] += a.resist[k];
  return { absorption, poise: (1 - pieces.reduce((p, a) => p * a.poiseRate, 1)) * 100, resist };
}

/** Menu value of an armor cut rate or poise rate: 0.907 -> 9.3. */
export const absorptionShown = (rate: number) => Math.round((1 - rate) * 1000) / 10;
