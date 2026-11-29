import { useMemo } from 'preact/hooks';
import type { Weapon, LookupTables } from '../calc/types';
import { buildRows, groupRows, sortRows } from './tableModel';
import type { Settings } from './settings';
import { WeaponTable } from './WeaponTable';

interface WeaponPageProps {
  weapon: Weapon;
  tables: LookupTables;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
}

/** One weapon: key facts and every infusion with the current stats. */
export function WeaponPage({ weapon, tables, settings: s, onChange }: WeaponPageProps) {
  const groups = useMemo(() => {
    const rows = buildRows([weapon], { stats: s.stats, level: s.level, twoHanding: s.twoHanding }, tables);
    return groupRows(sortRows(rows, s.sort), false);
  }, [weapon, tables, s.stats, s.level, s.twoHanding, s.sort]);

  const r = weapon.requirements;
  return (
    <div class="weapon-page">
      <a class="back" href="#/">← All weapons</a>
      <h2>{weapon.name}</h2>
      <dl class="facts">
        <div><dt>Class</dt><dd>{weapon.weaponType}{weapon.paired && ' (paired)'}</dd></div>
        <div><dt>Weight</dt><dd>{weapon.weight.toFixed(1)}</dd></div>
        <div><dt>Requirements</dt><dd>{r.str} / {r.dex} / {r.int} / {r.fth}</dd></div>
        <div><dt>Max upgrade</dt><dd>+{weapon.maxUpgrade}</dd></div>
        <div><dt>Buffable</dt><dd>{weapon.buffable ? 'Yes' : 'No'}</dd></div>
      </dl>
      <WeaponTable groups={groups} sort={s.sort} onSort={(sort) => onChange({ sort })} showType={false} singleWeapon />
    </div>
  );
}
