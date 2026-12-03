import { describe, it, expect } from 'vitest';
import { applyEquip, decodeBuild, decodeSlot, defaultBuild, encodeBuild, equipCode } from './buildCode';
import { classStats } from '../calc/build';
import { ammo, armor, classes, covenants, ringInfo, weapons } from '../data';
import type { Build } from '../calc/build';
import { LINK_DATA } from './planLists';

const data = { classes, weapons, rings: ringInfo, ...LINK_DATA };
const id = (name: string) => [...armor, ...ammo, ...covenants].find((x) => x.name === name)!.id;
// Before version 4, spells and items were stored as buff SpEffect ids.
const [[oldSpell, spellId]] = [...LINK_DATA.legacySpells];
const [[oldItem, itemId], [oldItem2, itemId2]] = [...LINK_DATA.legacyItems];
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
  items: [itemId, itemId2],
  armor: [null, id('Drang Armor'), null, id('Herald Trousers')],
  ammo: [id('Fire Arrow'), null, id('Heavy Bolt'), null],
  covenant: id('Way of Blue'),
};
const V2 = `2_Knight_27.10.20.15.40.12.9.9.7_6020000.Heavy.10____6020000.Normal.3__20460____f_15_1_${oldSpell}_${oldItem}.${oldItem2}`;
const EQUIP = `__${id('Drang Armor')}__${id('Herald Trousers')}_${id('Fire Arrow')}__${id('Heavy Bolt')}__${id('Way of Blue')}`;

const V1 = '1_Knight_27.10.20.15.40.12.9.9.7_6020000.Heavy.10____6020000.Normal.3__20460___';

describe('build share code', () => {
  it('round-trips', () => {
    const code = encodeBuild(sample);
    expect(code).toBe(`4_Knight_27.10.20.15.40.12.9.9.7_6020000.Heavy.10____6020000.Normal.3__20460____f_15_1_${spellId}_${itemId}.${itemId2}${EQUIP}`);
    expect(decodeBuild(code, data)).toEqual({ build: sample, invalid: false });
  });

  it('version 1 links still open, new fields at their defaults', () => {
    const fresh = defaultBuild(knight);
    expect(decodeBuild(V1, data)).toEqual({
      build: { ...sample, gender: fresh.gender, hollowing: fresh.hollowing, twoHanded: fresh.twoHanded, spells: [], items: [], armor: fresh.armor, ammo: fresh.ammo, covenant: null },
      invalid: false,
    });
  });

  it('version 3 links still open; their buff SpEffect ids become item ids', () => {
    expect(decodeBuild(`3${V2.slice(1)}${EQUIP}`, data)).toEqual({ build: sample, invalid: false });
  });

  it('version 2 links still open, armor, ammo and covenant empty', () => {
    const fresh = defaultBuild(knight);
    expect(decodeBuild(V2, data)).toEqual({ build: { ...sample, armor: fresh.armor, ammo: fresh.ammo, covenant: null }, invalid: false });
  });

  it('rejects armor in the wrong slot and bolts in arrow slots', () => {
    const r = decodeBuild(encodeBuild({ ...sample, armor: [id('Drang Armor'), null, null, null], ammo: [id('Heavy Bolt'), null, null, null] }), data)!;
    expect(r.invalid).toBe(true);
    expect(r.build.armor[0]).toBeNull();
    expect(r.build.ammo[0]).toBeNull();
  });

  it('drops unknown spells and items, and spells past the cap', () => {
    const r = decodeBuild(encodeBuild({ ...sample, spells: [spellId, 1], items: Array(11).fill(itemId) }), data)!;
    expect(r.invalid).toBe(true);
    expect(r.build.spells).toEqual([spellId]);
    expect(r.build.items).toHaveLength(10);
  });

  it('not a build: wrong version or class', () => {
    expect(decodeBuild('9_Knight', data)).toBeNull();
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

describe('equip link', () => {
  const build = { ...defaultBuild(knight), stats: { ...classStats(knight), vig: 30, end: 25 }, rings: [20460, null, null, null] };
  const slot = { weaponId: 6020000, infusion: 'Heavy', level: 10 };
  const deprived = classes.find((c) => c.name === 'Deprived')!;

  it('weapon only: R1, the rest kept', () => {
    expect(applyEquip(build, '6020000.Heavy.10', data)).toEqual({ ...build, right: [slot, null, null] });
  });

  it('with class and stats: replaces the five damage stats, keeps Vigor, Attunement, Endurance, Vitality (at least the class start)', () => {
    const code = equipCode(slot, 'Deprived', { str: 40, dex: 20, int: 10, fth: 10, lck: 10 }, true);
    const out = applyEquip(build, code, data)!;
    const base = classStats(deprived);
    expect(out.className).toBe('Deprived');
    expect(out.twoHanded).toBe(true);
    expect(out.right[0]).toEqual(slot);
    expect(out.rings).toEqual(build.rings);
    expect(out.stats).toEqual({ vig: 30, att: Math.max(base.att, 10), end: 25, vit: Math.max(base.vit, build.stats.vit), str: 40, dex: 20, int: 10, fth: 10, lck: 10 });
  });

  it('broken links: null', () => {
    expect(applyEquip(build, '1.Heavy.10', data)).toBeNull();
    expect(applyEquip(build, '6020000.Heavy.10_Nobody_40.20.10.10.10_0', data)).toBeNull();
    expect(applyEquip(build, '6020000.Heavy.10_Knight_1.20.10.10.10_0', data)).toBeNull(); // below class start
    expect(applyEquip(build, '6020000.Heavy.10_Knight_40.20_0', data)).toBeNull();
    expect(applyEquip(build, '%E0', data)).toBeNull();
  });
});
