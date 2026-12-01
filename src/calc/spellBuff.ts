import type { LookupTables, Stats, Weapon } from './types';
import { calcCorrect } from './scaling';
import { floorDisplay, getReinforce } from './ar';

/** Spell buff lost per unmet INT or FTH requirement. */
export const SPELL_BUFF_PENALTY_PER_STAT = 40;

/**
 * Spell buff of a catalyst (weapons that can cast sorceries, miracles or
 * pyromancies); null for other weapons.
 *
 *   SB = 100 × (1 + (intCoeff × intRate × CalcCorrect_magic(INT)
 *                  + fthCoeff × fthRate × CalcCorrect_lightning(FTH)) / 10000)
 *
 * The INT part uses the weapon's magic curve id, the FTH part its lightning
 * curve id. If INT or FTH is below requirement, SB = 100 − 40 per unmet stat
 * (STR/DEX requirements do not matter).
 *
 * Sources: formula shape from ds3-frame-dps (MIT), which uses the dark curve
 * for FTH; the lightning curve fits all 363 soulsplanner values instead. In
 * game: Sorcerer's Staff +10 at 60 INT = 226, Saint's Talisman +10 at 10 FTH
 * = 60, Sunless Talisman +5 at 40/40 = 222.
 */
export function calculateSpellBuff(
  weapon: Weapon,
  infusionName: string,
  stats: Stats,
  upgradeLevel: number,
  tables: LookupTables,
): number | null {
  if (!weapon.castsSpells) return null;
  const unmet = (['int', 'fth'] as const).filter((s) => stats[s] < weapon.requirements[s]);
  if (unmet.length > 0) return 100 - SPELL_BUFF_PENALTY_PER_STAT * unmet.length;
  const parts = spellBuffParts(weapon, infusionName, stats, upgradeLevel, tables);
  return floorDisplay(100 + parts.int + parts.fth);
}

/**
 * The INT and FTH terms of the spell buff, unrounded (SB = 100 + int + fth when
 * requirements are met). Buff spells scale with one or both of them (weaponBuff.ts).
 */
export function spellBuffParts(
  weapon: Weapon,
  infusionName: string,
  stats: Stats,
  upgradeLevel: number,
  tables: LookupTables,
): { int: number; fth: number } {
  const reinforce = getReinforce(weapon, infusionName, upgradeLevel, tables);
  const infusion = weapon.infusions[infusionName];
  const part = (stat: 'int' | 'fth', graphId: number) => {
    const coeff = infusion.scaling[stat];
    if (coeff <= 0) return 0;
    const graph = tables.calcCorrectGraph[String(graphId)];
    if (!graph) throw new Error(`Missing CalcCorrectGraph ${graphId}`);
    return (coeff * reinforce.scalingRates[stat] * calcCorrect(stats[stat], graph)) / 100;
  };
  return { int: part('int', infusion.calcCorrectGraphIds.magic), fth: part('fth', infusion.calcCorrectGraphIds.lightning) };
}
