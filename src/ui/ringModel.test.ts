import { describe, it, expect } from 'vitest';
import { RING_CATEGORIES, filterRings, nextRingSort, ringEffectShort, ringExamples, ringRows, sortRings } from './ringModel';
import { ringInfo, ringNotes } from '../data';

const rows = ringRows(ringInfo, ringNotes);
const all = { categories: RING_CATEGORIES, ngPlus: false, search: '' };
const ring = (name: string) => ringInfo.find((r) => r.name === name)!;

describe('ringRows', () => {
  it('one row per version; every ring has notes and a location per version', () => {
    expect(rows).toHaveLength(ringInfo.reduce((n, r) => n + r.versions.length, 0));
    for (const r of ringInfo) expect(ringNotes[r.slug]?.locations).toHaveLength(r.versions.length);
  });
  it('NG+ versions point to the base ring page', () => {
    const plus3 = rows.find((r) => r.name === 'Life Ring+3')!;
    expect(plus3.slug).toBe('life-ring');
    expect(plus3.effect).toBe('+10% max HP');
  });
  it('every short effect fits the table', () => {
    for (const r of rows) expect(r.effect.length).toBeLessThanOrEqual(24);
  });
  it('rings without numbers in the data use the wiki value per version', () => {
    expect(rows.find((r) => r.name === 'Bloodbite Ring')!.effect).toBe('+90 bleed resist');
    expect(rows.find((r) => r.name === 'Bloodbite Ring+1')!.effect).toBe('+140 bleed resist');
  });
});

describe('filterRings / sortRings', () => {
  it('NG+ versions are hidden unless toggled on', () => {
    expect(filterRings(rows, all).every((r) => r.level === 0)).toBe(true);
    expect(filterRings(rows, { ...all, ngPlus: true })).toHaveLength(rows.length);
  });
  it('category and search', () => {
    expect(filterRings(rows, { ...all, categories: ['Resistance'] }).map((r) => r.name)).toEqual(
      expect.arrayContaining(['Bloodbite Ring', 'Poisonbite Ring', 'Cursebite Ring', 'Fleshbite Ring', 'Chillbite Ring']),
    );
    expect(filterRings(rows, { ...all, search: 'clutch fire' }).map((r) => r.name)).toEqual(['Fire Clutch Ring']);
  });
  it('weight low first; same column flips', () => {
    expect(sortRings(filterRings(rows, all), nextRingSort(null, 'weight'))[0].name).toBe('Life Ring');
    expect(nextRingSort({ key: 'weight', dir: 'asc' }, 'weight').dir).toBe('desc');
  });
});

describe('ring texts and examples', () => {
  it('no multiplayer note when it equals the normal value (Red Tearstone 1.2 / 1.2)', async () => {
    const { ringEffectDetail } = await import('./ringModel');
    expect(ringEffectDetail(ring('Red Tearstone Ring').versions[0].effects[0])).not.toContain('PvP');
    expect(ringEffectDetail(ring('Magic Clutch Ring').versions[0].effects[0])).toContain('In PvP: magic ×1.08');
  });
  it('short texts', () => {
    expect(ringEffectShort(ring('Havel\'s Ring').versions[0].effects[0])).toBe('+15% equip load');
    expect(ringEffectShort(ring('Knight\'s Ring').versions[0].effects[0])).toBe('+5 Strength');
    expect(ringEffectShort(ring('Dusk Crown Ring').versions[0].effects[1])).toBe('−25% spell FP');
  });
  it('Dragonscale Ring: −30% on backstabs only', async () => {
    const { ringEffectDetail } = await import('./ringModel');
    const e = ring('Dragonscale Ring').versions[0].effects;
    expect(e).toEqual([{ kind: 'backstabTaken', rate: 0.7 }]);
    expect(ringEffectShort(e[0])).toBe('−30% on backstabs');
    expect(ringEffectDetail(e[0])).toBe("Backstab damage you take ×0.7 (−30%). Other hits aren't affected.");
  });
  it('one example row per NG+ version', () => {
    const [hits] = ringExamples(ring('Life Ring'));
    expect(hits.rows.map((r) => r.label)).toEqual(['Base: Max HP', '+1: Max HP', '+2: Max HP', '+3: Max HP']);
    expect(hits.rows[3].values[9]).toBe('1100');
  });
  it('stat rings on a 10..99 stat axis, capped at 99', () => {
    const [stats] = ringExamples(ring('Knight\'s Ring'));
    expect(stats.rows[0].values).toEqual(['15', '25', '35', '45', '55', '65', '75', '85', '95', '99']);
  });
});

describe('site text names no sources', () => {
  const SOURCE = /wiki|game data|the data|unverified|not readable/i;
  it('ring notes, wiki effects and effect texts', async () => {
    const { ringEffectDetail } = await import('./ringModel');
    for (const [slug, n] of Object.entries(ringNotes)) {
      if (slug === '_source') continue;
      for (const t of [n.summary, n.details ?? '', ...n.locations, ...(n.wikiEffects ?? [])]) expect(t).not.toMatch(SOURCE);
    }
    for (const r of ringInfo) for (const v of r.versions) for (const e of v.effects) expect(ringEffectDetail(e)).not.toMatch(SOURCE);
  });
});
