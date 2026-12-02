import { items, otherBuffs, spells, weaponBuffs } from '../data';
import { SPELL_TYPES, filterSpells, nextSpellSort, sortSpells, spellRows, type SpellSort, type SpellSortKey } from './spellModel';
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

const ROWS = spellRows(spells, items, new Map([...weaponBuffs, ...otherBuffs].map((b) => [b.name, b.slug])));

export function SpellListPage({ settings: s, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const shown = sortSpells(filterSpells(ROWS, { types: s.spellTypes, search: s.spellSearch }), s.spellSort);
  const sort = s.spellSort;
  const onSort = (spellSort: SpellSort) => onChange({ spellSort });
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
        {shown.length > 0 ? (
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
                {shown.map((r) => (
                  <tr key={r.slug}>
                    <td class="name">{r.buff ? <a href={`#/buff/${r.buff}`} title="Buff: see its effects">{r.name}</a> : r.name}</td>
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
        ) : (
          <p class="empty">No spells match these filters.</p>
        )}
      </div>
    </>
  );
}
