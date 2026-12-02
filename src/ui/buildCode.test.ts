import { describe, it, expect } from 'vitest';
import { decodeBuild, decodeSlot, defaultBuild, encodeBuild } from './buildCode';
import { classes, ringInfo, weapons, weaponBuffs, otherBuffs } from '../data';
import type { Build } from '../calc/build';

const spellIds = new Set([...weaponBuffs.filter((b) => b.kind !== 'consumable'), ...otherBuffs.filter((b) => b.kind !== 'item' && b.kind !== 'weapon art')].map((b) => b.spEffectId));
const itemIds = new Set([...weaponBuffs.filter((b) => b.kind === 'consumable'), ...otherBuffs.filter((b) => b.kind === 'item')].map((b) => b.spEffectId));
const data = { classes, weapons, rings: ringInfo, spellIds, itemIds };
const spellId = [...spellIds][0];
const itemId = [...itemIds][0];
const knight = classes.find((c) => c.name === 'Knight')!;

const sample: Build = {
  ...defaultBuild(knight),
  stats: { vig: 27, att: 10, end: 20, vit: 15, str: 40, dex: 12, int: 9, fth: 9, lck: 7 },
  right: [{ weaponId: 6020000, infusion: 'Heavy', level: 10 }, null, null],
  left: [null, { weaponId: 6020000, infusion: 'Normal', level: 3 }, null],
  rings: [20460, null, null, null],
  gender: 'female',
  hollowing: 15,
  twoHanded: true,
  spells: [spellId],
  items: [itemId, 2110],
};

const V1 = '1_Knight_27.10.20.15.40.12.9.9.7_6020000.Heavy.10____6020000.Normal.3__20460___';

describe('build share code', () => {
  it('round-trips', () => {
    const code = encodeBuild(sample);
    expect(code).toBe(`2_Knight_27.10.20.15.40.12.9.9.7_6020000.Heavy.10____6020000.Normal.3__20460____f_15_1_${spellId}_${itemId}.2110`);
    expect(decodeBuild(code, data)).toEqual({ build: sample, invalid: false });
  });

  it('version 1 links still open, new fields at their defaults', () => {
    const fresh = defaultBuild(knight);
    expect(decodeBuild(V1, data)).toEqual({
      build: { ...sample, gender: fresh.gender, hollowing: fresh.hollowing, twoHanded: fresh.twoHanded, spells: [], items: [] },
      invalid: false,
    });
  });

  it('drops unknown spells and items, and spells past the cap', () => {
    const r = decodeBuild(encodeBuild({ ...sample, spells: [spellId, 1], items: Array(11).fill(itemId) }), data)!;
    expect(r.invalid).toBe(true);
    expect(r.build.spells).toEqual([spellId]);
    expect(r.build.items).toHaveLength(10);
  });

  it('not a build: wrong version or class', () => {
    expect(decodeBuild('3_Knight', data)).toBeNull();
    expect(decodeBuild('1_Nobody', data)).toBeNull();
    expect(decodeBuild('%E0%A4%A', data)).toBeNull();
  });

  it('resets invalid parts and flags them', () => {
    const code = encodeBuild(sample)
      .replace('27.10', '5.10') // below Knight's 12 Vigor
      .replace('Heavy.10', 'Heavy.11') // above max upgrade
      .replace('20460', '99999'); // no such ring
    const r = decodeBuild(code, data)!;
    expect(r.invalid).toBe(true);
    expect(r.build.stats.vig).toBe(12);
    expect(r.build.right[0]).toBeNull();
    expect(r.build.left[1]).toEqual(sample.left[1]);
    expect(r.build.rings[0]).toBeNull();
  });

  it('cut-off link keeps what is there', () => {
    const r = decodeBuild('2_Knight_27.10.20.15.40.12.9.9.7', data)!;
    expect(r.invalid).toBe(true);
    expect(r.build.stats.str).toBe(40);
  });
});

describe('decodeSlot', () => {
  it('reads a valid slot and rejects bad parts', () => {
    expect(decodeSlot('6020000.Heavy.10', weapons)).toEqual({ weaponId: 6020000, infusion: 'Heavy', level: 10 });
    expect(decodeSlot('6020000.Heavy.11', weapons)).toBeNull();
    expect(decodeSlot('6020000.Nope.1', weapons)).toBeNull();
    expect(decodeSlot('1.Heavy.1', weapons)).toBeNull();
  });
});
