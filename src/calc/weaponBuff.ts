import type { DamageValues, WeaponBuff } from './types';
import { DAMAGE_TYPES, floorDisplay, type ARResult } from './ar';

/** Catalyst spell buff terms (spellBuffParts); null for consumables. */
export type CatalystParts = { int: number; fth: number } | null;

/** Clutch ring damage rate on its element (SpEffectParam 112049000-112052000, *DamageRate2). */
export const CLUTCH_RATE = 1.15;

/**
 * AR a buff adds to its element, unrounded:
 *
 *   base × (1 + INT part / 100 if scalesInt) × (1 + FTH part / 100 if scalesFth)
 *
 * base and the scaling flags come from SpEffectParam (magicAtkPower etc.,
 * bAdjustMagicAbility / bAdjustFaithAbility); the parts are the catalyst's two
 * spell buff terms. Source: fitted to the owner's in-game readings
 * (weaponBuff.test.ts); the common "base × spell buff / 100" does not fit them.
 * Spells scaling with one stat ignore the other term (Sunless Talisman).
 *
 * With a matching clutch ring the base is multiplied by 1.15 and rounded down
 * before scaling.
 * shortcut: clutch rule fits 2 readings (Lightning Blade 256); plain ×1.15 does
 * not. Re-check with more readings before showing it on the site.
 */
export function buffAmount(buff: WeaponBuff, parts: CatalystParts, clutch = false): number {
  let value = clutch ? Math.floor(buff.base * CLUTCH_RATE) : buff.base;
  if ((buff.scalesInt || buff.scalesFth) && !parts) throw new Error(`${buff.name} needs a catalyst`);
  if (buff.scalesInt) value *= 1 + parts!.int / 100;
  if (buff.scalesFth) value *= 1 + parts!.fth / 100;
  return value;
}

/**
 * AR with a buff: the buff adds to its element, physical is multiplied by
 * physRate (Blessed Weapon). The Status screen floors the sum of the unrounded
 * values (Long Sword 122.12 physical + CMW 122.44 shows 244, not 245), so total
 * is floor(sum exact) here, unlike calculateAR's sum of floored types.
 */
export function applyBuff(ar: ARResult, buff: WeaponBuff, parts: CatalystParts, clutch = false): ARResult {
  const exact: DamageValues = { ...ar.exact, physical: ar.exact.physical * buff.physRate };
  if (buff.element) exact[buff.element] += buffAmount(buff, parts, clutch);
  const perType = { ...exact };
  for (const t of DAMAGE_TYPES) perType[t] = floorDisplay(exact[t]);
  return { total: floorDisplay(DAMAGE_TYPES.reduce((sum, t) => sum + exact[t], 0)), perType, exact };
}
