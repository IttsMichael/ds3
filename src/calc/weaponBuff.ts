import type { DamageValues, LookupTables, Weapon, WeaponBuff } from './types';
import { spellBuffParts } from './spellBuff';
import { DAMAGE_TYPES, floorDisplay, type ARResult } from './ar';

/** Catalyst spell buff terms (spellBuffParts); null for consumables. */
export type CatalystParts = { int: number; fth: number } | null;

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
 * Rings are not applied yet. For later, clutch rings (SpEffectParam
 * 112049000-112052000, *DamageRate2 1.15), in-game readings 2026-12-01, Long
 * Sword +0 10/10, 30 INT / 30 FTH, Lightning Blade + Lightning Clutch Ring:
 * Yorshka's Chime +0 → 256, Sunless Talisman +0 → 256. Plain ×1.15 on the buff
 * gives 257 for Yorshka's; floor(base × 1.15) before scaling fits both.
 */
export function buffAmount(buff: WeaponBuff, parts: CatalystParts): number {
  let value = buff.base;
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
export function applyBuff(ar: ARResult, buff: WeaponBuff, parts: CatalystParts): ARResult {
  const exact: DamageValues = { ...ar.exact, physical: ar.exact.physical * buff.physRate };
  if (buff.element) exact[buff.element] += buffAmount(buff, parts);
  const perType = { ...exact };
  for (const t of DAMAGE_TYPES) perType[t] = floorDisplay(exact[t]);
  return { total: floorDisplay(DAMAGE_TYPES.reduce((sum, t) => sum + exact[t], 0)), perType, exact };
}

/**
 * Example added AR of a scaling buff for each catalyst that casts it, at fully
 * upgraded catalysts and the given stat values (INT and FTH both set to the
 * value). null where the stat is below the spell's or catalyst's requirement.
 * Sorted by the value at the highest stat.
 */
export function catalystExamples(
  buff: WeaponBuff,
  catalysts: Weapon[],
  statValues: number[],
  tables: LookupTables,
): { catalyst: Weapon; values: (number | null)[] }[] {
  const rows = catalysts
    .filter((c) => buff.kind !== 'consumable' && c.casts.includes(buff.kind))
    .map((catalyst) => ({
      catalyst,
      values: statValues.map((v) => {
        const r = catalyst.requirements;
        const met = (s: 'int' | 'fth') => (s === 'int' ? buff.scalesInt : buff.scalesFth) ? v >= Math.max(r[s], buff.requirements[s]) : true;
        if (!met('int') || !met('fth')) return null;
        const stats = { str: 99, dex: 99, int: v, fth: v, lck: 10 };
        return buffAmount(buff, spellBuffParts(catalyst, 'Normal', stats, catalyst.maxUpgrade, tables));
      }),
    }));
  const last = (r: (typeof rows)[number]) => r.values[r.values.length - 1] ?? -1;
  return rows.sort((a, b) => last(b) - last(a));
}
