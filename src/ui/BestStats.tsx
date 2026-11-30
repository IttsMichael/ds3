import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { LookupTables, Stats, Weapon } from '../calc/types';
import { levelForWeapon } from '../calc/ar';
import { bestStats, bestStatsGoal, type BestStats } from '../calc/bestStats';
import { classes } from '../data';
import { INFUSION_ORDER } from './tableModel';
import { navigate } from './Router';
import type { BuildSettings, Settings } from './settings';

const STAT_KEYS: (keyof Stats)[] = ['str', 'dex', 'int', 'fth', 'lck'];

/** Best split for every infusion of a weapon, in the usual infusion order. */
function bestPerInfusion(weapon: Weapon, s: Settings, tables: LookupTables): { infusion: string; result: BestStats }[] {
  const cls = classes.find((c) => c.name === s.build.className) ?? classes[classes.length - 1];
  const level = levelForWeapon(weapon, s.level);
  return INFUSION_ORDER.filter((inf) => weapon.infusions[inf]).map((infusion) => ({
    infusion,
    result: bestStats(weapon, infusion, level, s.twoHanding, cls, s.build.soulLevel, s.build.spare, tables),
  }));
}

/** Highest-value infusion's stats, or null if no infusion is reachable at this level. */
function overallBest(rows: { result: BestStats }[]): Stats | null {
  let best: { stats: Stats; value: number } | null = null;
  for (const { result: r } of rows) if (r.ok && (!best || r.value > best.value)) best = r;
  return best?.stats ?? null;
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <fieldset class="field">
      <legend>{label}</legend>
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

/** Soul level, plus starting class and points kept for other stats under "Advanced". */
function BuildForm({ build, onChange }: { build: BuildSettings; onChange: (b: BuildSettings) => void }) {
  const set = (patch: Partial<BuildSettings>) => onChange({ ...build, ...patch });
  return (
    <div class="build-form">
      <div class="fields">
        <NumberField label="Soul level" value={build.soulLevel} min={1} max={802} onChange={(soulLevel) => set({ soulLevel })} />
      </div>
      <details class="build-advanced" open={build.className !== 'Deprived' || build.spare > 0}>
        <summary>Advanced</summary>
        <div class="fields">
          <fieldset class="field">
            <legend>Starting class</legend>
            <select aria-label="Starting class" value={build.className} onChange={(e) => set({ className: (e.target as HTMLSelectElement).value })}>
              {classes.map((c) => (
                <option key={c.name} value={c.name}>{c.name} (SL {c.soulLevel})</option>
              ))}
            </select>
          </fieldset>
          <NumberField label="Points for other stats" value={build.spare} min={0} max={801} onChange={(spare) => set({ spare })} />
        </div>
        <p class="dim">Points you put into Vigor, Attunement, Endurance or Vitality above the class start. Without these, every level goes into damage stats.</p>
      </details>
    </div>
  );
}

/** Weapon page: best stats for every infusion, each one applicable. */
export function BestStatsSection({ weapon, tables, settings: s, onChange }: { weapon: Weapon; tables: LookupTables; settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const rows = useMemo(() => bestPerInfusion(weapon, s, tables), [weapon, tables, s.build, s.level, s.twoHanding]);
  const spell = bestStatsGoal(weapon) === 'spellBuff';
  return (
    <section id="best-stats" class="page-section best-stats">
      <h3>Best stats</h3>
      <p class="note">
        Stat split with the highest {spell ? 'spell buff' : 'total attack rating'} for each infusion, at the upgrade level{spell ? '' : ' and grip'} set above.
        Requirements are always met.
      </p>
      <BuildForm build={s.build} onChange={(build) => onChange({ build })} />
      <table class="ring-table best-table">
        <thead>
          <tr>
            <th class="name">Infusion</th>
            <th>Str</th><th>Dex</th><th>Int</th><th>Fth</th><th>Lck</th>
            <th>{spell ? 'Spell buff' : 'AR'}</th>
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
                    <td>{r.unused || '–'}</td>
                    <td>
                      {current ? <span class="dim">In use</span> : (
                        <button type="button" class="back-btn" onClick={() => onChange({ stats: r.stats })}>Use</button>
                      )}
                    </td>
                  </>
                ) : (
                  <td colSpan={8} class="dim">Needs soul level {r.soulLevelNeeded}</td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Main page: pick weapon and level, apply the best stats and open the weapon. */
export function BestStatsDialog({ weapons, tables, settings: s, onChange, onClose }: { weapons: Weapon[]; tables: LookupTables; settings: Settings; onChange: (patch: Partial<Settings>) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  useEffect(() => dialog.current?.showModal(), []);

  const weapon = weapons.find((w) => w.name.toLowerCase() === name.trim().toLowerCase());
  const stats = useMemo(() => (weapon ? overallBest(bestPerInfusion(weapon, s, tables)) : null), [weapon, tables, s.build, s.level, s.twoHanding]);

  const go = (e: Event) => {
    e.preventDefault();
    if (!weapon || !stats) return;
    onChange({ stats, showBestStats: true });
    dialog.current?.close();
    navigate(`weapon/${weapon.slug}`);
  };

  return (
    <dialog ref={dialog} class="enemy-picker best-dialog" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <div class="picker-head">
        <h2>Best stats</h2>
        <button type="button" class="back-btn" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <p class="dim">Sets your stats to the best split for the weapon's strongest infusion and opens it. The stats stay when you go back to the list.</p>
      <form onSubmit={go}>
        <div class="fields">
          <fieldset class="field weapon-field">
            <legend>Weapon</legend>
            <input aria-label="Weapon" list="best-weapons" value={name} placeholder="Type a weapon name" onInput={(e) => setName((e.target as HTMLInputElement).value)} />
            <datalist id="best-weapons">
              {weapons.map((w) => <option key={w.id} value={w.name} />)}
            </datalist>
          </fieldset>
          <fieldset class="field" title="Unique weapons (max +5) use half: +10 → +5">
            <legend>Upgrade</legend>
            <select aria-label="Upgrade level" value={s.level} onChange={(e) => onChange({ level: parseInt((e.target as HTMLSelectElement).value, 10) })}>
              {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>+{i}</option>)}
            </select>
          </fieldset>
        </div>
        <BuildForm build={s.build} onChange={(build) => onChange({ build })} />
        {weapon && !stats && <p class="dim">This soul level is too low for {weapon.name}'s requirements.</p>}
        <button type="submit" class="back-btn" disabled={!weapon || !stats}>Apply and open weapon</button>
      </form>
    </dialog>
  );
}
