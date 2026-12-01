import { describe, it, expect } from 'vitest';
import { decodeBuild, defaultBuild, encodeBuild } from './buildCode';
import { classes, ringInfo, weapons } from '../data';
import type { Build } from '../calc/build';

const data = { classes, weapons, rings: ringInfo };
const knight = classes.find((c) => c.name === 'Knight')!;

const sample: Build = {
  ...defaultBuild(knight),
  stats: { vig: 27, att: 10, end: 20, vit: 15, str: 40, dex: 12, int: 9, fth: 9, lck: 7 },
  right: [{ weaponId: 6020000, infusion: 'Heavy', level: 10 }, null, null],
  left: [null, { weaponId: 6020000, infusion: 'Normal', level: 3 }, null],
  rings: [20460, null, null, null],
};

describe('build share code', () => {
  it('round-trips', () => {
    const code = encodeBuild(sample);
    expect(code).toBe('1_Knight_27.10.20.15.40.12.9.9.7_6020000.Heavy.10____6020000.Normal.3__20460___');
    expect(decodeBuild(code, data)).toEqual({ build: sample, invalid: false });
  });

  it('not a build: wrong version or class', () => {
    expect(decodeBuild('2_Knight', data)).toBeNull();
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
    const r = decodeBuild('1_Knight_27.10.20.15.40.12.9.9.7', data)!;
    expect(r.invalid).toBe(true);
    expect(r.build.stats.str).toBe(40);
  });
});
