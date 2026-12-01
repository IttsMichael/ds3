import type { RingInfo, Weapon } from '../calc/types';
import type { StartingClass } from '../calc/bestStats';
import { BUILD_STATS, classStats, type Build, type WeaponSlot } from '../calc/build';

/**
 * Share-link format, version 1, parts joined by "_":
 *   1 _ class name _ 9 stats (menu order, ".") _ R1 _ R2 _ R3 _ L1 _ L2 _ L3 _ ring1..4
 * A weapon is "id.Infusion.level", a ring its version id; empty = nothing equipped.
 * Old links must keep decoding: change the format only with a new version number.
 */
const VERSION = '1';

export interface BuildData {
  classes: StartingClass[];
  weapons: Weapon[];
  rings: RingInfo[];
}

export function defaultBuild(cls: StartingClass): Build {
  return { className: cls.name, stats: classStats(cls), right: [null, null, null], left: [null, null, null], rings: [null, null, null, null] };
}

const slotCode = (s: WeaponSlot | null) => (s ? `${s.weaponId}.${s.infusion}.${s.level}` : '');

export function encodeBuild(b: Build): string {
  return [VERSION, b.className, BUILD_STATS.map((k) => b.stats[k]).join('.'), ...b.right.map(slotCode), ...b.left.map(slotCode), ...b.rings.map((r) => (r == null ? '' : String(r)))].join('_');
}

/** Whole number in [min, max], else null. */
function int(text: string | undefined, min: number, max: number): number | null {
  if (!text || !/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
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
  if (parts[0] !== VERSION) return null;
  const cls = data.classes.find((c) => c.name === parts[1]);
  if (!cls) return null;

  let invalid = parts.length !== 13;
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
    const [id, infusion, level] = text.split('.');
    const weapon = data.weapons.find((w) => String(w.id) === id);
    const lvl = weapon && weapon.infusions[infusion] ? int(level, 0, weapon.maxUpgrade) : null;
    if (!weapon || lvl == null) {
      invalid = true;
      return null;
    }
    return { weaponId: weapon.id, infusion, level: lvl };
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

  return { build, invalid };
}
