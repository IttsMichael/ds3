import type { Stats } from '../calc/types';
import type { Settings } from './settings';

interface ControlBarProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  /** Weapon page: only stats, upgrade and grip (list filters do not apply). */
  compact?: boolean;
}

const STATS: { key: keyof Stats; label: string }[] = [
  { key: 'str', label: 'Strength' },
  { key: 'dex', label: 'Dexterity' },
  { key: 'int', label: 'Intelligence' },
  { key: 'fth', label: 'Faith' },
  { key: 'lck', label: 'Luck' },
];

type Toggle = 'twoHanding' | 'effectiveOnly' | 'buffableOnly' | 'bestOnly' | 'showGroups';

const TOGGLES: { key: Toggle; label: string; hint: string }[] = [
  { key: 'twoHanding', label: 'Two-handed', hint: 'STR × 1.5 (not for paired weapons, fists, claws)' },
  { key: 'effectiveOnly', label: 'Requirements met', hint: 'Hide weapons you cannot wield properly' },
  { key: 'buffableOnly', label: 'Buffable only', hint: 'Can take resins and buff spells' },
  { key: 'bestOnly', label: 'Best infusion only', hint: 'One row per weapon: highest total AR' },
  { key: 'showGroups', label: 'Group by class', hint: 'Sort inside each weapon class' },
];

function clampStat(value: number): number {
  return Math.max(1, Math.min(99, Math.round(value)));
}

/** Stats, upgrade level and main toggles, above the table. */
export function ControlBar({ settings, onChange, compact = false }: ControlBarProps) {
  return (
    <div class="control-bar">
      <div class="fields">
        {STATS.map(({ key, label }) => (
          <fieldset key={key} class="field">
            <legend>{label}</legend>
            <input
              aria-label={label}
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
          </fieldset>
        ))}
        <fieldset class="field" title="Unique weapons (max +5) use half: +10 → +5">
          <legend>Upgrade</legend>
          <select
            aria-label="Upgrade level"
            value={settings.level}
            onChange={(e) => onChange({ level: parseInt((e.target as HTMLSelectElement).value, 10) })}
          >
            {Array.from({ length: 11 }, (_, i) => (
              <option key={i} value={i}>+{i}</option>
            ))}
          </select>
        </fieldset>
      </div>
      <div class="toggles">
        {(compact ? TOGGLES.slice(0, 1) : TOGGLES).map(({ key, label, hint }) => (
          <label key={key} title={hint}>
            <input
              type="checkbox"
              checked={settings[key]}
              onChange={(e) => onChange({ [key]: (e.target as HTMLInputElement).checked })}
            />
            {label}
          </label>
        ))}
      </div>
    </div>
  );
}
