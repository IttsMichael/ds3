import { BUILD_STATS, classStats, optimalClass, type Build, type WeaponSlot } from '../calc/build';
import type { StartingClass } from '../calc/bestStats';
import type { CalcCorrectGraphEntry, Weapon } from '../calc/types';
import { maxFp, maxHp, maxStamina } from '../calc/player';
import { EMPTY, type SaveCharacter, type SaveSystem } from './character';

/** Weapon id = base + infusion offset + level (extract/build_data.py INFUSION_OFFSETS). */
export const INFUSIONS = ['Normal', 'Heavy', 'Sharp', 'Refined', 'Simple', 'Crystal', 'Fire', 'Chaos', 'Lightning', 'Deep', 'Dark', 'Poison', 'Blood', 'Raw', 'Blessed', 'Hollow'];
const FISTS = 110000;

export interface WeaponRead {
  weapon: Weapon;
  slot: WeaponSlot;
  /** Infusion and level exist for this weapon. */
  valid: boolean;
}

/** Null when the id is not a weapon in our data (shields, catalysts not covered...). */
export function readWeapon(id: number, weapons: Weapon[]): WeaponRead | null {
  const weapon = weapons.find((w) => w.id === id - (id % 10000));
  if (!weapon) return null;
  const infusion = INFUSIONS[Math.floor((id % 10000) / 100)] ?? `#${Math.floor((id % 10000) / 100)}`;
  const level = id % 100;
  return { weapon, slot: { weaponId: weapon.id, infusion, level }, valid: !!weapon.infusions[infusion] && level <= weapon.maxUpgrade };
}

export interface Check {
  label: string;
  /** null: cannot be checked with our data. */
  ok: boolean | null;
  detail?: string;
}

export interface ReportData {
  classes: StartingClass[];
  weapons: Weapon[];
  ringIds: Set<number>;
  graphs: Record<string, CalcCorrectGraphEntry>;
}

export function checkCharacter(c: SaveCharacter, system: SaveSystem, checksumOk: boolean, data: ReportData): Check[] {
  const summary = system.summaries[c.slot];
  const cls = data.classes[c.classIndex];
  const statTotal = BUILD_STATS.reduce((s, k) => s + c.stats[k], 0);
  const hands = [...c.right, ...c.left].filter((id) => id !== EMPTY && id !== FISTS);
  const reads = hands.map((id) => ({ id, read: readWeapon(id, data.weapons) }));
  const badWeapons = reads.filter((r) => r.read && !r.read.valid).map((r) => `${r.read!.weapon.name} ${r.read!.slot.infusion} +${r.read!.slot.level}`);
  const unknownWeapons = reads.filter((r) => !r.read).length;
  const rings = c.rings.filter((id) => id !== EMPTY);
  const unknownRings = rings.filter((id) => !data.ringIds.has(id));
  const statsOff = cls ? BUILD_STATS.filter((k) => c.stats[k] < classStats(cls)[k] || c.stats[k] > 99) : [];

  return [
    { label: 'File checksum', ok: checksumOk },
    {
      label: 'Steam ID matches the save file',
      ok: c.steamId === system.steamId,
      detail: c.steamId == null ? 'not found in the character' : c.steamId === system.steamId ? undefined : `character ${c.steamId}, save ${system.steamId}`,
    },
    {
      label: 'Load screen shows the same name and level',
      ok: summary?.name === c.name && summary?.level === c.level,
      detail: summary && (summary.name !== c.name || summary.level !== c.level) ? `load screen: ${summary.name} level ${summary.level}` : undefined,
    },
    // Every class has stat total − level = 89 (calc/build.ts soulLevel).
    { label: 'Level matches the stats', ok: statTotal - 89 === c.level, detail: statTotal - 89 === c.level ? undefined : `stats give level ${statTotal - 89}` },
    {
      label: 'HP and FP match the stats',
      ok: c.hp.base === maxHp(data.graphs, c.stats.vig) && c.fp.base === maxFp(data.graphs, c.stats.att),
      detail: c.hp.base !== maxHp(data.graphs, c.stats.vig) || c.fp.base !== maxFp(data.graphs, c.stats.att)
        ? `stored ${c.hp.base} HP, ${c.fp.base} FP; stats give ${maxHp(data.graphs, c.stats.vig)}, ${maxFp(data.graphs, c.stats.att)}`
        : undefined,
    },
    {
      label: 'Stamina matches Endurance',
      ok: maxStamina(c.stats.end) == null ? null : c.stamina.base === maxStamina(c.stats.end),
      detail: maxStamina(c.stats.end) == null ? `not known for Endurance ${c.stats.end}` : c.stamina.base === maxStamina(c.stats.end) ? undefined : `stored ${c.stamina.base}, Endurance gives ${maxStamina(c.stats.end)}`,
    },
    {
      label: 'Stats between the class start and 99',
      ok: cls ? statsOff.length === 0 : false,
      detail: !cls ? `unknown class ${c.classIndex}` : statsOff.length ? statsOff.join(', ') : undefined,
    },
    {
      label: 'Weapon infusions and upgrade levels exist',
      ok: badWeapons.length ? false : unknownWeapons === hands.length && hands.length ? null : true,
      detail: [badWeapons.join(', '), unknownWeapons ? `${unknownWeapons} not in our data (shields and some others are not covered)` : ''].filter(Boolean).join('; ') || undefined,
    },
    { label: 'Rings are known', ok: unknownRings.length ? null : true, detail: unknownRings.length ? `not in our data: ${unknownRings.join(', ')}` : undefined },
  ];
}

/** The character as a planner build. Items our data does not cover are left empty. */
export function characterBuild(c: SaveCharacter, data: ReportData & { armorIds: Set<number> }): Build {
  const slot = (id: number) => (id === EMPTY || id === FISTS ? null : readWeapon(id, data.weapons)?.slot ?? null);
  const known = (ids: Set<number>) => (id: number) => (ids.has(id) ? id : null);
  return {
    // An unknown class byte: the class that fits the stats, so the planner does not raise any of them.
    className: (data.classes[c.classIndex] ?? optimalClass(data.classes, c.stats).cls).name,
    stats: { ...c.stats },
    right: c.right.map(slot),
    left: c.left.map(slot),
    rings: c.rings.map(known(data.ringIds)),
    gender: 'male',
    hollowing: 0,
    twoHanded: false,
    spells: [],
    items: [],
    armor: c.armor.map(known(data.armorIds)),
    ammo: [null, null, null, null],
    covenant: null,
  };
}
