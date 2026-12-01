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

const pct = (rate: number) => Math.round((rate - 1) * 1000) / 10;
const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

/** The element with the biggest gain (lowest rate for damage taken), and its rate. */
function biggest(rates: ElementRates, lowest = false): [string, number] {
  const values = Object.values(rates);
  if (values.every((v) => v === values[0])) return ['all', values[0]];
  return Object.entries(rates).reduce((a, b) => ((lowest ? b[1] < a[1] : b[1] > a[1]) ? b : a));
}

/** Short text for the list table: one number, e.g. "+20% damage", "−40% physical taken". */
export function effectShort(e: BuffEffect): string {
  switch (e.kind) {
    case 'damageDealt': { const [el, r] = biggest(e.rates); return `${signed(pct(r))}% ${el === 'all' ? '' : el + ' '}damage`; }
    case 'attackRate': { const [el, r] = biggest(e.rates); return `${signed(pct(r))}% ${el === 'all' ? '' : el + ' '}AR`; }
    case 'flatAttack': return `+${e.value} ${e.element}`;
    case 'damageTaken': { const [el, r] = biggest(e.rates, true); return `${signed(pct(r))}% ${el === 'all' ? '' : el + ' '}taken`; }
    case 'guardTaken': { const [el, r] = biggest(e.rates, true); return `Block ${Math.round((1 - r) * 100)}%${el === 'all' ? '' : ' ' + el}`; }
    case 'guardStability': return `${signed(pct(e.rate))}% stability`;
    case 'hpRegen': return e.interval === 1 ? `${e.amount} HP/s` : `${e.amount} HP pulses`;
    case 'hpDrain': return `−${e.percent}% HP/s`;
    case 'staminaRegen': return `+${e.value} stamina/s`;
    case 'itemDiscovery': return `+${e.value} discovery`;
    case 'sight': return e.value >= 100 ? 'Disguise' : 'Near invisible';
    case 'silent': return 'Silent steps';
  }
}

/** Whether the list's one-line effect leaves something out (then the list links to the full effects). */
export function isSimplified(b: OtherBuff): boolean {
  return b.effects.length !== 1 || effectSimplified(b.effects[0]);
}

/** A multiplayer value that differs from the normal one (Red Tearstone has the same 1.2 in both). */
function hasMultiplayer(e: BuffEffect): e is BuffEffect & { rates: ElementRates; multiplayer: ElementRates } {
  return 'multiplayer' in e && !!e.multiplayer && ratesText(e.multiplayer) !== ratesText(e.rates);
}

/** Whether one effect's short text leaves something out. */
export function effectSimplified(e: BuffEffect): boolean {
  if (hasMultiplayer(e)) return true;
  if ('rates' in e) {
    // one element changed (Warcry: physical) fits the short text; several different values don't
    const values = Object.values(e.rates);
    return e.kind === 'guardTaken' || (new Set(values).size > 1 && values.filter((v) => v !== 1).length > 1);
  }
  return e.kind === 'sight' || (e.kind === 'hpRegen' && e.interval !== 1);
}

/** Full text for the buff's page, with what it means in practice. */
export function effectDetail(e: BuffEffect, duration: number): string {
  const total = (perTick: number, interval: number, unit: string) => (duration >= 5 ? ` (${Math.round((perTick * duration) / interval * 10) / 10}${unit} over ${duration} s)` : '');
  const mp = hasMultiplayer(e) ? ` In multiplayer the data has ${ratesText(e.multiplayer!)} (likely PvP, unverified).` : '';
  switch (e.kind) {
    case 'damageDealt': return `Damage you deal: ${ratesText(e.rates)}. Multiplies the final damage of every hit, weapons and spells.${mp}`;
    case 'attackRate': return `Attack power: ${ratesText(e.rates)}. Raises the weapon's AR while active.`;
    case 'flatAttack': return `Adds ${e.value} ${e.element} AR to the weapon, whatever your stats.`;
    case 'damageTaken': return `Damage you take: ${ratesText(e.rates)} (below 1 means less damage, above 1 more).${mp}`;
    case 'guardTaken': return `Damage that gets through your block: ${ratesText(e.rates)}. Only while blocking with the buffed shield.`;
    case 'guardStability': return `Shield stability ×${e.rate} (${signed(pct(e.rate))}%): blocking costs less stamina.`;
    case 'hpRegen': return `Heals ${e.amount} HP every ${e.interval} s${total(e.amount, e.interval, ' HP')}.`;
    case 'hpDrain': return `Costs ${e.percent}% of your max HP every ${e.interval} s${total(e.percent, e.interval, '%')}.`;
    case 'staminaRegen': return `Stamina recovers ${e.value} points per second faster.`;
    case 'itemDiscovery': return `Item Discovery +${e.value}: enemies drop items more often.`;
    case 'sight': return `Cuts how well enemies can see you (game value ${e.value}; 100 for disguises).`;
    case 'silent': return 'Your footsteps and rolls make no sound.';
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

/** short: list text for buffs without numbers in the data (BuffNote.effect). */
export function otherBuffRow(b: OtherBuff, short?: string): BuffRow {
  return {
    slug: b.slug, name: b.name, type: TYPE_LABELS[b.kind], category: cap(b.category),
    effect: b.effects.length ? effectShort(b.effects[0]) : short ?? 'See description', effectValue: effectSize(b.effects[0]),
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
export const distinct = (rates: ElementRates): [string, number][] => {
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
