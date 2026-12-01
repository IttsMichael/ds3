import type { BuffEffect, RingEffect, RingInfo } from '../calc/types';
import type { RingNote } from '../data';
import { EXAMPLE_HITS, distinct, effectDetail, effectShort, effectSimplified, exampleTimes, type ExampleTable } from './buffModel';

export const RING_CATEGORIES = ['Stats', 'Damage', 'Defense', 'Resistance', 'Spells', 'Regen', 'Utility'];

type Version = RingInfo['versions'][number];
const pct = (rate: number) => Math.round((rate - 1) * 1000) / 10;
const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

const RATE_LABELS: Record<string, [string, string]> = {
  // kind: [short label, detail]
  maxHp: ['max HP', 'Max HP'],
  maxStamina: ['max stamina', 'Max stamina'],
  equipLoad: ['equip load', 'Max equip load'],
  buffDuration: ['buff time', 'Duration of buffs on you'],
  souls: ['souls', 'Souls from kills'],
  estusHp: ['Estus HP', 'HP healed by Estus Flasks'],
  estusFp: ['Ashen Estus FP', 'FP restored by Ashen Estus Flasks'],
  guardStaminaDamage: ['guard break', 'Stamina enemies lose when they block your hits'],
  artCost: ['skill FP', 'FP cost of weapon skills'],
  spellCost: ['spell FP', 'FP cost of sorceries, pyromancies and miracles'],
  spellDamage: ['spell damage', 'Damage of its spell school (see summary)'],
  backstabTaken: ['on backstabs', 'Backstab damage taken'],
};

const isRingOnly = (e: RingEffect): e is Exclude<RingEffect, BuffEffect> =>
  ['stat', 'poise', 'castSpeed', 'slots', 'bowRange', 'durability', 'killHeal', 'aggro'].includes(e.kind) || e.kind in RATE_LABELS;

/** Short text for the list table. */
export function ringEffectShort(e: RingEffect): string {
  if (!isRingOnly(e)) return effectShort(e);
  switch (e.kind) {
    case 'stat': return `+${e.value} ${e.stat}`;
    case 'poise': return `+${e.value} poise`;
    case 'castSpeed': return `+${e.value} cast Dex`;
    case 'slots': return `+${e.value} slot${e.value > 1 ? 's' : ''}`;
    case 'bowRange': return `+${e.value}% bow range`;
    case 'durability': return `+${e.value} durability`;
    case 'killHeal': return `${e.amount} HP per kill`;
    case 'aggro': return 'Draws aggro';
    default: return `${signed(pct(e.rate))}% ${RATE_LABELS[e.kind][0]}`;
  }
}

/** Full text for the ring's page. */
export function ringEffectDetail(e: RingEffect): string {
  if (!isRingOnly(e)) return effectDetail(e, -1);
  switch (e.kind) {
    case 'stat': return `${e.stat} +${e.value} (virtual levels: they don't raise your soul level).`;
    case 'poise': return `Poise +${e.value}; less the more poise you already have (wiki).`;
    case 'castSpeed': return `Casting speed as if you had ${e.value} more Dexterity (casting speed caps at 50 Dexterity, wiki).`;
    case 'slots': return `${e.value} extra attunement slot${e.value > 1 ? 's' : ''}.`;
    case 'bowRange': return `Bow and crossbow range +${e.value}%.`;
    case 'durability': return `Weapon durability bonus (game value ${e.value}).`;
    case 'killHeal': return `Heals ${e.amount} HP for every enemy that dies near you.`;
    case 'aggro': return 'Enemies target you before allies and summons.';
    case 'backstabTaken': return `Backstab damage you take ×${e.rate} (${signed(pct(e.rate))}%). Other hits aren't affected (wiki).`;
    default: return `${RATE_LABELS[e.kind][1]} ×${e.rate} (${signed(pct(e.rate))}%).`;
  }
}

/** One row of the Rings list: one version of a ring. */
export interface RingRow {
  slug: string;
  name: string;
  category: string;
  effect: string;
  effectValue: number | null;
  weight: number;
  level: number;
  /** Table text leaves something out: the list links to the full effects. */
  simplified: boolean;
  ring: RingInfo;
  version: Version;
}

/** Size of the main effect for sorting: % change or flat amount. */
function size(e: RingEffect | undefined): number | null {
  if (!e) return null;
  if ('rate' in e) return Math.abs(pct(e.rate));
  if ('rates' in e) return Math.max(...Object.values(e.rates).map((v) => Math.abs(pct(v))));
  if ('value' in e) return e.value;
  if ('amount' in e) return e.amount;
  return null;
}

export function ringRows(rings: RingInfo[], notes: Record<string, RingNote>): RingRow[] {
  return rings.flatMap((ring) => ring.versions.map((version, i) => {
    const note = notes[ring.slug];
    const first = version.effects[0];
    const wiki = note?.wikiEffects?.[i] ?? note?.wikiEffects?.[0];
    const effect = first ? ringEffectShort(first) : wiki ?? 'See description';
    const simplified = version.effects.length !== 1 || version.condition !== null || (!isRingOnly(first) && effectSimplified(first));
    return {
      slug: ring.slug, name: version.name, category: note?.category ?? 'Utility', effect, effectValue: size(first),
      weight: version.weight, level: version.level, simplified, ring, version,
    };
  }));
}

export type RingSortKey = 'name' | 'category' | 'effect' | 'weight' | 'level';
export interface RingSort {
  key: RingSortKey;
  dir: 'asc' | 'desc';
}

export interface RingFilters {
  categories: string[];
  ngPlus: boolean;
  search: string;
}

/** Base rings only unless NG+ versions are shown; search words must all appear in the name. */
export function filterRings(rows: RingRow[], f: RingFilters): RingRow[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => (f.ngPlus || r.level === 0) && f.categories.includes(r.category) && words.every((w) => r.name.toLowerCase().includes(w)));
}

function value(r: RingRow, key: RingSortKey): number | string | null {
  switch (key) {
    case 'name': return r.name;
    case 'category': return RING_CATEGORIES.indexOf(r.category);
    case 'effect': return r.effectValue;
    case 'weight': return r.weight;
    case 'level': return r.level;
  }
}

/** Stable sort; game menu order without a sort. null always last. */
export function sortRings(rows: RingRow[], sort: RingSort | null): RingRow[] {
  if (!sort) return rows;
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = value(a, sort.key), y = value(b, sort.key);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}

/** First click: effect high first, everything else low first; same column flips. */
export function nextRingSort(current: RingSort | null, key: RingSortKey): RingSort {
  if (current?.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'effect' ? 'desc' : 'asc' };
}

/** Same stat values as the weapon buff tables. */
export const EXAMPLE_STATS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 99];

/** Example tables with one row per NG+ version: hit-sized values, stats, and effects over time. */
export function ringExamples(ring: RingInfo): ExampleTable[] {
  const hits: ExampleTable['rows'] = [];
  const stats: ExampleTable['rows'] = [];
  const time: ExampleTable['rows'] = [];
  const times = exampleTimes(-1);
  const many = ring.versions.length > 1;
  for (const v of ring.versions) {
    // short version tags keep the label column narrow: "+2: Max HP"
    const tag = (label: string) => (many ? `${v.level ? `+${v.level}` : 'Base'}: ${label}` : label);
    const scale = (label: string, rate: number) => hits.push({ label: tag(label), values: EXAMPLE_HITS.map((x) => String(Math.floor(x * rate + 1e-6))) });
    for (const e of v.effects) {
      if ('rate' in e && e.kind in RATE_LABELS) scale(RATE_LABELS[e.kind][1], e.rate);
      else if ('rates' in e) {
        const label = { damageDealt: 'Damage dealt', attackRate: 'AR', damageTaken: 'Damage taken', guardTaken: 'Through block' }[e.kind];
        for (const [el, r] of distinct(e.rates)) scale(`${label} (${el})`, r);
      } else if (e.kind === 'itemDiscovery') hits.push({ label: tag('Item Discovery'), values: EXAMPLE_HITS.map((x) => String(x + e.value)) });
      else if (e.kind === 'stat') stats.push({ label: tag(e.stat), values: EXAMPLE_STATS.map((x) => String(Math.min(99, x + e.value))) });
      else if (e.kind === 'castSpeed') stats.push({ label: tag('Dex for casting speed'), values: EXAMPLE_STATS.map((x) => String(Math.min(99, x + e.value))) });
      else if (e.kind === 'hpRegen') time.push({ label: tag('HP healed'), values: times.map((t) => String(Math.floor(t / e.interval + 1e-6) * e.amount)) });
      else if (e.kind === 'staminaRegen') time.push({ label: tag('Extra stamina'), values: times.map((t) => String(Math.round(t * e.value))) });
    }
  }
  const out: ExampleTable[] = [];
  if (hits.length) out.push({ axis: 'Value without ring', columns: EXAMPLE_HITS, rows: hits });
  if (stats.length) out.push({ axis: 'Your stat', columns: EXAMPLE_STATS, rows: stats });
  if (time.length) out.push({ axis: 'Seconds', columns: times, rows: time });
  return out;
}
