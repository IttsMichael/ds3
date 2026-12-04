import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { md5 } from './md5';
import { parseSl2, decryptEntry, encryptEntry, entryIv } from './sl2';
import { readCharacter, readSystem, EMPTY, type SaveCharacter, type SaveSystem } from './character';
import { checkCharacter, characterBuild, readWeapon, type ReportData } from './report';
import { writeCharacter } from './write';
import { buildEquipData, checkEquipment, slotOptions } from './equip';
import { classes, weapons, ringInfo, armor, ammo, lookupTables } from '../data';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const text = (s: string) => new TextEncoder().encode(s);

describe('md5 (RFC 1321 test suite)', () => {
  it.each([
    ['', 'd41d8cd98f00b204e9800998ecf8427e'],
    ['abc', '900150983cd24fb0d6963f7d28e17f72'],
    ['message digest', 'f96b697d7cb7938d525a2f31aaf161d0'],
    ['12345678901234567890123456789012345678901234567890123456789012345678901234567890', '57edf4a22be3c955ac49da2e2107b67a'],
  ])('%j', (input, digest) => expect(hex(md5(text(input)))).toBe(digest));
});

/** A minimal BND4 with 11 entries of the given plain data, built like the game's files. */
async function fakeSl2(plains: Uint8Array<ArrayBuffer>[]): Promise<Uint8Array> {
  const blobs = await Promise.all(plains.map((p, i) => encryptEntry(p, new Uint8Array(16).fill(i))));
  const nameAt = 64 + 32 * plains.length;
  let dataAt = nameAt + plains.length * 26;
  const file = new Uint8Array(dataAt + blobs.reduce((s, b) => s + b.length, 0));
  const v = new DataView(file.buffer);
  file.set(text('BND4'));
  v.setInt32(12, plains.length, true);
  blobs.forEach((b, i) => {
    const p = 64 + 32 * i;
    v.setUint32(p, 0x50, true);
    v.setInt32(p + 4, -1, true);
    v.setBigInt64(p + 8, BigInt(b.length), true);
    v.setInt32(p + 16, dataAt, true);
    v.setInt32(p + 20, nameAt + i * 26, true);
    [...`USER_DATA${String(i).padStart(3, '0')}`].forEach((c, j) => v.setUint16(nameAt + i * 26 + j * 2, c.charCodeAt(0), true));
    file.set(b, dataAt);
    dataAt += b.length;
  });
  return file;
}

describe('sl2 container', () => {
  it('decrypts what it encrypts, with names and valid checksums', async () => {
    const plains = Array.from({ length: 11 }, (_, i) => new Uint8Array(40 + i).fill(i));
    const file = await fakeSl2(plains);
    const entries = parseSl2(file);
    expect(entries.map((e) => e.name)).toEqual(plains.map((_, i) => `USER_DATA${String(i).padStart(3, '0')}`));
    expect(entries.every((e) => e.checksumOk)).toBe(true);
    for (const e of entries) expect(await decryptEntry(file, e)).toEqual(plains[e.index]);
  });

  it('flags a changed byte as a checksum mismatch', async () => {
    const file = await fakeSl2(Array.from({ length: 11 }, () => new Uint8Array(32)));
    const e = parseSl2(file)[3];
    file[e.offset + 40] ^= 1;
    expect(parseSl2(file)[3].checksumOk).toBe(false);
  });

  it('refuses files that are not saves', () => {
    expect(() => parseSl2(text('PNG not a save file at all, but long enough to have a header....'))).toThrow(/BND4/);
  });
});

const data: ReportData = { classes, weapons, graphs: lookupTables.calcCorrectGraph, ringIds: new Set(ringInfo.flatMap((r) => r.versions.map((v) => v.id))) };
const writeData = { ...data, equip: buildEquipData(ringInfo, armor, ammo) };
const writeStats = (file: Uint8Array, slot: number, stats: SaveCharacter['stats']) => writeCharacter(file, slot, stats, [], writeData);

describe('weapon ids', () => {
  it('splits base, infusion and level', () => {
    expect(readWeapon(2240005, weapons)?.slot).toEqual({ weaponId: 2240000, infusion: 'Normal', level: 5 });
    expect(readWeapon(2010000 + 1000 + 10, weapons)?.slot).toEqual({ weaponId: 2010000, infusion: 'Dark', level: 10 });
    expect(readWeapon(2010000 + 11, weapons)?.valid).toBe(false);
    expect(readWeapon(21200000, weapons)).toBeNull();
  });
});

const knight: SaveCharacter = {
  slot: 0, name: 'Test', classIndex: 0, level: 9, ngCycle: 0, steamId: 1n,
  // Fresh Knight with the Life Ring (+7% max HP), as stored in the owner's first save.
  hp: { current: 485, max: 485, base: 454 }, fp: { current: 93, max: 93, base: 93 }, stamina: { current: 95, max: 95, base: 95 },
  stats: { vig: 12, att: 10, end: 11, vit: 15, str: 13, dex: 12, int: 9, fth: 9, lck: 7 },
  right: [2010000, 110000, 110000], left: [EMPTY, 110000, 110000], armor: [EMPTY, EMPTY, EMPTY, EMPTY], rings: [20000, EMPTY, EMPTY, EMPTY], handles: [], inventory: [],
};
const system: SaveSystem = { steamId: 1n, summaries: [{ name: 'Test', level: 9 }] };
const failed = (c: SaveCharacter, s = system) => checkCharacter(c, s, true, data).filter((x) => x.ok === false).map((x) => x.label);

describe('consistency checks', () => {
  it('a fresh Knight passes everything', () => expect(failed(knight)).toEqual([]));
  it('catches a level that does not match the stats', () =>
    expect(failed({ ...knight, stats: { ...knight.stats, lck: 8 } })).toEqual(['Level matches the stats']));
  it('catches a stat below the class start', () =>
    expect(failed({ ...knight, level: 8, stats: { ...knight.stats, str: 12 } }, { ...system, summaries: [{ name: 'Test', level: 8 }] })).toEqual(['Stats between the class start and 99']));
  it('catches another Steam ID and a stale load screen', () =>
    expect(failed({ ...knight, steamId: 2n }, { steamId: 1n, summaries: [{ name: 'Test', level: 10 }] })).toEqual(['Steam ID matches the save file', 'Load screen shows the same name and level']));
  it('planner link: an unknown class byte falls back to a class that fits the stats', () => {
    const deprived = { ...knight, classIndex: 99, stats: { vig: 10, att: 10, end: 10, vit: 10, str: 10, dex: 10, int: 10, fth: 10, lck: 10 } };
    expect(characterBuild(deprived, { ...data, armorIds: new Set() }).className).toBe('Deprived');
  });
  it('catches HP left over from other stats (the first in-game test file)', () =>
    expect(failed({ ...knight, level: 10, stats: { ...knight.stats, vig: 13 } }, { ...system, summaries: [{ name: 'Test', level: 10 }] })).toEqual(['HP and FP match the stats']));
  it('catches an upgrade level the weapon cannot have', () =>
    expect(failed({ ...knight, right: [2010011, 110000, 110000] })).toEqual(['Weapon infusions and upgrade levels exist']));
});

// The owner's save of 2026-12-03 17:40, pinned for the tests (do not overwrite; DS30000.sl2 next to it is
// used for experiments). Kept outside the repo (CLAUDE.md: no game files in the repo). Skipped where missing (CI).
const SAVE = `${homedir()}/ds3-saves/test-fixture.sl2`;

describe.skipIf(!existsSync(SAVE))('owner save', () => {
  const file = new Uint8Array(readFileSync(SAVE));
  const entries = parseSl2(file);

  it('every entry has a valid checksum and re-encrypts to the identical bytes', async () => {
    expect(entries).toHaveLength(12);
    for (const e of entries) {
      expect(e.checksumOk).toBe(true);
      const again = await encryptEntry(await decryptEntry(file, e), entryIv(file, e));
      expect(hex(again) === hex(file.subarray(e.offset, e.offset + e.size))).toBe(true);
    }
  });

  it('reads the character as shown in game and passes every check', async () => {
    const sys = readSystem(await decryptEntry(file, entries[10]));
    const chars = await Promise.all(entries.slice(0, 10).map(async (e) => readCharacter(await decryptEntry(file, e), e.index)));
    expect(chars.filter(Boolean)).toHaveLength(1);
    const c = chars[0]!;
    // The owner's save copy of 2026-12-03 (second copy, after more play).
    expect(c.level).toBe(87);
    expect(c.stats).toEqual({ vig: 27, att: 10, end: 23, vit: 16, str: 14, dex: 12, int: 32, fth: 32, lck: 10 });
    // Equipped in game by the owner for this check (L1 is the Grass Crest Shield, not in our data).
    const hand = (id: number) => { const r = readWeapon(id, weapons); return r && `${r.weapon.name} +${r.slot.level}`; };
    expect(c.right.map(hand)).toEqual(['Onyx Blade +5', 'Broadsword +0', 'Broken Straight Sword +0']);
    expect(c.left.map(hand)).toEqual([null, 'Long Sword +1', 'Barbed Straight Sword +0']);
    expect(c.rings).toEqual([20660, 20670, 20540, 20010]);
    expect(c.steamId).toBe(sys.steamId);
    expect(checkCharacter(c, sys, true, data).filter((x) => x.ok === false)).toEqual([]);
    const build = characterBuild(c, { ...data, armorIds: new Set(armor.map((a) => a.id)) });
    expect(build.right[0]).toEqual({ weaponId: 2240000, infusion: 'Normal', level: 5 });
    expect(build.armor.every((id) => id != null)).toBe(true);
  });

  it('writeStats changes only the chosen character and its load-screen level', async () => {
    const before = readCharacter(await decryptEntry(file, entries[0]), 0)!;
    const stats = { ...before.stats, vig: before.stats.vig + 1 };
    const out = await writeStats(file, 0, stats);
    const after = parseSl2(out);
    expect(after.every((e) => e.checksumOk)).toBe(true);
    for (const e of after) {
      const same = hex(out.subarray(e.offset, e.offset + e.size)) === hex(file.subarray(e.offset, e.offset + e.size));
      expect([e.index, same]).toEqual([e.index, e.index !== 0 && e.index !== 10]);
    }
    const c = readCharacter(await decryptEntry(out, after[0]), 0)!;
    const sys = readSystem(await decryptEntry(out, after[10]));
    expect(c.stats).toEqual(stats);
    expect(c.level).toBe(before.level + 1);
    expect(sys.summaries[0]).toEqual({ name: before.name, level: before.level + 1 });
    // Vigor 27 → 28: 1000 → 1019 HP, as the HP curve and the wiki table give; no HP ring, so max = base.
    expect(before.hp).toEqual({ current: 1000, max: 1000, base: 1000 });
    expect(c.hp).toEqual({ current: 1019, max: 1019, base: 1019 });
    expect(c.fp).toEqual(before.fp);
    expect({ ...c, stats: before.stats, level: before.level, hp: before.hp }).toEqual(before);
    expect(checkCharacter(c, sys, true, data).filter((x) => x.ok === false)).toEqual([]);
  });

  it('writeStats sets stamina from Endurance (23 → 24: 118 → 120)', async () => {
    const before = readCharacter(await decryptEntry(file, entries[0]), 0)!;
    expect(before.stamina).toEqual({ current: 118, max: 118, base: 118 });
    const out = await writeStats(file, 0, { ...before.stats, end: 24 });
    const c = readCharacter(await decryptEntry(out, parseSl2(out)[0]), 0)!;
    expect(c.stamina).toEqual({ current: 120, max: 120, base: 120 });
    expect(checkCharacter(c, readSystem(await decryptEntry(out, parseSl2(out)[10])), true, data).filter((x) => x.ok === false)).toEqual([]);
  });

  it('writeStats refuses stats below the class start, above 99, and empty slots', async () => {
    const c = readCharacter(await decryptEntry(file, entries[0]), 0)!;
    await expect(writeStats(file, 0, { ...c.stats, vig: 5 })).rejects.toThrow(/vig must be/);
    await expect(writeStats(file, 0, { ...c.stats, str: 100 })).rejects.toThrow(/str must be/);
    await expect(writeStats(file, 0, { ...c.stats, dex: 12.5 })).rejects.toThrow(/dex must be/);
    await expect(writeStats(file, 1, c.stats)).rejects.toThrow(/empty/);
    await expect(writeStats(file, 0, { ...c.stats, end: 47 })).rejects.toThrow(/Endurance 47/);
  });
});

// The equipment test file confirmed in game by the owner (2026-12-04, "test 4", written by a scratch script): SAVE with R1 Anri's
// Straight Sword +5, head Knight Helm, ring 4 Covetous Silver Serpent Ring, L1 Small Leather Shield.
const EQUIP_SAVE = `${homedir()}/ds3-saves/test-equip-fixture.sl2`;

describe.skipIf(!existsSync(SAVE) || !existsSync(EQUIP_SAVE))('equipment writing', () => {
  const file = new Uint8Array(readFileSync(SAVE));
  const confirmed = new Uint8Array(readFileSync(EQUIP_SAVE));
  // Inventory rows in SAVE: Anri's Straight Sword +5 49, Knight Helm 6, Covetous 48, Small Leather Shield 32.
  const test4 = [{ equipSlot: 1, row: 49 }, { equipSlot: 12, row: 6 }, { equipSlot: 20, row: 48 }, { equipSlot: 0, row: 32 }];
  const character = async () => readCharacter(await decryptEntry(file, parseSl2(file)[0]), 0)!;

  it('writes the file confirmed in game, byte for byte', async () => {
    const c = await character();
    const out = await writeCharacter(file, 0, c.stats, test4, writeData);
    const outEntries = parseSl2(out);
    const wanted = parseSl2(confirmed);
    for (let i = 0; i < 12; i++) {
      const got = await decryptEntry(out, outEntries[i]);
      const want = await decryptEntry(confirmed, wanted[i]);
      // One known fix: test 4 stored the L1 shield's load-screen key with 28 id bits (0x81315410); the game
      // keeps 24 bits (0x80315410), as in all 110 equipped slots of five game-written saves.
      if (i === 10) new DataView(want.buffer).setUint32(0x10a2 + 0x152, 0x80315410, true);
      expect([i, hex(got) === hex(want)]).toEqual([i, true]);
    }
    const after = readCharacter(await decryptEntry(out, parseSl2(out)[0]), 0)!;
    expect([after.right[0], after.left[0], after.armor[0], after.rings[3]]).toEqual([2230005, 20010000, 19500000, 20400]);
  });

  it('lists only owned items that fit the slot', async () => {
    const c = await character();
    const eq = writeData.equip;
    const ids = (kind: Parameters<typeof slotOptions>[1]) => slotOptions(c, kind, eq).map((i) => i.id & 0x0fffffff);
    expect(ids('weapon')).toContain(2230005);
    expect(ids('weapon')).toContain(21200000);
    expect(ids('weapon')).not.toContain(110000);
    expect(ids('head')).toContain(19500000);
    expect(ids('head').every((id) => eq.armorParts.get(id) === 'head')).toBe(true);
    expect(ids('ring')).toEqual(expect.arrayContaining([20010, 20400]));
  });

  it('refuses doubles, a second version of a ring, rings that change HP/stats and items that do not fit', async () => {
    const c = await character();
    const eq = writeData.equip;
    const rowOf = (handle: number) => c.inventory.find((i) => i.handle === handle)!.row;
    // R2's sword into R1 as well
    expect(checkEquipment(c, [{ equipSlot: 1, row: rowOf(c.handles[3]) }], eq)).toEqual(['R2: that item is already equipped in another slot.']);
    // Moving it is fine when R2 gets something else
    expect(checkEquipment(c, [{ equipSlot: 1, row: rowOf(c.handles[3]) }, { equipSlot: 3, row: 49 }], eq)).toEqual([]);
    // Life Ring (owned, raises max HP)
    const life = c.inventory.find((i) => (i.id & 0x0fffffff) === 20000)!;
    expect(checkEquipment(c, [{ equipSlot: 20, row: life.row }], eq)[0]).toMatch(/cannot be equipped here yet/);
    // Knight Helm into a hand, an empty row
    expect(checkEquipment(c, [{ equipSlot: 1, row: 6 }], eq)).toEqual(['R1: that item does not fit or is not owned.']);
    expect(checkEquipment(c, [{ equipSlot: 1, row: 1900 }], eq)).toEqual(['R1: that item does not fit or is not owned.']);
    // Same ring twice: Chloranthy (ring 4) into ring 1 too
    expect(checkEquipment(c, [{ equipSlot: 17, row: rowOf(c.handles[20]) }], eq)).toContain('Two versions of the same ring cannot be worn together.');
    await expect(writeCharacter(file, 0, c.stats, [{ equipSlot: 1, row: 6 }], writeData)).rejects.toThrow(/does not fit/);
  });
});

