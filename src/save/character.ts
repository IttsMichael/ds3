import { BUILD_STATS, type BuildStats } from '../calc/build';
import { maxFp, maxHp, maxStamina, statTotal } from '../calc/player';
import type { CalcCorrectGraphEntry } from '../calc/types';

/**
 * Reading a decrypted character entry (USER_DATA000-009) and the system entry (USER_DATA010).
 * Offsets: alfizari/Dark-Souls-3-Save-Editor-PS4-PC (main_ds3.py: item table, stats, name,
 * block chain to the Steam ID); equipment, class and summaries found in the owner's saves.
 * Each is marked with how far it is checked.
 */
export interface SaveCharacter {
  slot: number;
  name: string;
  /** Index into classes.json (Knight 0 ... Deprived 9). Confirmed by the owner (2026-12-03): Knight → Deprived edited with an online editor showed up here. */
  classIndex: number;
  level: number;
  stats: BuildStats;
  /** 0 = first playthrough. Confirmed by the owner (NG+ reads 1). */
  ngCycle: number;
  steamId: bigint | null;
  hp: Pool;
  fp: Pool;
  stamina: Pool;
  /** Item ids, 0xFFFFFFFF = empty. Weapons R1-R3 / L1-L3, armor head/chest/hands/legs, rings 1-4. */
  right: number[];
  left: number[];
  armor: number[];
  rings: number[];
}

/** As stored: base = from the stat curve, max = with ring and ember effects. */
export interface Pool {
  current: number;
  max: number;
  base: number;
}

export interface SaveSystem {
  steamId: bigint;
  /** Load-screen summary per character slot. */
  summaries: { name: string; level: number }[];
}

export const EMPTY = 0xffffffff;
const ITEM_TABLE = 0x70;
const ITEM_SLOTS = 6144;

/** End of the item table: 8 bytes per entry, weapons and armor 52 more (main_ds3.py Item). */
function itemTableEnd(v: DataView): number {
  let o = ITEM_TABLE;
  for (let i = 0; i < ITEM_SLOTS; i++) {
    const type = v.getUint32(o, true) >>> 28;
    o += 8;
    if (type === 0x8 || type === 0x9) o += 52;
  }
  return o;
}

// Relative to the item table end + 0x13F (main_ds3.py stats_offsets_for_stats_tap). Matches the in-game menu of the owner's character.
const STAT_OFFSETS: Record<keyof BuildStats, number> = {
  vig: -267, att: -263, end: -259, vit: -227, str: -255, dex: -251, int: -247, fth: -243, lck: -239,
};
const LEVEL_OFFSET = -223;
// Current, max, base, 4 bytes each, same reference point. Base HP and FP match the Vigor and
// Attunement curves in the owner's saves; the game keeps them as stored when stats change
// (owner's test 2026-12-03: Vigor 27 → 28 by edit still showed 1000 HP; with HP written too,
// the game showed level 88, Vigor 28, 1019 HP).
const POOL_OFFSETS = { hp: -311, fp: -299, stamina: -283 } as const;

const readPool = (v: DataView, at: number): Pool => ({ current: v.getUint32(at, true), max: v.getUint32(at + 4, true), base: v.getUint32(at + 8, true) });

function writePool(v: DataView, at: number, base: number) {
  const old = readPool(v, at);
  // Keep the stored ring/ember share of the maximum; a full pool stays full.
  const max = old.base ? Math.floor((base * old.max) / old.base) : base;
  const current = old.current === old.max ? max : Math.min(old.current, max);
  v.setUint32(at, current, true);
  v.setUint32(at + 4, max, true);
  v.setUint32(at + 8, base, true);
}

function utf16(v: DataView, o: number, bytes: number): string {
  let s = '';
  for (let i = 0; i < bytes; i += 2) {
    const c = v.getUint16(o + i, true);
    if (!c) break;
    s += String.fromCharCode(c);
  }
  return s;
}

const u32s = (v: DataView, o: number, n: number) => Array.from({ length: n }, (_, i) => v.getUint32(o + i * 4, true));

/** Null for an empty slot. Throws (RangeError) when the data is too short for the layout. */
export function readCharacter(plain: Uint8Array, slot: number): SaveCharacter | null {
  const v = new DataView(plain.buffer, plain.byteOffset, plain.byteLength);
  const end = itemTableEnd(v);
  const fixed = end + 0x13f;
  const level = v.getUint32(fixed + LEVEL_OFFSET, true);
  if (level === 0) return null;
  const stats = Object.fromEntries(BUILD_STATS.map((k) => [k, v.getUint32(fixed + STAT_OFFSETS[k], true)])) as unknown as BuildStats;

  const nameAt = end + 120;
  // Equipment after the name: L1 R1 L2 R2 L3 R3 (confirmed in game by the owner with six different weapons), then 6 ammo slots, armor (checked: Knight and Fallen Knight sets),
  // one unknown slot, 4 rings (checked: the owner's four rings).
  const hands = u32s(v, nameAt + 0x1ec, 6);
  return {
    slot,
    name: utf16(v, nameAt, 32),
    classIndex: v.getUint8(nameAt + 0x26),
    level,
    stats,
    ngCycle: v.getUint16(newGamePlusOffset(v, end), true),
    steamId: steamId(v, end),
    hp: readPool(v, fixed + POOL_OFFSETS.hp),
    fp: readPool(v, fixed + POOL_OFFSETS.fp),
    stamina: readPool(v, fixed + POOL_OFFSETS.stamina),
    left: [hands[0], hands[2], hands[4]],
    right: [hands[1], hands[3], hands[5]],
    armor: u32s(v, nameAt + 0x21c, 4),
    rings: u32s(v, nameAt + 0x230, 4),
  };
}

/**
 * A copy with new stats, the level they give (stat total − 89) and HP, FP and stamina from them.
 * Throws for an Endurance whose stamina is not known.
 */
export function withStats(plain: Uint8Array<ArrayBuffer>, stats: BuildStats, graphs: Record<string, CalcCorrectGraphEntry>): Uint8Array<ArrayBuffer> {
  const out = plain.slice();
  const v = new DataView(out.buffer);
  const fixed = itemTableEnd(v) + 0x13f;
  for (const k of BUILD_STATS) v.setUint32(fixed + STAT_OFFSETS[k], stats[k], true);
  v.setUint32(fixed + LEVEL_OFFSET, statTotal(stats) - 89, true);
  writePool(v, fixed + POOL_OFFSETS.hp, maxHp(graphs, stats.vig));
  writePool(v, fixed + POOL_OFFSETS.fp, maxFp(graphs, stats.att));
  const stamina = maxStamina(stats.end);
  if (stamina == null) throw new Error(`Stamina at Endurance ${stats.end} is not known yet.`);
  writePool(v, fixed + POOL_OFFSETS.stamina, stamina);
  return out;
}

// Block chain from main_ds3.py parse_save.
function newGamePlusOffset(v: DataView, end: number): number {
  let o = end + 0x13f + 0x1dd + 0x8808 + 0x11c;
  o += 4 + v.getUint32(o, true) * 8 + 0x18c + 4 + 0x8800 + 0xc + 0xa4;
  o += 4 + v.getUint32(o, true) * 4;
  return o + 0x92;
}

/** The character's copy of the account Steam ID: after 12 0xFF bytes and a non-zero byte, past the variable blocks. */
function steamId(v: DataView, end: number): bigint | null {
  let o = newGamePlusOffset(v, end) + 0xbcc + 0x33e5e;
  for (let i = 0; i < 3; i++) o += 4 + v.getUint32(o, true);
  o += 0xe + 0x6a;
  o += 4 + v.getUint32(o, true) + 4;
  o += 4 + v.getUint32(o, true);
  for (let p = o; p + 0x24 <= v.byteLength; p++) {
    let ff = true;
    for (let j = 0; j < 12 && ff; j++) ff = v.getUint8(p + j) === 0xff;
    if (ff && v.getUint8(p + 12) !== 0) return v.getBigUint64(p + 0x1c, true);
  }
  return null;
}

// Found in the owner's save: Steam ID at 8 (equals the save folder name); one 0x22A-byte summary
// per slot, name at 0x10A2, level 0x22 after the name.
const summaryAt = (slot: number) => 0x10a2 + slot * 0x22a;

export function readSystem(plain: Uint8Array): SaveSystem {
  const v = new DataView(plain.buffer, plain.byteOffset, plain.byteLength);
  const summaries = Array.from({ length: 10 }, (_, i) => ({ name: utf16(v, summaryAt(i), 32), level: v.getUint32(summaryAt(i) + 0x22, true) }));
  return { steamId: v.getBigUint64(8, true), summaries };
}

/** A copy of the system data with a new load-screen level for one slot. */
export function withSummaryLevel(plain: Uint8Array<ArrayBuffer>, slot: number, level: number): Uint8Array<ArrayBuffer> {
  const out = plain.slice();
  new DataView(out.buffer).setUint32(summaryAt(slot) + 0x22, level, true);
  return out;
}
