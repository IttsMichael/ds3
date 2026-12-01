import type { BuffEffect, ElementRates, OtherBuff, WeaponBuff } from '../calc/types';
import { buffEffect, buffScaling } from './labels';

/** Filter values as the list shows them. */
export const BUFF_CATEGORIES = ['Weapon', 'Damage', 'Defense', 'Regen', 'Utility'];
export const BUFF_TYPES = ['Item', 'Sorcery', 'Pyromancy', 'Miracle', 'Weapon art'];
export const BUFF_SCALES = ['INT', 'FTH', 'INT × FTH', '–'];

const TYPE_LABELS: Record<string, string> = { consumable: 'Item', item: 'Item', sorcery: 'Sorcery', pyromancy: 'Pyromancy', miracle: 'Miracle', 'weapon art': 'Weapon art' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** One row of the Buffs list: weapon buffs and other buffs in one shape. */
export interface BuffRow {
  slug: string;
  name: string;
  type: string;
  category: string;
  effect: string;
  /** Sort value of the effect; null sorts last. */
  effectValue: number | null;
  scales: string;
  /** Seconds; -1 until cancelled, 0 until triggered. */
  duration: number;
  int: number | null;
  fth: number | null;
  fp: number | null;
  slots: number | null;
  weapon?: WeaponBuff;
  other?: OtherBuff;
}

const spellReq = (kind: string, r: { int: number; fth: number }, s: 'int' | 'fth') => (['sorcery', 'miracle', 'pyromancy'].includes(kind) ? r[s] : null);

export function weaponBuffRow(b: WeaponBuff): BuffRow {
  return {
    slug: b.slug, name: b.name, type: TYPE_LABELS[b.kind], category: 'Weapon', effect: buffEffect(b),
    effectValue: b.element ? b.base : b.status ? b.status.buildup : b.physRate !== 1 ? (b.physRate - 1) * 100 : null,
    scales: buffScaling(b), duration: b.duration, int: spellReq(b.kind, b.requirements, 'int'), fth: spellReq(b.kind, b.requirements, 'fth'),
    fp: b.fpCost, slots: b.slots, weapon: b,
  };
}

/** "all ×1.2"; "magic ×0.3, others ×0.7" when most elements share a value other than 1; else only the changed ones. */
export function ratesText(rates: ElementRates): string {
  const values = Object.values(rates);
  if (values.every((v) => v === values[0])) return `all ×${values[0]}`;
  const common = values.find((v) => values.filter((x) => x === v).length >= 3);
  const base = common ?? 1;
  const listed = Object.entries(rates).filter(([, v]) => v !== base).map(([e, v]) => `${e} ×${v}`).join(', ');
  return base === 1 ? listed : `${listed}, others ×${base}`;
}

/** Short text for one effect, for lists. */
export function effectText(e: BuffEffect): string {
  switch (e.kind) {
    case 'damageDealt': return `Damage dealt ${ratesText(e.rates)}`;
    case 'attackRate': return `Attack ${ratesText(e.rates)}`;
    case 'flatAttack': return `+${e.value} ${e.element}`;
    case 'damageTaken': return `Damage taken ${ratesText(e.rates)}`;
    case 'guardTaken': return `Blocked damage ${ratesText(e.rates)}`;
    case 'guardStability': return `Shield stability ×${e.rate}`;
    case 'hpRegen': return `${e.amount} HP every ${e.interval} s`;
    case 'hpDrain': return `−${e.percent}% max HP every ${e.interval} s`;
    case 'staminaRegen': return `+${e.value} stamina/s`;
    case 'itemDiscovery': return `+${e.value} Item Discovery`;
    case 'sight': return `Hidden from sight (${e.value})`;
    case 'silent': return 'Silent footsteps';
  }
}

/** Size of the main effect, for sorting: % change or flat amount. */
function effectSize(e: BuffEffect | undefined): number | null {
  if (!e) return null;
  const pct = (r: ElementRates) => Math.max(...Object.values(r).map((v) => Math.abs(v - 1))) * 100;
  switch (e.kind) {
    case 'damageDealt': case 'attackRate': case 'damageTaken': case 'guardTaken': return pct(e.rates);
    case 'flatAttack': case 'staminaRegen': case 'itemDiscovery': case 'sight': return e.value;
    case 'guardStability': return (e.rate - 1) * 100;
    case 'hpRegen': return e.amount / e.interval;
    case 'hpDrain': return e.percent / e.interval;
    case 'silent': return null;
  }
}

export function otherBuffRow(b: OtherBuff): BuffRow {
  return {
    slug: b.slug, name: b.name, type: TYPE_LABELS[b.kind], category: cap(b.category),
    effect: b.effects.length ? effectText(b.effects[0]) : 'See description', effectValue: effectSize(b.effects[0]),
    scales: '–', duration: b.duration, int: spellReq(b.kind, b.requirements, 'int'), fth: spellReq(b.kind, b.requirements, 'fth'),
    fp: b.fpCost, slots: b.slots, other: b,
  };
}

export type BuffSortKey = 'name' | 'category' | 'type' | 'effect' | 'scales' | 'duration' | 'int' | 'fth' | 'fp' | 'slots';
export interface BuffSort {
  key: BuffSortKey;
  dir: 'asc' | 'desc';
}

export interface BuffFilters {
  categories: string[];
  types: string[];
  scales: string[];
  search: string;
}

/** Search words must all appear in the name; category, type and scaling must be ticked. */
export function filterBuffs(rows: BuffRow[], f: BuffFilters): BuffRow[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => f.categories.includes(r.category) && f.types.includes(r.type) && f.scales.includes(r.scales) && words.every((w) => r.name.toLowerCase().includes(w)));
}

function value(r: BuffRow, key: BuffSortKey): number | string | null {
  switch (key) {
    case 'name': return r.name;
    case 'category': return BUFF_CATEGORIES.indexOf(r.category);
    case 'type': return BUFF_TYPES.indexOf(r.type);
    case 'effect': return r.effectValue;
    case 'scales': return BUFF_SCALES.indexOf(r.scales);
    // until cancelled sorts as longest, until triggered as shortest
    case 'duration': return r.duration === -1 ? Infinity : r.duration;
    case 'int': return r.int;
    case 'fth': return r.fth;
    case 'fp': return r.fp;
    case 'slots': return r.slots;
  }
}

/** Stable sort; data order without a sort. null (no value) always goes last. */
export function sortBuffs(rows: BuffRow[], sort: BuffSort | null): BuffRow[] {
  if (!sort) return rows;
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = value(a, sort.key), y = value(b, sort.key);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}

/** First click: names, groups and costs low first, effect and duration high first; same column flips. */
export function nextBuffSort(current: BuffSort | null, key: BuffSortKey): BuffSort {
  if (current?.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'effect' || key === 'duration' ? 'desc' : 'asc' };
}

/** Same 10 values on every example table. */
export const EXAMPLE_HITS = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];

/** 10 points in time over the buff: 10..100 s if it lasts until cancelled, 1..10 s for a short pulse (Warmth's aura). */
export function exampleTimes(duration: number): number[] {
  const d = duration >= 5 ? duration : duration === -1 ? 100 : 10;
  return Array.from({ length: 10 }, (_, i) => Math.round((d * (i + 1)) / 10 * 10) / 10);
}

export interface ExampleTable {
  /** Corner header, e.g. "Hit" or "Seconds". */
  axis: string;
  columns: number[];
  rows: { label: string; values: string[] }[];
}

/** Rows to show for per-element rates, grouped like ratesText. */
const distinct = (rates: ElementRates): [string, number][] => {
  const values = Object.values(rates);
  if (values.every((v) => v === values[0])) return [['all', values[0]]];
  const base = values.find((v) => values.filter((x) => x === v).length >= 3) ?? 1;
  const listed = Object.entries(rates).filter(([, v]) => v !== base);
  return base === 1 ? listed : [...listed, ['others', base]];
};

/** Example tables: hit-sized effects at 100..1000, over-time effects at 10 points of the duration. */
export function effectExamples(b: OtherBuff): ExampleTable[] {
  const hits: ExampleTable['rows'] = [];
  const time: ExampleTable['rows'] = [];
  const times = exampleTimes(b.duration);
  const scale = (label: string, rate: number) => hits.push({ label, values: EXAMPLE_HITS.map((x) => String(Math.floor(x * rate + 1e-6))) });
  for (const e of b.effects) {
    switch (e.kind) {
      case 'damageDealt': for (const [el, r] of distinct(e.rates)) scale(`Damage dealt (${el})`, r); break;
      case 'attackRate': for (const [el, r] of distinct(e.rates)) scale(`AR (${el})`, r); break;
      case 'flatAttack': hits.push({ label: `AR + ${e.element}`, values: EXAMPLE_HITS.map((x) => String(x + e.value)) }); break;
      case 'damageTaken': for (const [el, r] of distinct(e.rates)) scale(`Damage taken (${el})`, r); break;
      case 'guardTaken': for (const [el, r] of distinct(e.rates)) scale(`Through block (${el})`, r); break;
      case 'itemDiscovery': hits.push({ label: 'Item Discovery', values: EXAMPLE_HITS.map((x) => String(x + e.value)) }); break;
      case 'hpRegen': time.push({ label: 'HP healed', values: times.map((t) => String(Math.floor(t / e.interval + 1e-6) * e.amount)) }); break;
      case 'hpDrain': time.push({ label: '% max HP lost', values: times.map((t) => String(Math.round(Math.floor(t / e.interval + 1e-6) * e.percent * 10) / 10)) }); break;
      case 'staminaRegen': time.push({ label: 'Extra stamina', values: times.map((t) => String(Math.round(t * e.value))) }); break;
    }
  }
  const out: ExampleTable[] = [];
  if (hits.length) out.push({ axis: 'Value without buff', columns: EXAMPLE_HITS, rows: hits });
  if (time.length) out.push({ axis: 'Seconds', columns: times, rows: time });
  return out;
}
