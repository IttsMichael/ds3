import { useEffect, useRef, useState } from 'preact/hooks';
import type { ScalingStat } from '../calc/types';
import { Icon, type IconName } from '../icons';
import { CHAIN_LABELS, pluralType } from './labels';
import { nextSort, type Group, type Row, type Sort, type SortKey } from './tableModel';

interface Column {
  key: SortKey;
  label: string;
  title: string;
  /** Header shows this icon (with `title` as tooltip and accessible name) instead of the label. */
  icon?: IconName;
  cls: string;
  cell: (r: Row) => preact.ComponentChildren;
  /** Only in the detailed table (weapon page), not in the main list. */
  detail?: boolean;
}

/** Empty values show a dash (en dash), as a visible "none". */
const DASH = <span class="none" aria-label="none">–</span>;
const blank = (v: number | null | undefined) => (v ? v : DASH);

/** Best DPS, ~ for estimates; links to the explanation. */
function dpsCell(r: Row) {
  const d = r.dps;
  if (!d) return DASH;
  const value = Math.round(d.dps);
  const range = d.exact ? '' : ` (between ${Math.round(d.dpsMin)} and ${Math.round(d.dpsMax)})`;
  return (
    <a href="#/dps-info" title={`${CHAIN_LABELS[d.chain]}${range}. How DPS is calculated`}>
      {!d.exact && <span class="approx">~</span>}
      {value}
    </a>
  );
}

const req = (stat: 'str' | 'dex' | 'int' | 'fth', label: string): Column => ({
  key: `req.${stat}`,
  label,
  title: `${label} requirement`,
  cls: 'num req',
  cell: (r) => {
    const v = r.weapon.requirements[stat];
    return v ? <span class={r.unmet.has(stat) ? 'unmet' : undefined}>{v}</span> : DASH;
  },
});

const scale = (stat: ScalingStat, label: string): Column => ({
  key: `scale.${stat}`,
  label,
  title: `${label} scaling`,
  cls: 'grade',
  cell: (r) => {
    const s = r.scaling[stat];
    return s.grade ? <span title={s.value.toFixed(1)}>{s.grade}</span> : DASH;
  },
});

interface ColumnGroup {
  label: string;
  columns: Column[];
}

const ALL_COLUMN_GROUPS: ColumnGroup[] = [
  {
    label: 'Attack power',
    columns: [
      { key: 'ar.physical', label: 'Phy', title: 'Physical', icon: 'physical', cls: 'num', cell: (r) => blank(r.ar.perType.physical) },
      { key: 'ar.magic', label: 'Mag', title: 'Magic', icon: 'magic', cls: 'num', cell: (r) => blank(r.ar.perType.magic) },
      { key: 'ar.fire', label: 'Fir', title: 'Fire', icon: 'fire', cls: 'num', cell: (r) => blank(r.ar.perType.fire) },
      { key: 'ar.lightning', label: 'Lig', title: 'Lightning', icon: 'lightning', cls: 'num', cell: (r) => blank(r.ar.perType.lightning) },
      { key: 'ar.dark', label: 'Drk', title: 'Dark', icon: 'dark', cls: 'num', cell: (r) => blank(r.ar.perType.dark) },
      { key: 'ar.total', label: 'Total', title: 'Total attack power', cls: 'num total', cell: (r) => r.ar.total },
    ],
  },
  {
    label: 'Status effects',
    columns: [
      { key: 'bleed', label: 'Ble', title: 'Bleed buildup', icon: 'bleed', cls: 'num', cell: (r) => blank(r.status.bleed) },
      { key: 'poison', label: 'Poi', title: 'Poison buildup', icon: 'poison', cls: 'num', cell: (r) => blank(r.status.poison) },
      { key: 'frost', label: 'Fro', title: 'Frost buildup', icon: 'frost', cls: 'num', cell: (r) => blank(r.status.frost) },
    ],
  },
  {
    label: 'Scaling',
    columns: [scale('str', 'Str'), scale('dex', 'Dex'), scale('int', 'Int'), scale('fth', 'Fth'), scale('lck', 'Lck')],
  },
  {
    label: 'Requirements',
    columns: [req('str', 'Str'), req('dex', 'Dex'), req('int', 'Int'), req('fth', 'Fth')],
  },
  {
    label: '',
    columns: [
      { key: 'spellBuff', label: 'Buff', title: 'Spell buff (catalysts)', cls: 'num', cell: (r) => r.spellBuff ?? DASH, detail: true },
      { key: 'dps', label: 'DPS', title: 'Highest sustained DPS against the chosen enemy (~ = estimate)', cls: 'num dps', cell: dpsCell },
    ],
  },
];

/** Column layout for one table mode; the first column of each group gets a divider line. */
function layout(detailed: boolean) {
  const groups = ALL_COLUMN_GROUPS.map((g) => ({
    ...g,
    columns: g.columns
      .filter((c) => detailed || !c.detail)
      .map((c, i) => (i === 0 ? { ...c, cls: `${c.cls} gstart` } : c)),
  })).filter((g) => g.columns.length > 0);
  const columns = groups.flatMap((g) => g.columns);
  return { groups, columns, count: columns.length + 1 };
}

const MAIN = layout(false);
const DETAILED = layout(true);
type Layout = typeof MAIN;

interface WeaponTableProps {
  groups: Group[];
  sort: Sort | null;
  onSort: (sort: Sort) => void;
  /** Show the weapon class under the name (when rows are not grouped). */
  showType: boolean;
  /** Weapon page: first column shows only the infusion, no link, and all columns (status, spell buff). */
  singleWeapon?: boolean;
  /** Changes when sort or filters change: rendering restarts at the top. */
  resetKey?: string;
  /** Heading of the attack power columns (they show damage when the enemy applies to them). */
  attackLabel?: string;
}

/**
 * Rows are rendered in batches: a full table (1709 rows × 22 cells) takes
 * ~250 ms to lay out on every sort, a batch ~30 ms. More rows are added as
 * the user scrolls near the end.
 */
const BATCH = 150;

function SortHeader({ col, sort, onSort, children, rowSpan }: {
  col: { key: SortKey; title: string; cls: string };
  sort: Sort | null;
  onSort: (s: Sort) => void;
  children: preact.ComponentChildren;
  rowSpan?: number;
}) {
  const active = sort?.key === col.key;
  return (
    <th
      rowSpan={rowSpan}
      class={`${col.cls} sortable${active ? ' active' : ''}`}
      title={col.title}
      aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      <button type="button" onClick={() => onSort(nextSort(sort, col.key))}>
        {children}
        <span class="arrow">{active ? (sort!.dir === 'asc' ? '▲' : '▼') : ''}</span>
      </button>
    </th>
  );
}

function TableRow({ r, singleWeapon, showType, cols }: { r: Row; singleWeapon: boolean; showType: boolean; cols: Layout }) {
  return (
    <tr>
      <td class="name">
        {singleWeapon ? (
          <>
            {r.infusion === 'Normal' ? 'Uninfused' : r.infusion}
            <span class="level">+{r.level}</span>
          </>
        ) : (
          <a href={`#/weapon/${r.weapon.slug}`}>
            {r.weapon.name}
            {r.infusion !== 'Normal' && <span class="infusion">{r.infusion}</span>}
            <span class="level">+{r.level}</span>
          </a>
        )}
        {showType && <span class="type">{r.weapon.weaponType}</span>}
        {!singleWeapon && (
          <a class="plan-link" href={`#/build/equip/${r.weapon.id}.${r.infusion}.${r.level}`} title="Open the build planner with this weapon in R1">
            Plan
          </a>
        )}
      </td>
      {cols.columns.map((c) => (
        <td key={c.key} class={c.cls}>{c.cell(r)}</td>
      ))}
    </tr>
  );
}

/** Heading of the attack power group: menu AR, or damage against the chosen enemy. */
export function attackLabel(s: { enemyOnAR: boolean }): string {
  return s.enemyOnAR ? 'Damage per hit vs enemy' : 'Attack power';
}

export function WeaponTable({ groups, sort, onSort, showType, singleWeapon = false, resetKey = '', attackLabel = 'Attack power' }: WeaponTableProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(BATCH);
  const lastReset = useRef(resetKey);
  let shown = limit;
  if (lastReset.current !== resetKey) {
    lastReset.current = resetKey;
    shown = BATCH;
    if (limit !== BATCH) setLimit(BATCH);
    // back to the top of the table, if the page was scrolled past it
    if (wrap.current && wrap.current.getBoundingClientRect().top < 0) wrap.current.scrollIntoView({ block: 'start' });
  }
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  const cols = singleWeapon ? DETAILED : MAIN;

  useEffect(() => {
    if (shown >= total || !sentinel.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => entries[0].isIntersecting && setLimit((l) => l + BATCH),
      { rootMargin: '600px' }, // the page scrolls, so watch the window
    );
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [shown, total]);

  let budget = shown;
  const visible = groups
    .map((g) => {
      const rows = g.rows.slice(0, Math.max(0, budget));
      budget -= rows.length;
      return { ...g, shownRows: rows };
    })
    .filter((g) => g.shownRows.length > 0);

  return (
    <div class="table-wrap" ref={wrap}>
      <table class="weapon-table">
        {/* fixed column widths: the table keeps its size whatever the settings or sort */}
        <colgroup>
          <col class="name" />
          {cols.columns.map((c) => <col key={c.key} class={c.cls} />)}
        </colgroup>
        <thead>
          <tr class="col-groups">
            <SortHeader col={{ key: 'name', title: 'Weapon', cls: 'name' }} sort={sort} onSort={onSort} rowSpan={2}>
              {singleWeapon ? 'Infusion' : 'Weapon'}
            </SortHeader>
            {cols.groups.map((g, i) => (
              <th key={i} colSpan={g.columns.length} class="col-group gstart">
                {g.label && <span>{g.label === 'Attack power' ? attackLabel : g.label}</span>}
              </th>
            ))}
          </tr>
          <tr class="col-names">
            {cols.columns.map((c) => (
              <SortHeader key={c.key} col={c} sort={sort} onSort={onSort}>
                {c.icon ? <Icon name={c.icon} label={c.title} /> : c.label}
              </SortHeader>
            ))}
          </tr>
        </thead>
        {visible.map((g) => (
          <tbody key={g.type ?? 'all'}>
            {g.type && (
              <tr class="group-row">
                <th colSpan={cols.count}>
                  {pluralType(g.type)} <span class="count">{g.rows.length}</span>
                </th>
              </tr>
            )}
            {g.shownRows.map((r) => (
              <TableRow key={r.key} r={r} singleWeapon={singleWeapon} showType={showType} cols={cols} />
            ))}
          </tbody>
        ))}
      </table>
      {shown < total && (
        <div class="more" ref={sentinel}>
          Showing {shown} of {total}…
        </div>
      )}
    </div>
  );
}
