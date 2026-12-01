import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { LookupTables, Stats, Weapon } from '../calc/types';
import { levelForWeapon } from '../calc/ar';
import { bestStats, bestStatsGoal, bestStatsWithBuffs, type BestStats } from '../calc/bestStats';
import { classes, weaponBuffs, weapons as allWeapons } from '../data';
import { INFUSION_ORDER } from './tableModel';
import { navigate } from './Router';
import type { BuildSettings, Settings } from './settings';

const STAT_KEYS: (keyof Stats)[] = ['str', 'dex', 'int', 'fth', 'lck'];

const POINTS_TIP =
  'Levels you can still put into Strength, Dexterity, Intelligence, Faith and Luck, on top of your class start. Vigor, Attunement, Endurance and Vitality are not counted.';

const catalysts = allWeapons.filter((w) => w.casts.length > 0);

const startingClass = (b: BuildSettings) => classes.find((c) => c.name === b.className) ?? classes[classes.length - 1];

/** Short message when the weapon's requirements cannot be met; hover shows the points needed. */
function TooLow({ build, needed, cell }: { build: BuildSettings; needed: number; cell?: number }) {
  const tip = `Needs ${needed - startingClass(build).soulLevel} points`;
  return cell ? <td colSpan={cell} class="too-low" title={tip}>Not enough points</td> : <span class="too-low" title={tip}>Not enough points</span>;
}

/** Best split for every infusion, highest value first (unreachable ones last). */
function bestPerInfusion(weapon: Weapon, s: Settings, tables: LookupTables): { infusion: string; result: BestStats }[] {
  const cls = startingClass(s.build);
  const level = levelForWeapon(weapon, s.level);
  const enemy = s.enemyOnAR ? s.enemy : undefined;
  const sl = cls.soulLevel + s.build.points;
  const rows = INFUSION_ORDER.filter((inf) => weapon.infusions[inf]).map((infusion) => ({
    infusion,
    result: s.buffs
      ? bestStatsWithBuffs(weapon, infusion, s.level, s.twoHanding, cls, sl, 0, tables, enemy, { consumables: true, spells: s.spellBuffs, buffs: weaponBuffs, catalysts })
      : bestStats(weapon, infusion, level, s.twoHanding, cls, sl, 0, tables, enemy),
  }));
  const value = (r: BestStats) => (r.ok ? r.value : -1);
  return rows.sort((x, y) => value(y.result) - value(x.result));
}

/** Highest-value infusion's stats, or null if no infusion is reachable at this level. */
function overallBest(rows: { result: BestStats }[]): Stats | null {
  let best: { stats: Stats; value: number } | null = null;
  for (const { result: r } of rows) if (r.ok && (!best || r.value > best.value)) best = r;
  return best?.stats ?? null;
}

function NumberField({ label, value, min, max, onChange, info }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; info?: string }) {
  return (
    <fieldset class={info ? 'field info-field' : 'field'}>
      <legend>
        {label}
        {info && <span class="info" tabIndex={0} role="img" aria-label={info} data-tip={info}>i</span>}
      </legend>
      <input
        aria-label={label}
        type="number"
        min={min}
        max={max}
        inputMode="numeric"
        value={value}
        onInput={(e) => {
          const v = parseInt((e.target as HTMLInputElement).value, 10);
          if (v >= min && v <= max) onChange(v);
        }}
      />
    </fieldset>
  );
}

/** Weapon buff toggles: resins and bundles, optionally buff spells. */
function BuffToggles({ settings: s, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  return (
    <div class="toggles buff-toggles">
      <label title="Add the best resin or bundle, on infusions that can take buffs">
        <input type="checkbox" checked={s.buffs} onChange={(e) => onChange({ buffs: (e.target as HTMLInputElement).checked })} />
        Weapon buffs
      </label>
      <label title="Also try buff spells (Crystal Magic Weapon, Lightning Blade …) cast from each catalyst; INT and FTH then count for the buff">
        <input type="checkbox" checked={s.spellBuffs} disabled={!s.buffs} onChange={(e) => onChange({ spellBuffs: (e.target as HTMLInputElement).checked })} />
        Include buff spells
      </label>
    </div>
  );
}

/** Chosen buff, e.g. "Gold Pine Bundle" or "Crystal Magic Weapon · Sorcerer's Staff". */
function buffLabel(r: BestStats): string {
  if (!r.ok || !r.buff) return '–';
  return r.buff.catalyst ? `${r.buff.buff.name} · ${r.buff.catalyst.name}` : r.buff.buff.name;
}

/** Starting class and free points for the five damage stats. */
function BuildForm({ build, onChange, children }: { build: BuildSettings; onChange: (b: BuildSettings) => void; children?: preact.ComponentChildren }) {
  const set = (patch: Partial<BuildSettings>) => onChange({ ...build, ...patch });
  return (
    <div class="build-form">
      <div class="fields">
        {children}
        <fieldset class="field class-field">
          <legend>Starting class</legend>
          <select aria-label="Starting class" value={build.className} onChange={(e) => set({ className: (e.target as HTMLSelectElement).value })}>
            {classes.map((c) => (
              <option key={c.name} value={c.name}>{c.name} (SL {c.soulLevel})</option>
            ))}
          </select>
        </fieldset>
        <NumberField label="Points left" info={POINTS_TIP} value={build.points} min={0} max={500} onChange={(points) => set({ points })} />
      </div>
    </div>
  );
}

/** Weapon page: best stats for every infusion, each one applicable. */
export function BestStatsSection({ weapon, tables, settings: s, onChange }: { weapon: Weapon; tables: LookupTables; settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const rows = useMemo(() => bestPerInfusion(weapon, s, tables), [weapon, tables, s.build, s.level, s.twoHanding, s.enemyOnAR, s.enemy, s.buffs, s.spellBuffs]);
  const spell = bestStatsGoal(weapon) === 'spellBuff';
  const buffs = !spell && s.buffs;
  const ref = useRef<HTMLElement>(null);
  // opened from the stat row at the top: bring the section into view if it is below the fold
  useEffect(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), []);
  return (
    <section id="best-stats" class="page-section best-stats fold-out" ref={ref}>
      <div class="fold-inner">
      <h3>Optimize stats</h3>
      <p class="note">
        Highest {spell ? 'spell buff' : s.enemyOnAR ? `damage against ${s.enemy.name}` : 'AR'} per infusion, with the upgrade{spell ? '' : ' and grip'} set above.
        {buffs && ' Includes the best weapon buff where the infusion can take one; Use applies the stats only.'}
      </p>
      <BuildForm build={s.build} onChange={(build) => onChange({ build })} />
      {!spell && <BuffToggles settings={s} onChange={onChange} />}
      <table class="ring-table best-table">
        <thead>
          <tr>
            <th class="name">Infusion</th>
            <th>Str</th><th>Dex</th><th>Int</th><th>Fth</th><th>Lck</th>
            <th>{spell ? 'Spell buff' : s.enemyOnAR ? 'Damage' : 'AR'}</th>
            {buffs && <th class="name">Buff</th>}
            <th title="Points left once every useful stat is at 99">Unused</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map(({ infusion, result: r }) => {
            const current = r.ok && STAT_KEYS.every((k) => r.stats[k] === s.stats[k]);
            return (
              <tr key={infusion} class={current ? 'current' : undefined}>
                <td class="name">{infusion === 'Normal' ? 'Uninfused' : infusion}</td>
                {r.ok ? (
                  <>
                    {STAT_KEYS.map((k) => <td key={k}>{r.stats[k]}</td>)}
                    <td>{r.value}</td>
                    {buffs && <td class="name">{buffLabel(r)}</td>}
                    <td>{r.unused || '–'}</td>
                    <td>
                      {current ? <span class="dim">In use</span> : (
                        <button type="button" class="back-btn" onClick={() => onChange({ stats: r.stats })}>Use</button>
                      )}
                    </td>
                  </>
                ) : (
                  <TooLow build={s.build} needed={r.soulLevelNeeded} cell={buffs ? 9 : 8} />
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </section>
  );
}

/** Rows shown before the search narrows the weapon list. */
const MAX_ROWS = 40;

/** Main page: pick weapon and level, apply the best stats and open the weapon. */
export function BestStatsDialog({ weapons, tables, settings: s, onChange, onClose }: { weapons: Weapon[]; tables: LookupTables; settings: Settings; onChange: (patch: Partial<Settings>) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState('');
  const [weapon, setWeapon] = useState<Weapon | null>(null);
  useEffect(() => dialog.current?.showModal(), []);

  const rows = useMemo(() => (weapon ? bestPerInfusion(weapon, s, tables) : []), [weapon, tables, s.build, s.level, s.twoHanding, s.enemyOnAR, s.enemy, s.buffs, s.spellBuffs]);
  const stats = overallBest(rows);
  const needed = Math.min(...rows.map(({ result: r }) => (r.ok ? Infinity : r.soulLevelNeeded)));
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = weapons.filter((w) => words.every((x) => w.name.toLowerCase().includes(x)));

  const go = () => {
    if (!weapon || !stats) return;
    onChange({ stats, bestStatsOpen: s.bestStatsOpen.includes(weapon.id) ? s.bestStatsOpen : [...s.bestStatsOpen, weapon.id] });
    dialog.current?.close();
    navigate(`weapon/${weapon.slug}`);
  };

  return (
    <dialog ref={dialog} class="enemy-picker best-dialog" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <div class="picker-head">
        <h2>Optimize stats</h2>
        <button type="button" class="back-btn" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <BuildForm build={s.build} onChange={(build) => onChange({ build })}>
        <fieldset class="field" title="Unique weapons (max +5) use half: +10 → +5">
          <legend>Upgrade</legend>
          <select aria-label="Upgrade level" value={s.level} onChange={(e) => onChange({ level: parseInt((e.target as HTMLSelectElement).value, 10) })}>
            {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>+{i}</option>)}
          </select>
        </fieldset>
      </BuildForm>
      <BuffToggles settings={s} onChange={onChange} />
      <input
        type="search"
        placeholder="Search weapon, e.g. claymore"
        aria-label="Search weapons"
        value={search}
        onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
        autoFocus
      />
      <ul class="picker-list">
        {matches.slice(0, MAX_ROWS).map((w) => (
          <li key={w.id}>
            <button type="button" class={w === weapon ? 'selected' : undefined} aria-pressed={w === weapon} onClick={() => setWeapon(w)}>
              <span>{w.name}</span>
              <span class="dim">{w.weaponType}</span>
            </button>
          </li>
        ))}
        {matches.length > MAX_ROWS && <li class="dim">{matches.length - MAX_ROWS} more, type to narrow the list.</li>}
        {matches.length === 0 && <li class="dim">No weapon found.</li>}
      </ul>
      <div class="best-dialog-foot">
        <button type="button" class="back-btn" disabled={!weapon || !stats} onClick={go}>
          {weapon ? `Apply and open ${weapon.name}` : 'Choose a weapon'}
        </button>
        {weapon && !stats && <TooLow build={s.build} needed={needed} />}
      </div>
    </dialog>
  );
}
