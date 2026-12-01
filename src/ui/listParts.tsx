/** Parts shared by the Buffs and Rings lists. */

interface Sort<K extends string> {
  key: K;
  dir: 'asc' | 'desc';
}

/** Sortable column header in the weapon table's style; plain header without onSort. */
export function SortHeader<K extends string>({ k, label, title, cls, sort, onSort, next }: {
  k: K;
  label: string;
  title?: string;
  cls: string;
  sort: Sort<K> | null;
  onSort?: (s: Sort<K>) => void;
  next: (current: Sort<K> | null, key: K) => Sort<K>;
}) {
  if (!onSort) return <th class={cls} title={title}>{label}</th>;
  const active = sort?.key === k;
  return (
    <th class={`${cls} sortable${active ? ' active' : ''}`} title={title} aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => onSort(next(sort, k))}>
        {label}
        <span class="arrow">{active ? (sort!.dir === 'asc' ? '▲' : '▼') : ''}</span>
      </button>
    </th>
  );
}

export /** Checkbox list with All / None, like the weapon page's sidebar. */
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

