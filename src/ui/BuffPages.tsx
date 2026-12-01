import type { WeaponBuff } from '../calc/types';
import { catalystExamples } from '../calc/weaponBuff';
import { floorDisplay } from '../calc/ar';
import { buffNotes, lookupTables, otherBuffs, weaponBuffs, weaponNotes, weapons } from '../data';
import {
  BUFF_CATEGORIES, BUFF_SCALES, BUFF_TYPES, effectDetail, effectExamples, filterBuffs, isSimplified, nextBuffSort, otherBuffRow, sortBuffs, weaponBuffRow,
  type BuffRow, type BuffSort, type BuffSortKey, type ExampleTable,
} from './buffModel';
import { DEFAULT_SETTINGS, type Settings } from './settings';


const COLUMNS: { key: BuffSortKey; label: string; title?: string; cls: string }[] = [
  { key: 'category', label: 'Category', cls: 'buff-wide' },
  { key: 'type', label: 'Type', cls: 'buff-wide' },
  { key: 'effect', label: 'Effect', title: 'Main effect; sorts by its size', cls: 'buff-effect' },
  { key: 'scales', label: 'Scales', title: 'Spell buff term of the catalyst the added AR scales with', cls: 'buff-wide' },
  { key: 'duration', label: 'Time', title: 'Duration in seconds; ∞ until cancelled', cls: 'buff-col' },
  { key: 'int', label: 'Int', title: 'Intelligence requirement', cls: 'buff-col' },
  { key: 'fth', label: 'Fth', title: 'Faith requirement', cls: 'buff-col' },
  { key: 'fp', label: 'FP', title: 'FP cost', cls: 'buff-col' },
  { key: 'slots', label: 'Slots', title: 'Attunement slots', cls: 'buff-col' },
];

const DASH = <span class="none" aria-label="none">–</span>;
const SIMPLIFIED_TIP = 'Simplified here: click for the full effects on the buff\'s page.';
const time = (d: number) => (d === -1 ? '∞' : d === 0 ? DASH : d);

const ROWS: BuffRow[] = [...weaponBuffs.map(weaponBuffRow), ...otherBuffs.map((b) => otherBuffRow(b, buffNotes[b.spEffectId]?.effect))];

function Header({ k, label, title, cls, sort, onSort }: { k: BuffSortKey; label: string; title?: string; cls: string; sort: BuffSort | null; onSort?: (s: BuffSort) => void }) {
  if (!onSort) return <th class={cls} title={title}>{label}</th>;
  const active = sort?.key === k;
  return (
    <th class={`${cls} sortable${active ? ' active' : ''}`} title={title} aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => onSort(nextBuffSort(sort, k))}>
        {label}
        <span class="arrow">{active ? (sort!.dir === 'asc' ? '▲' : '▼') : ''}</span>
      </button>
    </th>
  );
}

/** Stats table in the weapon table's style: every buff on the list page, one row on a buff's page. */
function BuffTable({ rows, links, sort = null, onSort }: { rows: BuffRow[]; links: boolean; sort?: BuffSort | null; onSort?: (s: BuffSort) => void }) {
  return (
    <div class="table-wrap">
      <table class="weapon-table buff-table">
        <colgroup>
          <col class="name" />
          {COLUMNS.map((c) => <col key={c.key} class={c.cls} />)}
        </colgroup>
        <thead>
          <tr class="col-names">
            <Header k="name" label="Buff" cls="name" sort={sort} onSort={onSort} />
            {COLUMNS.map((c) => <Header key={c.key} k={c.key} label={c.label} title={c.title} cls={c.cls} sort={sort} onSort={onSort} />)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.slug}>
              <td class="name">{links ? <a href={`#/buff/${r.slug}`}>{r.name}</a> : r.name}</td>
              <td>{r.category}</td>
              <td>{r.type}</td>
              <td class="effect">
                {r.effect}
                {links && r.other && isSimplified(r.other) && (
                  <a class="info" href={`#/buff/${r.slug}`} data-tip={SIMPLIFIED_TIP} aria-label={`${SIMPLIFIED_TIP} (${r.name})`}>i</a>
                )}
              </td>
              <td>{r.scales}</td>
              <td>{time(r.duration)}</td>
              <td>{r.int ?? DASH}</td>
              <td>{r.fth ?? DASH}</td>
              <td>{r.fp ?? DASH}</td>
              <td>{r.slots ?? DASH}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Checkbox list with All / None, like the weapon page's sidebar. */
function FilterList({ title, options, label = (o) => o, checked, onChange }: { title: string; options: string[]; label?: (o: string) => string; checked: string[]; onChange: (next: string[]) => void }) {
  return (
    <details open>
      <summary>
        {title} <span class="count">{checked.length}/{options.length}</span>
      </summary>
      <div class="bulk">
        <button type="button" onClick={() => onChange([...options])}>All</button>
        <button type="button" onClick={() => onChange([])}>None</button>
      </div>
      {options.map((o) => (
        <label key={o}>
          <input type="checkbox" checked={checked.includes(o)} onChange={() => onChange(checked.includes(o) ? checked.filter((x) => x !== o) : [...checked, o])} />
          {label(o)}
        </label>
      ))}
    </details>
  );
}

/** Every buff: filters, search and sortable columns. */
export function BuffListPage({ settings: s, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const shown = sortBuffs(filterBuffs(ROWS, { categories: s.buffCategories, types: s.buffTypes, scales: s.buffScales, search: s.buffSearch }), s.buffSort);
  return (
    <>
      <aside class="sidebar">
        <FilterList title="Category" options={BUFF_CATEGORIES} checked={s.buffCategories} onChange={(buffCategories) => onChange({ buffCategories })} />
        <FilterList title="Type" options={BUFF_TYPES} checked={s.buffTypes} onChange={(buffTypes) => onChange({ buffTypes })} />
        <FilterList title="Scales with" options={BUFF_SCALES} label={(o) => (o === '–' ? 'Nothing' : o)} checked={s.buffScales} onChange={(buffScales) => onChange({ buffScales })} />
        <button
          type="button"
          class="reset"
          onClick={() => onChange({ buffCategories: DEFAULT_SETTINGS.buffCategories, buffTypes: DEFAULT_SETTINGS.buffTypes, buffScales: DEFAULT_SETTINGS.buffScales, buffSearch: '', buffSort: null })}
        >
          Reset all
        </button>
      </aside>
      <div class="content">
        <div class="toolbar">
          <input type="search" class="search" placeholder="Search, e.g. pine" value={s.buffSearch} onInput={(e) => onChange({ buffSearch: (e.target as HTMLInputElement).value })} />
          <span class="dim">{shown.length} {shown.length === 1 ? 'buff' : 'buffs'}</span>
        </div>
        {shown.length > 0 ? <BuffTable rows={shown} links sort={s.buffSort} onSort={(buffSort) => onChange({ buffSort })} /> : <p class="empty">No buffs match these filters.</p>}
      </div>
    </>
  );
}

const catalysts = weapons.filter((w) => w.casts.length > 0);
/** Same stat values on every buff's example table. */
const EXAMPLE_STATS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 99];

/** Stat the example columns stand for: what it scales with, else what it requires. */
function exampleStat(b: WeaponBuff): string {
  const int = b.scalesInt || (!b.scalesFth && b.requirements.int > 0);
  const fth = b.scalesFth || (!b.scalesInt && b.requirements.fth > 0);
  return int && fth ? 'INT = FTH' : int ? 'INT' : fth ? 'FTH' : 'Any stat';
}

/** One row per catalyst for scaling spells, one row for everything else. */
function exampleRows(b: WeaponBuff): { label: string; values: (string | null)[] }[] {
  if (b.element && (b.scalesInt || b.scalesFth)) {
    return catalystExamples(b, catalysts, EXAMPLE_STATS, lookupTables).map(({ catalyst, values }) => ({
      label: `${catalyst.name} +${catalyst.maxUpgrade}`,
      values: values.map((v) => (v === null ? null : `+${floorDisplay(v)}`)),
    }));
  }
  const [label, value] = b.element
    ? [`Added ${b.element} AR`, `+${b.base}`]
    : b.status
      ? [`${b.status.type[0].toUpperCase()}${b.status.type.slice(1)} per hit`, String(b.status.buildup)]
      : b.physRate !== 1
        ? ['Physical AR', `+${Math.round((b.physRate - 1) * 1000) / 10}%`]
        : ['Invisible weapon', 'Yes'];
  const met = (v: number) => v >= b.requirements.int && v >= b.requirements.fth;
  return [{ label, values: EXAMPLE_STATS.map((v) => (met(v) ? value : null)) }];
}

/** Example values at the same 10 stat values for every buff. */
function Examples({ b }: { b: WeaponBuff }) {
  const stat = exampleStat(b);
  const rows = exampleRows(b);
  const scaling = b.element && (b.scalesInt || b.scalesFth);
  return (
    <>
      <p class="note">
        {scaling
          ? `Added ${b.element} AR by catalyst, fully upgraded, at each ${stat} value.`
          : stat === 'Any stat'
            ? 'Same at any stats: consumables need none.'
            : `Doesn't scale; the value only needs the ${stat} requirement.`}
        {stat !== 'Any stat' && " – means a requirement isn't met."}
      </p>
      <div class="table-wrap">
        <table class="weapon-table buff-table">
          <colgroup>
            <col class="name" />
            {EXAMPLE_STATS.map((v) => <col key={v} class="buff-example" />)}
          </colgroup>
          <thead>
            <tr class="col-names">
              <th class="name">{scaling ? `Catalyst · ${stat}` : stat}</th>
              {EXAMPLE_STATS.map((v) => <th key={v} title={`${stat} ${v}`}>{v}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td class="name">{r.label}</td>
                {r.values.map((v, i) => <td key={i}>{v ?? DASH}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {b.element && !scaling && <p class="note">Example: a weapon with 300 physical AR shows {300 + b.base} with it.</p>}
    </>
  );
}

/** How the added AR is worked out, for buffs that scale. */
function scalingText(b: WeaponBuff): string | null {
  if (!b.element || !(b.scalesInt || b.scalesFth)) return null;
  const terms = [b.scalesInt && '(1 + INT part / 100)', b.scalesFth && '(1 + FTH part / 100)'].filter(Boolean).join(' × ');
  return `Added AR = ${b.base} × ${terms}, using the catalyst's spell buff parts (spell buff = 100 + INT part + FTH part).`;
}

/** Example tables of an info-only buff (same layout as the weapon buff tables). */
function OtherExamples({ tables }: { tables: ExampleTable[] }) {
  if (!tables.length) return <p class="note">No numbers to show: see the description above.</p>;
  return (
    <>
      {tables.map((t) => (
        <div class="table-wrap buff-example-table" key={t.axis}>
          <table class="weapon-table buff-table">
            <colgroup>
              <col class="name" />
              {t.columns.map((c) => <col key={c} class="buff-example" />)}
            </colgroup>
            <thead>
              <tr class="col-names">
                <th class="name">{t.axis}</th>
                {t.columns.map((c) => <th key={c}>{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r) => (
                <tr key={r.label}>
                  <td class="name">{r.label}</td>
                  {r.values.map((v, i) => <td key={i}>{v}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}

/** Weapons with a weapon art: the weapon of that name, else weapons whose noted skill matches. */
function artWeapons(skill: string): string[] {
  if (weapons.some((w) => w.name === skill)) return [skill];
  return weapons.filter((w) => weaponNotes[w.id]?.skill === skill).map((w) => w.name);
}

/** One buff: summary, location and every number. */
export function BuffPage({ slug }: { slug: string }) {
  const row = ROWS.find((r) => r.slug === slug);
  if (!row) return <p class="empty">Buff not found.</p>;
  const id = row.weapon?.spEffectId ?? row.other!.spEffectId;
  const note = buffNotes[id];
  const scaling = row.weapon ? scalingText(row.weapon) : null;
  const wielders = row.other?.skill ? artWeapons(row.other.skill) : [];
  return (
    <div class="weapon-page buff-page">
      <a class="back" href="#/buffs">← All buffs</a>
      <h2>{row.name}</h2>
      {note && (
        <div class="weapon-note">
          <p>{note.summary}{note.wiki && <> <a href={note.wiki} target="_blank" rel="noopener noreferrer">More ↗</a></>}</p>
          {note.details && <p class="details">{note.details}</p>}
          <dl class="facts">
            {note.location && <div><dt>Location</dt><dd>{note.location}</dd></div>}
            {wielders.length > 0 && <div><dt>Weapons</dt><dd>{wielders.join(', ')}</dd></div>}
          </dl>
        </div>
      )}
      <section class="page-section">
        <h3>Stats</h3>
        <BuffTable rows={[row]} links={false} />
        {scaling && <p class="note">{scaling}</p>}
        {row.other && row.other.effects.length > 0 && (
          <>
            <h4>Effects</h4>
            <ul class="effects">
              {row.other.effects.map((e, i) => <li key={i}>{effectDetail(e, row.other!.duration)}</li>)}
            </ul>
          </>
        )}
      </section>
      <section class="page-section">
        <h3>Examples</h3>
        {row.weapon ? <Examples b={row.weapon} /> : <OtherExamples tables={effectExamples(row.other!)} />}
      </section>
    </div>
  );
}
