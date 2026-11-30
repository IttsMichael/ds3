import { useEffect, useRef, useState } from 'preact/hooks';
import { NO_DEFENSE, TYPICAL_ENEMY } from '../calc/defense';
import type { Enemy } from '../calc/types';

const DEFENSE_LABELS = ['Physical', 'Magic', 'Fire', 'Lightning', 'Dark'];
const ABSORPTION_LABELS = ['Standard', 'Slash', 'Strike', 'Thrust', 'Magic', 'Fire', 'Lightning', 'Dark'];
/** Rows shown before the search narrows the list (keeps the dialog fast). */
const MAX_ROWS = 80;

/** Absorption in percent shown to the user; the data stores the damage taken multiplier. */
const toAbsorption = (multiplier: number) => Math.round((1 - multiplier) * 1000) / 10;
const toMultiplier = (absorption: number) => Math.round((1 - absorption / 100) * 1000) / 1000;

/** Short summary of an enemy's values, for the list and the control bar. */
export function enemySummary(e: Enemy): string {
  const d = e.defense.map(Math.round);
  const defense = d.every((v) => v === d[0]) ? `Def ${d[0]}` : `Def ${d.join('/')}`;
  const absorbs = e.multiplier.some((m) => m !== 1);
  return absorbs ? `${defense}, absorbs` : defense;
}

interface EnemyPickerProps {
  enemies: Enemy[];
  current: Enemy;
  onPick: (enemy: Enemy) => void;
  onClose: () => void;
}

/** Modal: pick a boss or enemy (copies its defense), or set every value by hand. */
export function EnemyPicker({ enemies, current, onPick, onClose }: EnemyPickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [defense, setDefense] = useState(current.defense.map(Math.round));
  const [absorption, setAbsorption] = useState(current.multiplier.map(toAbsorption));

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const pick = (e: Enemy) => {
    onPick(e);
    onClose();
  };
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = enemies.filter((e) => words.every((w) => e.name.toLowerCase().includes(w)));
  const bosses = matches.filter((e) => e.boss);
  const others = matches.filter((e) => !e.boss);

  const row = (e: Enemy, i: number) => (
    <li key={`${e.name}-${i}`}>
      <button type="button" onClick={() => pick(e)}>
        <span>{e.name}</span>
        <span class="dim">{enemySummary(e)}</span>
      </button>
    </li>
  );

  return (
    <dialog ref={dialog} class="enemy-picker" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <div class="picker-head">
        <h2>Enemy defense</h2>
        <button type="button" class="back-btn" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <p class="dim">
        DPS is calculated against this target, and attack power too if "Affect attack power" is ticked. Picking an
        enemy copies its defense and absorption (NG, with its area scaling).
      </p>

      <div class="picker-quick">
        <button type="button" class="back-btn" onClick={() => pick(TYPICAL_ENEMY)}>
          Typical enemy (defense 110, no absorption)
        </button>
        <button type="button" class="back-btn" onClick={() => pick(NO_DEFENSE)}>No defense</button>
        <button type="button" class={`back-btn${advanced ? ' active' : ''}`} onClick={() => setAdvanced(!advanced)}>
          Advanced
        </button>
      </div>

      {advanced ? (
        <form
          class="picker-advanced"
          onSubmit={(e) => {
            e.preventDefault();
            pick({ name: 'Custom', defense, multiplier: absorption.map(toMultiplier) });
          }}
        >
          <h3>Defense</h3>
          <div class="fields">
            {DEFENSE_LABELS.map((label, i) => (
              <fieldset key={label} class="field">
                <legend>{label}</legend>
                <input
                  type="number"
                  min={0}
                  max={9999}
                  aria-label={`${label} defense`}
                  value={defense[i]}
                  onInput={(e) => {
                    const v = Number((e.target as HTMLInputElement).value);
                    setDefense(defense.map((d, j) => (j === i ? Math.max(0, v || 0) : d)));
                  }}
                />
              </fieldset>
            ))}
          </div>
          <h3>Absorption %</h3>
          <p class="dim">Negative values are weaknesses (e.g. -20 = 20% more damage).</p>
          <div class="fields">
            {ABSORPTION_LABELS.map((label, i) => (
              <fieldset key={label} class="field">
                <legend>{label}</legend>
                <input
                  type="number"
                  min={-100}
                  max={100}
                  step={0.1}
                  aria-label={`${label} absorption`}
                  value={absorption[i]}
                  onInput={(e) => {
                    const v = Number((e.target as HTMLInputElement).value);
                    setAbsorption(absorption.map((a, j) => (j === i ? Math.max(-100, Math.min(100, v || 0)) : a)));
                  }}
                />
              </fieldset>
            ))}
          </div>
          <button type="submit" class="back-btn">Use these values</button>
        </form>
      ) : (
        <>
          <input
            type="search"
            placeholder="Search, e.g. lothric knight, gael"
            aria-label="Search enemies"
            value={search}
            onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
            autoFocus
          />
          <div class="picker-list">
            {bosses.length > 0 && <h3>Bosses</h3>}
            <ul>{bosses.map(row)}</ul>
            {others.length > 0 && <h3>Enemies</h3>}
            <ul>{others.slice(0, MAX_ROWS).map(row)}</ul>
            {others.length > MAX_ROWS && (
              <p class="dim">{others.length - MAX_ROWS} more, type to narrow the list.</p>
            )}
            {matches.length === 0 && <p class="dim">No enemy found.</p>}
          </div>
        </>
      )}
    </dialog>
  );
}
