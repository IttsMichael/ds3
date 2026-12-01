import { ringInfo, ringNotes } from '../data';
import { FilterList, SortHeader } from './listParts';
import {
  RING_CATEGORIES, filterRings, nextRingSort, ringEffectDetail, ringEffectShort, ringExamples, ringRows, sortRings,
  type RingRow, type RingSort, type RingSortKey,
} from './ringModel';
import type { ExampleTable } from './buffModel';
import { DEFAULT_SETTINGS, type Settings } from './settings';

const ROWS = ringRows(ringInfo, ringNotes);
const SIMPLIFIED_TIP = "Simplified here: click for the full effects on the ring's page.";
const DASH = <span class="none" aria-label="none">–</span>;

const COLUMNS: { key: RingSortKey; label: string; title?: string; cls: string }[] = [
  { key: 'category', label: 'Category', cls: 'buff-wide' },
  { key: 'effect', label: 'Effect', title: 'Main effect; sorts by its size', cls: 'buff-effect' },
  { key: 'weight', label: 'Weight', cls: 'buff-col' },
  { key: 'level', label: 'NG+', title: 'NG+ version: base, +1, +2 or +3', cls: 'buff-col' },
];

const Header = (p: { k: RingSortKey; label: string; title?: string; cls: string; sort: RingSort | null; onSort?: (s: RingSort) => void }) => (
  <SortHeader {...p} next={nextRingSort} />
);

/** List table in the weapon table's style; every version links to its ring's page. */
function RingTable({ rows, sort, onSort }: { rows: RingRow[]; sort: RingSort | null; onSort: (s: RingSort) => void }) {
  return (
    <div class="table-wrap">
      <table class="weapon-table buff-table">
        <colgroup>
          <col class="name" />
          {COLUMNS.map((c) => <col key={c.key} class={c.cls} />)}
        </colgroup>
        <thead>
          <tr class="col-names">
            <Header k="name" label="Ring" cls="name" sort={sort} onSort={onSort} />
            {COLUMNS.map((c) => <Header key={c.key} k={c.key} label={c.label} title={c.title} cls={c.cls} sort={sort} onSort={onSort} />)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.version.id}>
              <td class="name"><a href={`#/ring/${r.slug}`}>{r.name}</a></td>
              <td>{r.category}</td>
              <td class="effect">
                {r.effect}
                {r.simplified && <a class="info" href={`#/ring/${r.slug}`} data-tip={SIMPLIFIED_TIP} aria-label={`${SIMPLIFIED_TIP} (${r.name})`}>i</a>}
              </td>
              <td>{r.weight}</td>
              <td>{r.level ? `+${r.level}` : DASH}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Every ring: category filter, NG+ toggle, search and sortable columns. */
export function RingListPage({ settings: s, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const shown = sortRings(filterRings(ROWS, { categories: s.ringCategories, ngPlus: s.ringNgPlus, search: s.ringSearch }), s.ringSort);
  return (
    <>
      <aside class="sidebar">
        <FilterList title="Category" options={RING_CATEGORIES} checked={s.ringCategories} onChange={(ringCategories) => onChange({ ringCategories })} />
        <details open>
          <summary>Versions</summary>
          <label title="Also list the +1, +2 and +3 versions found in NG+ cycles">
            <input type="checkbox" checked={s.ringNgPlus} onChange={(e) => onChange({ ringNgPlus: (e.target as HTMLInputElement).checked })} />
            Show NG+ versions
          </label>
        </details>
        <button
          type="button"
          class="reset"
          onClick={() => onChange({ ringCategories: DEFAULT_SETTINGS.ringCategories, ringNgPlus: false, ringSearch: '', ringSort: null })}
        >
          Reset all
        </button>
      </aside>
      <div class="content">
        <div class="toolbar">
          <input type="search" class="search" placeholder="Search, e.g. stoneplate" value={s.ringSearch} onInput={(e) => onChange({ ringSearch: (e.target as HTMLInputElement).value })} />
          <span class="dim">{shown.length} {shown.length === 1 ? 'ring' : 'rings'}</span>
        </div>
        {shown.length > 0 ? <RingTable rows={shown} sort={s.ringSort} onSort={(ringSort) => onChange({ ringSort })} /> : <p class="empty">No rings match these filters.</p>}
      </div>
    </>
  );
}

function Examples({ tables }: { tables: ExampleTable[] }) {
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

/** One ring and all its NG+ versions: summary, versions table, effects and examples. */
export function RingPage({ slug }: { slug: string }) {
  const ring = ringInfo.find((r) => r.slug === slug);
  if (!ring) return <p class="empty">Ring not found.</p>;
  const note = ringNotes[ring.slug];
  const rows = ROWS.filter((r) => r.ring === ring);
  return (
    <div class="weapon-page buff-page">
      <a class="back" href="#/rings">← All rings</a>
      <h2>{ring.name}</h2>
      {note && (
        <div class="weapon-note">
          <p>{note.summary}{note.wiki && <> <a href={note.wiki} target="_blank" rel="noopener noreferrer">More ↗</a></>}</p>
          {note.details && <p class="details">{note.details}</p>}
          <dl class="facts">
            <div><dt>Category</dt><dd>{note.category}</dd></div>
          </dl>
        </div>
      )}
      <section class="page-section">
        <h3>{ring.versions.length > 1 ? 'Versions' : 'Stats'}</h3>
        <div class="table-wrap">
          <table class="weapon-table buff-table ring-versions">
            <colgroup>
              <col class="name" />
              <col class="buff-col" />
              <col class="buff-effect" />
              <col class="ring-location" />
            </colgroup>
            <thead>
              <tr class="col-names">
                <th class="name">Ring</th>
                <th>Weight</th>
                <th>Effects</th>
                <th class="location">Location</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const v = r.version;
                const effects = v.effects.length ? v.effects.map(ringEffectShort) : [r.effect];
                return (
                  <tr key={v.id}>
                    <td class="name">{v.name}</td>
                    <td>{v.weight}</td>
                    <td class="effect">{[...effects, ...(v.condition ? [`(${v.condition})`] : [])].join(', ')}</td>
                    <td class="location">{note?.locations[i] ?? DASH}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <h4>Effects</h4>
        <ul class="effects">
          {rows.map((r) => (
            <li key={r.version.id}>
              {ring.versions.length > 1 && <strong>{r.version.name}: </strong>}
              {r.version.condition && `Only while ${r.version.condition.replace('HP', 'your HP is')}. `}
              {r.version.effects.length
                ? r.version.effects.map(ringEffectDetail).join(' ')
                : `${r.effect} (wiki value; not readable from the game data).`}
            </li>
          ))}
        </ul>
      </section>
      <section class="page-section">
        <h3>Examples</h3>
        <Examples tables={ringExamples(ring)} />
      </section>
    </div>
  );
}
