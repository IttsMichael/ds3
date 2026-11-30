import { useMemo, useState } from 'preact/hooks';
import { BestStatsDialog } from './BestStats';
import type { LookupTables, Weapon } from '../calc/types';
import { bestByForSort, buildRows, filterRows, groupRows, sortRows } from './tableModel';
import type { Settings } from './settings';
import { WeaponTable, attackLabel } from './WeaponTable';

interface CalculatorPageProps {
  weapons: Weapon[];
  tables: LookupTables;
  settings: Settings;
  allGroups: string[];
  onChange: (patch: Partial<Settings>) => void;
}

export function CalculatorPage({ weapons, tables, settings: s, allGroups, onChange }: CalculatorPageProps) {
  // Heavy part (AR and DPS for every weapon × infusion) only reruns when stats, level, grip or enemy change.
  const rows = useMemo(
    () => buildRows(weapons, { stats: s.stats, level: s.level, twoHanding: s.twoHanding, enemy: s.enemy, enemyOnAR: s.enemyOnAR }, tables),
    [weapons, tables, s.stats, s.level, s.twoHanding, s.enemy, s.enemyOnAR],
  );

  const groups = useMemo(() => {
    const filtered = filterRows(rows, {
      groups: new Set(s.groups ?? allGroups),
      infusions: new Set(s.infusions),
      effectiveOnly: s.effectiveOnly,
      buffableOnly: s.buffableOnly,
      bestOnly: s.bestOnly,
      bestBy: bestByForSort(s.sort),
      search: s.search,
    });
    return groupRows(sortRows(filtered, s.sort), s.showGroups);
  }, [rows, allGroups, s.groups, s.infusions, s.effectiveOnly, s.buffableOnly, s.bestOnly, s.search, s.sort, s.showGroups]);

  const count = groups.reduce((n, g) => n + g.rows.length, 0);
  const resetKey = JSON.stringify([s.sort, s.groups, s.infusions, s.effectiveOnly, s.buffableOnly, s.bestOnly, s.search, s.showGroups]);

  const [bestOpen, setBestOpen] = useState(false);
  return (
    <div class="calculator">
      <div class="toolbar">
        <input
          type="search"
          class="search"
          placeholder="Search, e.g. sharp uchi"
          value={s.search}
          onInput={(e) => onChange({ search: (e.target as HTMLInputElement).value })}
        />
        <span class="dim">{count} {count === 1 ? 'row' : 'rows'}</span>
        <button type="button" class="back-btn" onClick={() => setBestOpen(true)} title="Best stat split for one weapon at a soul level">
          Best stats…
        </button>
        {bestOpen && <BestStatsDialog weapons={weapons} tables={tables} settings={s} onChange={onChange} onClose={() => setBestOpen(false)} />}
      </div>
      {count > 0 ? (
        <WeaponTable groups={groups} sort={s.sort} onSort={(sort) => onChange({ sort })} showType={!s.showGroups} resetKey={resetKey} attackLabel={attackLabel(s)} />
      ) : (
        <p class="empty">No weapons match these filters.</p>
      )}
    </div>
  );
}
