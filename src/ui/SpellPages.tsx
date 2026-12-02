import { Fragment } from 'preact';
import { buffNotes, items, otherBuffs, spells, weaponBuffs, weapons } from '../data';
import { SPELL_TYPES, filterSpells, nextSpellSort, sortSpells, spellRows, type SpellRow, type SpellSort, type SpellSortKey } from './spellModel';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import { FilterList, SortHeader } from './listParts';

const COLUMNS: { key: SpellSortKey; label: string; title?: string; cls: string }[] = [
  { key: 'type', label: 'Type', cls: 'buff-wide' },
  { key: 'int', label: 'Int', title: 'Intelligence requirement', cls: 'buff-col' },
  { key: 'fth', label: 'Fth', title: 'Faith requirement', cls: 'buff-col' },
  { key: 'fp', label: 'FP', title: 'FP cost', cls: 'buff-col' },
  { key: 'slots', label: 'Slots', title: 'Attunement slots', cls: 'buff-col' },
  { key: 'held', label: 'Held', title: 'How many you can hold', cls: 'buff-col' },
];

const DASH = <span class="none" aria-label="none">–</span>;

const BUFFS = [...weaponBuffs, ...otherBuffs];
const ROWS = spellRows(spells, items, new Map(BUFFS.map((b) => [b.name, b.slug])));

function SpellTable({ rows, links, sort = null, onSort }: { rows: SpellRow[]; links: boolean; sort?: SpellSort | null; onSort?: (s: SpellSort) => void }) {
  return (
    <div class="table-wrap">
      <table class="weapon-table buff-table">
        <colgroup>
          <col class="name" />
          {COLUMNS.map((c) => <col key={c.key} class={c.cls} />)}
        </colgroup>
        <thead>
          <tr class="col-names">
            <SortHeader k="name" label="Spell" cls="name" sort={sort} onSort={onSort} next={nextSpellSort} />
            {COLUMNS.map((c) => <SortHeader key={c.key} k={c.key} label={c.label} title={c.title} cls={c.cls} sort={sort} onSort={onSort} next={nextSpellSort} />)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.slug}>
              <td class="name">{links ? <a href={`#/spell/${r.slug}`}>{r.name}</a> : r.name}</td>
              <td>{r.type}</td>
              <td>{r.int ?? DASH}</td>
              <td>{r.fth ?? DASH}</td>
              <td>{r.fp ?? DASH}</td>
              <td>{r.slots ?? DASH}</td>
              <td>{r.held ?? DASH}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SpellListPage({ settings: s, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const shown = sortSpells(filterSpells(ROWS, { types: s.spellTypes, search: s.spellSearch }), s.spellSort);
  return (
    <>
      <aside class="sidebar">
        <FilterList title="Type" options={SPELL_TYPES} checked={s.spellTypes} onChange={(spellTypes) => onChange({ spellTypes })} />
        <button type="button" class="reset" onClick={() => onChange({ spellTypes: DEFAULT_SETTINGS.spellTypes, spellSearch: '', spellSort: null })}>
          Reset all
        </button>
      </aside>
      <div class="content">
        <div class="toolbar">
          <input type="search" class="search" placeholder="Search, e.g. soul arrow" value={s.spellSearch} onInput={(e) => onChange({ spellSearch: (e.target as HTMLInputElement).value })} />
          <span class="dim">{shown.length} {shown.length === 1 ? 'spell' : 'spells'}</span>
        </div>
        {shown.length > 0 ? <SpellTable rows={shown} links sort={s.spellSort} onSort={(spellSort) => onChange({ spellSort })} /> : <p class="empty">No spells match these filters.</p>}
      </div>
    </>
  );
}

export function SpellPage({ slug }: { slug: string }) {
  const row = ROWS.find((r) => r.slug === slug);
  if (!row) return <p class="empty">Spell not found.</p>;
  const buff = row.buff ? BUFFS.find((b) => b.slug === row.buff) : undefined;
  const note = buff && buffNotes[buff.spEffectId];
  const school = row.type.toLowerCase();
  const catalysts = weapons.filter((w) => (w.casts as string[]).includes(school));
  return (
    <div class="weapon-page buff-page">
      <a class="back" href="#/spells">← All spells</a>
      <h2>{row.name}</h2>
      {buff && (
        <div class="weapon-note">
          {note && <p>{note.summary}</p>}
          <dl class="facts">
            {note?.location && <div><dt>Location</dt><dd>{note.location}</dd></div>}
            <div><dt>Buff</dt><dd><a href={`#/buff/${buff.slug}`}>Effects and examples →</a></dd></div>
          </dl>
        </div>
      )}
      <section class="page-section">
        <h3>Stats</h3>
        <SpellTable rows={[row]} links={false} />
      </section>
      {catalysts.length > 0 && (
        <section class="page-section">
          <h3>Cast with</h3>
          <p class="note">{catalysts.map((w, i) => <Fragment key={w.slug}>{i > 0 && ', '}<a href={`#/weapon/${w.slug}`}>{w.name}</a></Fragment>)}</p>
        </section>
      )}
    </div>
  );
}
