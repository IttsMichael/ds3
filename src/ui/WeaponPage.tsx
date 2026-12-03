import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { AttackChain, ChainName, Weapon, LookupTables } from '../calc/types';
import { weaponNotes } from '../data';
import { DpsSection } from './DpsSection';
import { BestStatsSection } from './BestStats';
import { buildRows, groupRows, sortRows } from './tableModel';
import type { Settings } from './settings';
import { WeaponTable, attackLabel } from './WeaponTable';

interface WeaponPageProps {
  weapon: Weapon;
  tables: LookupTables;
  /** Attack chains of this weapon (empty: no DPS section). */
  chains: Partial<Record<ChainName, AttackChain>>;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
}

export function WeaponPage({ weapon, tables, chains, settings: s, onChange }: WeaponPageProps) {
  const groups = useMemo(() => {
    const rows = buildRows([weapon], { stats: s.stats, level: s.level, twoHanding: s.twoHanding, enemy: s.enemy, enemyOnAR: s.enemyOnAR }, tables);
    return groupRows(sortRows(rows, s.sort), false);
  }, [weapon, tables, s.stats, s.level, s.twoHanding, s.enemy, s.enemyOnAR, s.sort]);

  // the section is open on entry; scroll to it only when the user opens it later
  const entered = useRef<number | null>(null);
  useEffect(() => { entered.current = weapon.id; }, [weapon.id]);

  const r = weapon.requirements;
  const note = weaponNotes[weapon.id];
  return (
    <div class="weapon-page">
      <a class="back" href="#/">← All weapons</a>
      <h2>{weapon.name}</h2>
      {note && (
        <div class="weapon-note">
          <p>{note.summary}{note.wiki && <> <a href={note.wiki} target="_blank" rel="noopener noreferrer">More ↗</a></>}</p>
          <dl class="facts">
            <div><dt>Location</dt><dd>{note.location}</dd></div>
            {note.skill && <div><dt>Skill</dt><dd>{note.skill}: {note.skillEffect}</dd></div>}
            {note.upgrade && <div><dt>Upgrade</dt><dd>{note.upgrade}</dd></div>}
          </dl>
        </div>
      )}
      <dl class="facts">
        <div><dt>Class</dt><dd>{weapon.weaponType}{weapon.paired && ' (paired)'}</dd></div>
        <div><dt>Weight</dt><dd>{weapon.weight.toFixed(1)}</dd></div>
        <div><dt>Requirements</dt><dd>{r.str} / {r.dex} / {r.int} / {r.fth}</dd></div>
        <div><dt>Max upgrade</dt><dd>+{weapon.maxUpgrade}</dd></div>
        <div><dt>Buffable</dt><dd>{weapon.buffable ? 'Yes' : 'No'}</dd></div>
      </dl>
      {!s.bestStatsClosed.includes(weapon.id) && <BestStatsSection weapon={weapon} tables={tables} settings={s} onChange={onChange} scroll={entered.current === weapon.id} />}
      <section id="infusions" class="page-section">
        <h3>Infusions</h3>
        <WeaponTable groups={groups} sort={s.sort} onSort={(sort) => onChange({ sort })} showType={false} singleWeapon attackLabel={attackLabel(s)} />
      </section>
      <DpsSection weapon={weapon} chains={chains} stats={s.stats} level={s.level} enemy={s.enemy} tables={tables} />
    </div>
  );
}

