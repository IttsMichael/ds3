import { INFUSION_ORDER } from './tableModel';
import { pluralType } from './labels';
import { DEFAULT_SETTINGS, type Settings } from './settings';

interface SidebarProps {
  settings: Settings;
  allGroups: string[];
  onChange: (patch: Partial<Settings>) => void;
}

/** Parent groups for the weapon type list; types not listed fall under Melee. */
const PARENTS: { name: string; types: string[] | null }[] = [
  { name: 'Melee weapons', types: null },
  { name: 'Ranged weapons', types: ['Bow', 'Greatbow', 'Crossbow'] },
  { name: 'Catalysts', types: ['Staff', 'Flame', 'Talisman', 'Chime'] },
  { name: 'Other', types: ['Torch'] },
];

function parentGroups(allGroups: string[]): { name: string; types: string[] }[] {
  const listed = new Set(PARENTS.flatMap((p) => p.types ?? []));
  return PARENTS.map((p) => ({
    name: p.name,
    types: p.types ? p.types.filter((t) => allGroups.includes(t)) : allGroups.filter((t) => !listed.has(t)),
  })).filter((p) => p.types.length > 0);
}

// Long filter lists start collapsed on phones so the table is reachable.
const WIDE = typeof matchMedia === 'undefined' || matchMedia('(min-width: 901px)').matches;

/** Filters: infusions (icon list) and weapon types (grouped checkbox list). */
export function Sidebar({ settings, allGroups, onChange }: SidebarProps) {
  const groups = settings.groups ?? allGroups;
  const setGroups = (next: string[]) => onChange({ groups: next.length === allGroups.length ? null : next });
  const toggle = (list: string[], item: string) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  return (
    <aside class="sidebar">
      <details open={WIDE}>
        <summary>
          Infusion <span class="count">{settings.infusions.length}/{INFUSION_ORDER.length}</span>
        </summary>
        <div class="bulk">
          <button type="button" onClick={() => onChange({ infusions: [...INFUSION_ORDER] })}>All</button>
          <button type="button" onClick={() => onChange({ infusions: [] })}>None</button>
        </div>
        <div class="infusion-list">
          {INFUSION_ORDER.map((inf) => (
            <label key={inf}>
              <input
                type="checkbox"
                checked={settings.infusions.includes(inf)}
                onChange={() => onChange({ infusions: toggle(settings.infusions, inf) })}
              />
              {inf === 'Normal' ? 'Uninfused' : inf}
            </label>
          ))}
        </div>
      </details>

      <details open={WIDE}>
        <summary>
          Weapon type <span class="count">{groups.length}/{allGroups.length}</span>
        </summary>
        <div class="bulk">
          <button type="button" onClick={() => onChange({ groups: null })}>All</button>
          <button type="button" onClick={() => onChange({ groups: [] })}>None</button>
        </div>
        {parentGroups(allGroups).map((p) => {
          const on = p.types.filter((t) => groups.includes(t)).length;
          return (
            <div key={p.name} class="type-group">
              <label class="parent">
                <input
                  type="checkbox"
                  checked={on === p.types.length}
                  ref={(el) => {
                    if (el) el.indeterminate = on > 0 && on < p.types.length;
                  }}
                  onChange={() =>
                    setGroups(
                      on === p.types.length
                        ? groups.filter((g) => !p.types.includes(g))
                        : [...groups, ...p.types.filter((t) => !groups.includes(t))],
                    )
                  }
                />
                {p.name}
              </label>
              {p.types.map((t) => (
                <label key={t} class="child">
                  <input type="checkbox" checked={groups.includes(t)} onChange={() => setGroups(toggle(groups, t))} />
                  {pluralType(t)}
                </label>
              ))}
            </div>
          );
        })}
      </details>

      <button type="button" class="reset" onClick={() => onChange(DEFAULT_SETTINGS)}>
        Reset all
      </button>
    </aside>
  );
}
