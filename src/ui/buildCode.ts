import type { RingInfo, Weapon } from '../calc/types';
import type { StartingClass } from '../calc/bestStats';
import { BUILD_STATS, MAX_ITEMS, MAX_SPELLS, classStats, type Build, type WeaponSlot } from '../calc/build';

/**
 * Share-link format, parts joined by "_":
 *   version _ class name _ 9 stats (menu order, ".") _ R1 _ R2 _ R3 _ L1 _ L2 _ L3 _ ring1..4
 *   version 2 adds: _ gender (m/f) _ hollowing _ two-handed (0/1) _ spells (".") _ items (".")
 *   version 3 adds: _ head _ chest _ hands _ legs _ arrow1 _ arrow2 _ bolt1 _ bolt2 _ covenant (ids)
 *   version 4: same parts; spells and items are item ids (EquipParamGoods) instead of SpEffect ids
 * A weapon is "id.Infusion.level", a ring its version id, a spell or item its
 * item id; empty = nothing equipped. Old links must keep decoding: change
 * the format only with a new version number.
 */
const VERSION = '4';

export interface BuildData {
  classes: StartingClass[];
  weapons: Weapon[];
  rings: RingInfo[];
  /** Item ids that can go in the spell and item slots. */
  spellIds: Set<number>;
  itemIds: Set<number>;
  /** Links before version 4 stored buff SpEffect ids: SpEffect id → item id. */
  legacySpells: Map<number, number>;
  legacyItems: Map<number, number>;
  /** Armor ids per slot (head, chest, hands, legs), arrow ids (incl. greatarrows), bolt ids, covenant ids. */
  armorIds: Set<number>[];
  arrowIds: Set<number>;
  boltIds: Set<number>;
  covenantIds: Set<number>;
}

export function defaultBuild(cls: StartingClass): Build {
  return {
    className: cls.name, stats: classStats(cls), right: [null, null, null], left: [null, null, null], rings: [null, null, null, null],
    gender: 'male', hollowing: 0, twoHanded: false, spells: [], items: [],
    armor: [null, null, null, null], ammo: [null, null, null, null], covenant: null,
  };
}

export const slotCode = (s: WeaponSlot | null) => (s ? `${s.weaponId}.${s.infusion}.${s.level}` : '');

const id = (n: number | null) => (n == null ? '' : String(n));

export function encodeBuild(b: Build): string {
  return [
    VERSION, b.className, BUILD_STATS.map((k) => b.stats[k]).join('.'),
    ...b.right.map(slotCode), ...b.left.map(slotCode), ...b.rings.map((r) => (r == null ? '' : String(r))),
    b.gender === 'female' ? 'f' : 'm', String(b.hollowing), b.twoHanded ? '1' : '0', b.spells.join('.'), b.items.join('.'),
    ...b.armor.map(id), ...b.ammo.map(id), id(b.covenant),
  ].join('_');
}

/** Whole number in [min, max], else null. */
function int(text: string | undefined, min: number, max: number): number | null {
  if (!text || !/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
}

/** "id.Infusion.level" → weapon slot, or null if any part is invalid. */
export function decodeSlot(text: string, weapons: Weapon[]): WeaponSlot | null {
  const [id, infusion, level] = text.split('.');
  const weapon = weapons.find((w) => String(w.id) === id);
  const lvl = weapon && weapon.infusions[infusion] ? int(level, 0, weapon.maxUpgrade) : null;
  return weapon && lvl != null ? { weaponId: weapon.id, infusion, level: lvl } : null;
}

/**
 * Links can be old, cut off or edited by hand: every part is checked.
 * Returns null if the link is not a build at all; otherwise the build, with
 * each invalid part reset, and `invalid` set when that happened.
 */
export function decodeBuild(code: string, data: BuildData): { build: Build; invalid: boolean } | null {
  let parts: string[];
  try {
    parts = decodeURIComponent(code).split('_');
  } catch {
    return null; // broken %-escape
  }
  const version = parts[0];
  if (!['1', '2', '3', '4'].includes(version)) return null;
  const cls = data.classes.find((c) => c.name === parts[1]);
  if (!cls) return null;

  let invalid = parts.length !== ({ '1': 13, '2': 18, '3': 27, '4': 27 } as Record<string, number>)[version];
  const build = defaultBuild(cls);
  const base = classStats(cls);

  const stats = (parts[2] ?? '').split('.');
  BUILD_STATS.forEach((k, i) => {
    const v = int(stats[i], base[k], 99);
    if (v == null) invalid = true;
    else build.stats[k] = v;
  });

  const slot = (text: string | undefined): WeaponSlot | null => {
    if (!text) return null;
    const s = decodeSlot(text, data.weapons);
    if (!s) invalid = true;
    return s;
  };
  build.right = [3, 4, 5].map((i) => slot(parts[i]));
  build.left = [6, 7, 8].map((i) => slot(parts[i]));

  build.rings = [9, 10, 11, 12].map((i) => {
    const text = parts[i];
    if (!text) return null;
    const ok = data.rings.some((r) => r.versions.some((v) => String(v.id) === text));
    if (!ok) invalid = true;
    return ok ? Number(text) : null;
  });

  if (version === '1') return { build, invalid };

  if (parts[13] === 'f') build.gender = 'female';
  else if (parts[13] !== 'm') invalid = true;
  const hollowing = int(parts[14], 0, 99);
  if (hollowing == null) invalid = true;
  else build.hollowing = hollowing;
  if (parts[15] === '1') build.twoHanded = true;
  else if (parts[15] !== '0') invalid = true;

  const list = (text: string | undefined, ids: Set<number>, max: number, legacy: Map<number, number>): number[] => {
    if (!text) return [];
    const out: number[] = [];
    for (const t of text.split('.')) {
      const raw = int(t, 0, Number.MAX_SAFE_INTEGER);
      const id = raw != null && version !== '4' ? legacy.get(raw) ?? null : raw;
      if (id == null || !ids.has(id) || out.length >= max) invalid = true;
      else out.push(id);
    }
    return out;
  };
  build.spells = list(parts[16], data.spellIds, MAX_SPELLS, data.legacySpells);
  build.items = list(parts[17], data.itemIds, MAX_ITEMS, data.legacyItems);

  if (version === '2') return { build, invalid };

  const one = (text: string | undefined, ids: Set<number>): number | null => {
    if (!text) return null;
    const n = int(text, 0, Number.MAX_SAFE_INTEGER);
    if (n == null || !ids.has(n)) {
      invalid = true;
      return null;
    }
    return n;
  };
  build.armor = data.armorIds.map((ids, i) => one(parts[18 + i], ids));
  build.ammo = [data.arrowIds, data.arrowIds, data.boltIds, data.boltIds].map((ids, i) => one(parts[22 + i], ids));
  build.covenant = one(parts[26], data.covenantIds);

  return { build, invalid };
}
