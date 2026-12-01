import type { WeaponBuff } from '../calc/types';
import { catalystExamples } from '../calc/weaponBuff';
import { floorDisplay } from '../calc/ar';
import { buffNotes, lookupTables, weaponBuffs, weapons } from '../data';
import { buffEffect, buffKind, buffScaling } from './labels';
import { BUFF_KINDS, BUFF_SCALES, filterBuffs, nextBuffSort, sortBuffs, type BuffSort, type BuffSortKey } from './buffModel';
import { DEFAULT_SETTINGS, type Settings } from './settings';


const COLUMNS: { key: BuffSortKey; label: string; title?: string; cls: string }[] = [
  { key: 'kind', label: 'Type', cls: 'buff-wide' },
  { key: 'effect', label: 'Effect', cls: 'buff-effect' },
  { key: 'scales', label: 'Scales', title: 'Spell buff term of the catalyst the added AR scales with', cls: 'buff-wide' },
  { key: 'duration', label: 'Time', title: 'Duration in seconds', cls: 'buff-col' },
  { key: 'int', label: 'Int', title: 'Intelligence requirement', cls: 'buff-col' },
  { key: 'fth', label: 'Fth', title: 'Faith requirement', cls: 'buff-col' },
  { key: 'fp', label: 'FP', title: 'FP cost', cls: 'buff-col' },
  { key: 'slots', label: 'Slots', title: 'Attunement slots', cls: 'buff-col' },
];

const DASH = <span class="none" aria-label="none">–</span>;
const req = (b: WeaponBuff, s: 'int' | 'fth') => (b.kind === 'consumable' ? DASH : b.requirements[s]);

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
function BuffTable({ buffs, links, sort = null, onSort }: { buffs: WeaponBuff[]; links: boolean; sort?: BuffSort | null; onSort?: (s: BuffSort) => void }) {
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
          {buffs.map((b) => (
            <tr key={b.slug}>
              <td class="name">{links ? <a href={`#/buff/${b.slug}`}>{b.name}</a> : b.name}</td>
              <td>{buffKind(b)}</td>
              <td>{buffEffect(b)}</td>
              <td>{buffScaling(b)}</td>
              <td>{b.duration}</td>
              <td>{req(b, 'int')}</td>
              <td>{req(b, 'fth')}</td>
              <td>{b.fpCost ?? DASH}</td>
              <td>{b.slots ?? DASH}</td>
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

/** Every resin, bundle and buff spell: filters, search and sortable columns. */
export function BuffListPage({ settings: s, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const shown = sortBuffs(filterBuffs(weaponBuffs, { kinds: s.buffKinds, scales: s.buffScales, search: s.buffSearch }), s.buffSort);
  return (
    <>
      <aside class="sidebar">
        <FilterList title="Type" options={BUFF_KINDS} checked={s.buffKinds} onChange={(buffKinds) => onChange({ buffKinds })} />
        <FilterList title="Scales with" options={BUFF_SCALES} label={(o) => (o === '–' ? 'Nothing (flat or status)' : o)} checked={s.buffScales} onChange={(buffScales) => onChange({ buffScales })} />
        <button
          type="button"
          class="reset"
          onClick={() => onChange({ buffKinds: DEFAULT_SETTINGS.buffKinds, buffScales: DEFAULT_SETTINGS.buffScales, buffSearch: '', buffSort: null })}
        >
          Reset all
        </button>
      </aside>
      <div class="content">
        <div class="toolbar">
          <input type="search" class="search" placeholder="Search, e.g. pine" value={s.buffSearch} onInput={(e) => onChange({ buffSearch: (e.target as HTMLInputElement).value })} />
          <span class="dim">{shown.length} {shown.length === 1 ? 'buff' : 'buffs'}</span>
        </div>
        {shown.length > 0 ? <BuffTable buffs={shown} links sort={s.buffSort} onSort={(buffSort) => onChange({ buffSort })} /> : <p class="empty">No buffs match these filters.</p>}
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

/** One buff: summary, location and every number. */
export function BuffPage({ slug }: { slug: string }) {
  const b = weaponBuffs.find((x) => x.slug === slug);
  if (!b) return <p class="empty">Buff not found.</p>;
  const note = buffNotes[b.spEffectId];
  const scaling = scalingText(b);
  return (
    <div class="weapon-page buff-page">
      <a class="back" href="#/buffs">← All buffs</a>
      <h2>{b.name}</h2>
      {note && (
        <div class="weapon-note">
          <p>{note.summary}{note.wiki && <> <a href={note.wiki} target="_blank" rel="noopener noreferrer">More ↗</a></>}</p>
          {note.location && (
            <dl class="facts">
              <div><dt>Location</dt><dd>{note.location}</dd></div>
            </dl>
          )}
        </div>
      )}
      <section class="page-section">
        <h3>Stats</h3>
        <BuffTable buffs={[b]} links={false} />
        {scaling && <p class="note">{scaling}</p>}
      </section>
      <section class="page-section">
        <h3>Examples</h3>
        <Examples b={b} />
      </section>
    </div>
  );
}
