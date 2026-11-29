import type { Stats } from '../calc/types';
import { INFUSION_ORDER } from './tableModel';
import { DEFAULT_SETTINGS, type Settings } from './settings';

interface SidebarProps {
  settings: Settings;
  allGroups: string[];
  onChange: (patch: Partial<Settings>) => void;
  /** Only stats, upgrade and grip (weapon page: list filters do not apply). */
  compact?: boolean;
}

const STATS: { key: keyof Stats; label: string }[] = [
  { key: 'str', label: 'STR' },
  { key: 'dex', label: 'DEX' },
  { key: 'int', label: 'INT' },
  { key: 'fth', label: 'FTH' },
  { key: 'lck', label: 'LCK' },
];

const OPTIONS: { key: 'twoHanding' | 'effectiveOnly' | 'buffableOnly' | 'bestOnly' | 'showGroups'; label: string; hint: string }[] = [
  { key: 'twoHanding', label: 'Two-handed', hint: 'STR × 1.5 (not for paired weapons, fists, claws)' },
  { key: 'effectiveOnly', label: 'Requirements met', hint: 'Hide weapons you cannot wield properly' },
  { key: 'buffableOnly', label: 'Buffable only', hint: 'Can take resins and buff spells' },
  { key: 'bestOnly', label: 'Best infusion only', hint: 'One row per weapon: highest total AR' },
  { key: 'showGroups', label: 'Group by class', hint: 'Sort inside each weapon class' },
];

// Long filter lists start collapsed on phones so the table is reachable.
const WIDE = typeof matchMedia === 'undefined' || matchMedia('(min-width: 901px)').matches;

function clampStat(value: number): number {
  return Math.max(1, Math.min(99, Math.round(value)));
}

export function Sidebar({ settings, allGroups, onChange, compact = false }: SidebarProps) {
  const groups = settings.groups ?? allGroups;
  const toggle = (list: string[], item: string) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  return (
    <aside class="sidebar">
      <section>
        <h2>Stats</h2>
        <div class="stat-grid">
          {STATS.map(({ key, label }) => (
            <label key={key}>
              <span>{label}</span>
              <input
                type="number"
                min={1}
                max={99}
                inputMode="numeric"
                value={settings.stats[key]}
                onInput={(e) => {
                  // live update while typing, only for complete valid values
                  const v = parseInt((e.target as HTMLInputElement).value, 10);
                  if (v >= 1 && v <= 99) onChange({ stats: { ...settings.stats, [key]: v } });
                }}
                onBlur={(e) => {
                  const input = e.target as HTMLInputElement;
                  const v = parseInt(input.value, 10);
                  const value = Number.isNaN(v) ? settings.stats[key] : clampStat(v);
                  input.value = String(value);
                  if (value !== settings.stats[key]) onChange({ stats: { ...settings.stats, [key]: value } });
                }}
              />
            </label>
          ))}
        </div>
      </section>

      <section>
        <h2>Upgrade</h2>
        <select
          value={settings.level}
          onChange={(e) => onChange({ level: parseInt((e.target as HTMLSelectElement).value, 10) })}
        >
          {Array.from({ length: 11 }, (_, i) => (
            <option key={i} value={i}>+{i}</option>
          ))}
        </select>
        <p class="hint">Unique weapons (max +5) use half: +10 → +5.</p>
      </section>

      <section class="options">
        {(compact ? OPTIONS.slice(0, 1) : OPTIONS).map(({ key, label, hint }) => (
          <label key={key} title={hint}>
            <input
              type="checkbox"
              checked={settings[key]}
              onChange={(e) => onChange({ [key]: (e.target as HTMLInputElement).checked })}
            />
            {label}
          </label>
        ))}
      </section>

      {!compact && <>
      <details open={WIDE}>
        <summary>
          Weapon classes <span class="count">{groups.length}/{allGroups.length}</span>
        </summary>
        <div class="bulk">
          <button type="button" onClick={() => onChange({ groups: null })}>All</button>
          <button type="button" onClick={() => onChange({ groups: [] })}>None</button>
        </div>
        <div class="chips">
          {allGroups.map((g) => (
            <button
              key={g}
              type="button"
              class="chip"
              aria-pressed={groups.includes(g)}
              onClick={() => {
                const next = toggle(groups, g);
                onChange({ groups: next.length === allGroups.length ? null : next });
              }}
            >
              {g}
            </button>
          ))}
        </div>
      </details>

      <details open={WIDE}>
        <summary>
          Infusions <span class="count">{settings.infusions.length}/{INFUSION_ORDER.length}</span>
        </summary>
        <div class="bulk">
          <button type="button" onClick={() => onChange({ infusions: [...INFUSION_ORDER] })}>All</button>
          <button type="button" onClick={() => onChange({ infusions: [] })}>None</button>
          <button type="button" onClick={() => onChange({ infusions: ['Normal'] })}>Uninfused</button>
        </div>
        <div class="chips">
          {INFUSION_ORDER.map((inf) => (
            <button
              key={inf}
              type="button"
              class="chip"
              aria-pressed={settings.infusions.includes(inf)}
              onClick={() => onChange({ infusions: toggle(settings.infusions, inf) })}
            >
              {inf === 'Normal' ? 'Uninfused' : inf}
            </button>
          ))}
        </div>
      </details>

      <button type="button" class="reset" onClick={() => onChange(DEFAULT_SETTINGS)}>
        Reset all
      </button>
      </>}
    </aside>
  );
}
