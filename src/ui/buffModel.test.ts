import { describe, it, expect } from 'vitest';
import { BUFF_CATEGORIES, BUFF_SCALES, BUFF_TYPES, effectDetail, effectExamples, effectShort, isSimplified, exampleTimes, filterBuffs, nextBuffSort, otherBuffRow, ratesText, sortBuffs, weaponBuffRow } from './buffModel';
import { buffNotes, otherBuffs, weaponBuffs } from '../data';

const rows = [...weaponBuffs.map(weaponBuffRow), ...otherBuffs.map((b) => otherBuffRow(b))];
const all = { categories: BUFF_CATEGORIES, types: BUFF_TYPES, scales: BUFF_SCALES, search: '' };
const names = (bs: { name: string }[]) => bs.map((b) => b.name);
const other = (name: string) => otherBuffs.find((b) => b.name === name)!;

describe('filterBuffs', () => {
  it('everything ticked shows every buff', () => {
    expect(filterBuffs(rows, all)).toHaveLength(rows.length);
  });
  it('by type, scaling, category and search words', () => {
    expect(names(filterBuffs(rows, { ...all, scales: ['FTH'] }))).toEqual(['Lightning Blade', 'Darkmoon Blade', 'Dark Blade']);
    expect(names(filterBuffs(rows, { ...all, search: 'pine gold' }))).toEqual(['Gold Pine Resin', 'Gold Pine Bundle']);
    expect(filterBuffs(rows, { ...all, categories: ['Regen'] }).every((r) => r.category === 'Regen')).toBe(true);
    expect(names(filterBuffs(rows, { ...all, categories: ['Damage'], types: ['Pyromancy'] }))).toEqual(['Power Within', 'Carthus Beacon']);
  });
});

describe('sortBuffs', () => {
  it('weapon buffs: effect high first, Elfriede\'s Blackflame (+145) leads', () => {
    const weapon = filterBuffs(rows, { ...all, categories: ['Weapon'] });
    expect(sortBuffs(weapon, nextBuffSort(null, 'effect'))[0].name).toBe("Elfriede's Blackflame");
  });
  it('FP: buffs without FP always last, either direction', () => {
    for (const dir of ['asc', 'desc'] as const) {
      const sorted = sortBuffs(rows, { key: 'fp', dir });
      expect(sorted[sorted.length - 1].fp).toBeNull();
      expect(sorted[0].fp).not.toBeNull();
    }
  });
  it('same column flips direction', () => {
    expect(nextBuffSort({ key: 'name', dir: 'asc' }, 'name').dir).toBe('desc');
  });
});

describe('effect labels and examples', () => {
  it('ratesText: one value for all elements, else only the changed ones', () => {
    expect(ratesText({ physical: 1.2, magic: 1.2, fire: 1.2, lightning: 1.2, dark: 1.2 })).toBe('all ×1.2');
    expect(ratesText({ physical: 0.6, magic: 1, fire: 1, lightning: 1.6, dark: 1 })).toBe('physical ×0.6, lightning ×1.6');
    expect(ratesText({ physical: 0.7, magic: 0.3, fire: 0.7, lightning: 0.7, dark: 0.7 })).toBe('magic ×0.3, others ×0.7');
  });
  it('10 time points over the duration; until cancelled uses 10..100 s', () => {
    expect(exampleTimes(60)).toEqual([6, 12, 18, 24, 30, 36, 42, 48, 54, 60]);
    expect(exampleTimes(-1)).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(exampleTimes(0.9)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
  it('Power Within: damage ×1.2 per hit, 1% HP drain and 30 stamina per second', () => {
    const [hits, time] = effectExamples(other('Power Within'));
    expect(hits.rows[0]).toEqual({ label: 'Damage dealt (all)', values: ['120', '240', '360', '480', '600', '720', '840', '960', '1080', '1200'] });
    expect(time.columns).toEqual([3, 6, 9, 12, 15, 18, 21, 24, 27, 30]);
    expect(time.rows.find((r) => r.label === '% max HP lost')!.values[9]).toBe('30');
    expect(time.rows.find((r) => r.label === 'Extra stamina')!.values[0]).toBe('90');
  });
  it('Replenishment heals 5 HP per second: 300 over 60 s', () => {
    const [time] = effectExamples(other('Replenishment'));
    expect(time.rows[0].values[9]).toBe('300');
  });
  it('Iron Flesh: physical and lightning taken listed separately', () => {
    const [hits] = effectExamples(other('Iron Flesh'));
    expect(hits.rows.map((r) => r.label)).toEqual(['Damage taken (physical)', 'Damage taken (lightning)']);
    expect(hits.rows[1].values[0]).toBe('160');
  });
  it('utility buffs without numbers have no example table', () => {
    expect(effectExamples(other('Rapport'))).toEqual([]);
  });
});

describe('short and detailed effect texts', () => {
  const first = (name: string) => other(name).effects[0];
  it('short: one number that fits the table', () => {
    expect(effectShort(first('Power Within'))).toBe('+20% damage');
    expect(effectShort(first('Iron Flesh'))).toBe('−40% physical taken');
    expect(effectShort(first('Magic Shield'))).toBe('Block 70% magic');
    expect(effectShort(first('Great Magic Shield'))).toBe('Block 100%');
    expect(effectShort(first('Warcry'))).toBe('+7.5% physical AR');
    expect(effectShort(first('Replenishment'))).toBe('5 HP/s');
    for (const b of otherBuffs) for (const e of b.effects) expect(effectShort(e).length).toBeLessThanOrEqual(24);
  });
  it('detail: full rates and totals over the duration', () => {
    expect(effectDetail(first('Iron Flesh'), 17)).toBe('Damage you take: physical ×0.6, lightning ×1.6 (below 1 means less damage, above 1 more).');
    expect(effectDetail(first('Replenishment'), 60)).toBe('Heals 5 HP every 1 s (300 HP over 60 s).');
    expect(effectDetail(first('Sacred Oath'), 60)).toContain('In PvP: all ×1.05');
  });
});

describe('isSimplified', () => {
  it('flags rows whose one-line effect leaves something out', () => {
    expect(isSimplified(other("Elfriede's Blackflame"))).toBe(false); // +145 fire says it all
    expect(isSimplified(other('Green Blossom'))).toBe(false);
    expect(isSimplified(other('Warcry'))).toBe(false); // +7.5% physical AR, nothing else
    expect(isSimplified(other('Flash Sweat'))).toBe(false);
    expect(isSimplified(other('Power Within'))).toBe(true); // three effects
    expect(isSimplified(other('Iron Flesh'))).toBe(true); // lightning taken hidden
    expect(isSimplified(other('Blue Bug Pellet'))).toBe(true); // multiplayer 0.9 differs from 0.85
    expect(isSimplified(other('Magic Barrier'))).toBe(false); // multiplayer is the same 0.65
    expect(isSimplified(other('Rapport'))).toBe(true); // no numbers, description only
  });
});

describe('site text names no sources', () => {
  it('buff notes and effect texts', () => {
    const SOURCE = /wiki|game data|the data|unverified|not readable/i;
    for (const [id, n] of Object.entries(buffNotes)) {
      if (id === '_source') continue;
      for (const t of [n.summary, n.details ?? '', n.location, n.effect ?? '']) expect(t).not.toMatch(SOURCE);
    }
    for (const b of otherBuffs) for (const e of b.effects) expect(effectDetail(e, b.duration)).not.toMatch(SOURCE);
  });
});
