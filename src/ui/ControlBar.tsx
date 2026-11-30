import { useState } from 'preact/hooks';
import type { Enemy, Stats } from '../calc/types';
import { EnemyPicker, enemySummary } from './EnemyPicker';
import type { Settings } from './settings';

interface ControlBarProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  /** Weapon page: only stats, upgrade and grip (list filters do not apply). */
  compact?: boolean;
  /** Bosses and enemies for the enemy picker. */
  enemies: Enemy[];
  /** Shows the "Optimize stats" button next to the stats. */
  onOptimize?: () => void;
  /** Weapon page: the button toggles the best-stats section, shown pressed while open. */
  optimizeOpen?: boolean;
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
  { key: 'bestOnly', label: 'Best infusion only', hint: 'One row per weapon: highest DPS when sorted by DPS, otherwise highest total AR' },
  { key: 'showGroups', label: 'Group by class', hint: 'Sort inside each weapon class' },
];

function clampStat(value: number): number {
  return Math.max(1, Math.min(99, Math.round(value)));
}

/** Stats, upgrade level and main toggles, above the table. */
export function ControlBar({ settings, onChange, compact = false, enemies, onOptimize, optimizeOpen }: ControlBarProps) {
  const [picking, setPicking] = useState(false);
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
        {onOptimize && (
          <button
            type="button"
            class={`field-btn${optimizeOpen ? ' active' : ''}`}
            aria-expanded={optimizeOpen}
            onClick={onOptimize}
            title="Best stat split at your soul level"
          >
            Optimize stats
          </button>
        )}
      </div>
      <div class="defense">
        <fieldset class="field enemy-field" title="Target for DPS (and attack power, if ticked): click to choose an enemy or set values">
          <legend>Enemy</legend>
          <button type="button" onClick={() => setPicking(true)}>
            <span class="enemy-name">{settings.enemy.name}</span>
            <span class="dim">{enemySummary(settings.enemy)}</span>
          </button>
        </fieldset>
        <label class="enemy-ar" title="Attack power columns show the damage of one hit (100% motion value) against the enemy instead of the menu AR">
          <input
            type="checkbox"
            checked={settings.enemyOnAR}
            onChange={(e) => onChange({ enemyOnAR: (e.target as HTMLInputElement).checked })}
          />
          Affect attack power
        </label>
        {picking && (
          <EnemyPicker
            enemies={enemies}
            current={settings.enemy}
            onPick={(enemy) => onChange({ enemy })}
            onClose={() => setPicking(false)}
          />
        )}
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
