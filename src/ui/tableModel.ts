import type {
  DamageType,
  Enemy,
  LookupTables,
  ScalingStat,
  Stats,
  StatusType,
  StatusValues,
  Weapon,
} from '../calc/types';
import {
  calculateAR,
  effectiveStats,
  getReinforce,
  levelForWeapon,
  unmetRequirements,
  type ARResult,
} from '../calc/ar';
import { calculateSpellBuff } from '../calc/spellBuff';
import { calculateStatus } from '../calc/status';
import { bestDps, type BestDps } from '../calc/dps';
import { damageAgainst } from '../calc/defense';
import { scalingGrade, scalingValue, type Grade } from '../calc/grade';

/** Pure table logic for the weapon calculator: rows, filters, sorting, groups. */

export const REQ_STATS = ['str', 'dex', 'int', 'fth'] as const;
export const SCALING_STATS: ScalingStat[] = ['str', 'dex', 'int', 'fth', 'lck'];
export const INFUSION_ORDER = [
  'Normal', 'Heavy', 'Sharp', 'Refined', 'Simple', 'Crystal', 'Fire', 'Chaos',
  'Lightning', 'Deep', 'Dark', 'Poison', 'Blood', 'Raw', 'Blessed', 'Hollow',
];

export interface CalcSettings {
  stats: Stats;
  /** Global upgrade level 0-10; +5 weapons use half (levelForWeapon). */
  level: number;
  twoHanding: boolean;
  /** Target for DPS. */
  enemy: Enemy;
  /** Attack power as damage of one hit against the enemy instead of menu AR. */
  enemyOnAR: boolean;
}

export interface Row {
  key: string;
  weapon: Weapon;
  infusion: string;
  level: number;
  ar: ARResult;
  status: StatusValues;
  spellBuff: number | null;
  /** Highest sustained DPS of any attack chain; null without chains. */
  dps: BestDps | null;
  /** Scaling per stat; zero/null when the stat affects nothing on this weapon. */
  scaling: Record<ScalingStat, { value: number; grade: Grade | null }>;
  /** Requirement stats not met with the current stats and grip. */
  unmet: Set<string>;
}

export function buildRows(weapons: Weapon[], s: CalcSettings, tables: LookupTables): Row[] {
  const rows: Row[] = [];
  for (const weapon of weapons) {
    const level = levelForWeapon(weapon, s.level);
    const stats = effectiveStats(weapon, s.stats, s.twoHanding);
    const unmet = new Set<string>(unmetRequirements(weapon, stats));
    for (const infusion of INFUSION_ORDER) {
      const inf = weapon.infusions[infusion];
      if (!inf) continue;
      const reinforce = getReinforce(weapon, infusion, level, tables);
      const status = calculateStatus(weapon, infusion, stats, level, tables);
      const used = usedStats(weapon, infusion, status, tables);
      const scaling = {} as Row['scaling'];
      for (const stat of SCALING_STATS) {
        const coeff = used.has(stat) ? inf.scaling[stat] : 0;
        scaling[stat] = {
          value: coeff > 0 ? scalingValue(coeff, reinforce.scalingRates[stat]) : 0,
          grade: scalingGrade(coeff, reinforce.scalingRates[stat]),
        };
      }
      rows.push({
        key: `${weapon.id}:${infusion}`,
        weapon,
        infusion,
        level,
        ar: s.enemyOnAR
          ? damageAgainst(calculateAR(weapon, infusion, s.stats, level, s.twoHanding, tables), weapon.physType, s.enemy)
          : calculateAR(weapon, infusion, s.stats, level, s.twoHanding, tables),
        status,
        spellBuff: calculateSpellBuff(weapon, infusion, stats, level, tables),
        dps: bestDps(weapon, infusion, s.stats, level, tables, s.enemy),
        scaling,
        unmet,
      });
    }
  }
  return rows;
}

/**
 * Stats that change something on this weapon: a damage type it has that
 * AttackElementCorrect lets the stat scale, or (luck) bleed/poison buildup.
 * Many weapons carry a luck coefficient that nothing uses.
 */
function usedStats(weapon: Weapon, infusion: string, status: StatusValues, tables: LookupTables): Set<ScalingStat> {
  const inf = weapon.infusions[infusion];
  const flags = tables.attackElementCorrect[String(inf.attackElementCorrectId)];
  const used = new Set<ScalingStat>();
  for (const [dmg, base] of Object.entries(inf.baseDamage) as [DamageType, number][]) {
    if (base <= 0) continue;
    for (const stat of SCALING_STATS) if (flags[dmg][stat]) used.add(stat);
  }
  if (status.bleed || status.poison) used.add('lck');
  return used;
}

export interface Filters {
  groups: Set<string>;
  infusions: Set<string>;
  effectiveOnly: boolean;
  buffableOnly: boolean;
  /** Keep only the best infusion per weapon: highest total AR, or highest DPS with `bestBy: 'dps'`. */
  bestOnly: boolean;
  bestBy?: 'ar' | 'dps';
  search: string;
}

/** "Best infusion" follows the sort: highest DPS when sorting by DPS, otherwise highest total AR. */
export function bestByForSort(sort: Sort | null): 'ar' | 'dps' {
  return sort?.key === 'dps' ? 'dps' : 'ar';
}

export function filterRows(rows: Row[], f: Filters): Row[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  const kept = rows.filter((r) => {
    if (!f.groups.has(r.weapon.weaponType)) return false;
    if (!f.infusions.has(r.infusion)) return false;
    if (f.effectiveOnly && r.unmet.size > 0) return false;
    if (f.buffableOnly && !r.weapon.buffable) return false;
    if (words.length) {
      const text = `${r.weapon.name} ${r.infusion}`.toLowerCase();
      if (!words.every((w) => text.includes(w))) return false;
    }
    return true;
  });
  if (!f.bestOnly) return kept;

  const value = f.bestBy === 'dps' ? (r: Row) => r.dps?.dps ?? -1 : (r: Row) => r.ar.total;
  const best = new Map<number, Row>();
  for (const r of kept) {
    const cur = best.get(r.weapon.id);
    if (!cur || value(r) > value(cur)) best.set(r.weapon.id, r);
  }
  return kept.filter((r) => best.get(r.weapon.id) === r);
}

export type SortKey =
  | 'name'
  | `req.${(typeof REQ_STATS)[number]}`
  | `scale.${ScalingStat}`
  | `ar.${DamageType}`
  | 'ar.total'
  | StatusType
  | 'spellBuff'
  | 'dps';

export type SortDir = 'asc' | 'desc';

export interface Sort {
  key: SortKey;
  dir: SortDir;
}

/** Direction of the first click: names and costs low first, everything else high first. */
export function defaultDir(key: SortKey): SortDir {
  return key === 'name' || key.startsWith('req.') ? 'asc' : 'desc';
}

/** Click on a header: new column starts with its default, same column flips. */
export function nextSort(current: Sort | null, key: SortKey): Sort {
  if (current?.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: defaultDir(key) };
}

/** Sort value; null means "no value" (always sorted last). */
export function sortValue(r: Row, key: SortKey): number | string | null {
  if (key === 'name') return `${r.weapon.name} ${INFUSION_ORDER.indexOf(r.infusion)}`;
  if (key === 'dps') return r.dps?.dps ?? null;
  if (key === 'spellBuff') return r.spellBuff;
  if (key === 'ar.total') return r.ar.total;
  if (key === 'bleed' || key === 'poison' || key === 'frost') return r.status[key] ?? null;
  const [kind, field] = key.split('.') as [string, string];
  if (kind === 'req') return r.weapon.requirements[field as (typeof REQ_STATS)[number]];
  if (kind === 'scale') return r.scaling[field as ScalingStat].value || null;
  return r.ar.perType[field as DamageType] || null;
}

/** Default order (no sort chosen): game menu order, then infusion order. */
function menuOrder(a: Row, b: Row): number {
  return a.weapon.sortId - b.weapon.sortId || INFUSION_ORDER.indexOf(a.infusion) - INFUSION_ORDER.indexOf(b.infusion);
}

export function sortRows(rows: Row[], sort: Sort | null): Row[] {
  const out = [...rows];
  if (!sort) return out.sort(menuOrder);
  const sign = sort.dir === 'asc' ? 1 : -1;
  return out.sort((a, b) => {
    const va = sortValue(a, sort.key);
    const vb = sortValue(b, sort.key);
    if (va === null || vb === null) return va === vb ? menuOrder(a, b) : va === null ? 1 : -1;
    const c = typeof va === 'string' ? va.localeCompare(vb as string) : va - (vb as number);
    return c * sign || menuOrder(a, b);
  });
}

export interface Group {
  type: string | null;
  rows: Row[];
}

/** Split sorted rows into weapon classes in menu order, keeping the sort inside each class. */
export function groupRows(rows: Row[], showGroups: boolean): Group[] {
  if (!showGroups) return [{ type: null, rows }];
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const list = groups.get(r.weapon.weaponType);
    if (list) list.push(r);
    else groups.set(r.weapon.weaponType, [r]);
  }
  const firstSortId = (list: Row[]) => Math.min(...list.map((r) => r.weapon.sortId));
  return [...groups.entries()]
    .sort((a, b) => firstSortId(a[1]) - firstSortId(b[1]))
    .map(([type, list]) => ({ type, rows: list }));
}

/** Weapon classes in menu order. */
export function weaponTypes(weapons: Weapon[]): string[] {
  const first = new Map<string, number>();
  for (const w of weapons) first.set(w.weaponType, Math.min(first.get(w.weaponType) ?? Infinity, w.sortId));
  return [...first.entries()].sort((a, b) => a[1] - b[1]).map(([t]) => t);
}
