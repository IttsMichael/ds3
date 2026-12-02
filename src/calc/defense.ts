import { DAMAGE_TYPES, floorDisplay, type ARResult } from './ar';
import type { Enemy, PhysType } from './types';

/**
 * Source: heyobi/ds3-frame-dps (MIT, tools/compute_dps.py and docs/calc.js);
 * the same formula in a DS3 community post (Steam, 2017, citing r/darksouls3).
 * Checked in game (defense.test.ts): 11 hits on Iudex Gundyr and Vordt, AR 89 to
 * 416, physical/slash/strike/thrust, fire split, two-handed, multi-hit and dual
 * L1, all exact; heyobi reports boss hits at very high AR matching too.
 */
export function damageAfterDefense(attack: number, defense: number): number {
  if (attack <= 0) return 0;
  if (defense <= 0) return attack;
  const r = attack / defense;
  let m: number;
  if (r < 0.125) m = 0.1;
  else if (r < 1) m = (19.2 / 49) * (r - 0.125) ** 2 + 0.1;
  else if (r < 2.5) m = (-0.4 / 3) * (r - 2.5) ** 2 + 0.7;
  else if (r < 8) m = (-0.8 / 121) * (r - 8) ** 2 + 0.9;
  else m = 0.9;
  return m * attack;
}

/** mv: [physical, magic, fire, lightning, dark, physical type]. */
export function hitDamage(ar: number[], mv: number[], enemy: Enemy): number {
  let damage = 0;
  for (let d = 0; d < 5; d++) {
    const attack = (ar[d] * mv[d]) / 100;
    if (attack <= 0) continue;
    const multiplier = enemy.multiplier[d === 0 ? (mv[5] ?? 0) : d + 3];
    damage += damageAfterDefense(attack, enemy.defense[d]) * multiplier;
  }
  return damage;
}

export const NO_DEFENSE: Enemy = { name: 'No defense', defense: [0, 0, 0, 0, 0], multiplier: [1, 1, 1, 1, 1, 1, 1, 1] };

/**
 * Default target: defense 110 for every damage type and no absorption, so no
 * infusion is favoured. 110 is about the median defense of regular enemies
 * (112) and a little below the median main boss (117), NG, from NpcParam.
 */
export const TYPICAL_ENEMY: Enemy = {
  name: 'Typical enemy',
  defense: [110, 110, 110, 110, 110],
  multiplier: [1, 1, 1, 1, 1, 1, 1, 1],
};

/** From the unrounded AR, then floored like the game's damage numbers. */
export function damageAgainst(ar: ARResult, physType: PhysType, enemy: Enemy): ARResult {
  const perType = { ...ar.perType };
  const exact = { ...ar.exact };
  DAMAGE_TYPES.forEach((t, d) => {
    const mv = [0, 0, 0, 0, 0, physType];
    mv[d] = 100;
    const values = DAMAGE_TYPES.map((x) => (x === t ? ar.exact[t] : 0));
    exact[t] = hitDamage(values, mv, enemy);
    perType[t] = floorDisplay(exact[t]);
  });
  return { total: DAMAGE_TYPES.reduce((sum, t) => sum + perType[t], 0), perType, exact };
}
