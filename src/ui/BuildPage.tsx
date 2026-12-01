import { useEffect, useMemo, useState } from 'preact/hooks';
import { classes, lookupTables, ringInfo, weapons } from '../data';
import { DAMAGE_TYPES, calculateAR, effectiveStats, unmetRequirements } from '../calc/ar';
import { BUILD_STATS, classStats, ringStatBonus, soulLevel, withBonus, type Build, type BuildStats, type RingVersion, type WeaponSlot } from '../calc/build';
import type { Weapon } from '../calc/types';
import { Icon } from '../icons';
import { decodeBuild, defaultBuild, encodeBuild } from './buildCode';
import { INFUSION_ORDER, REQ_STATS, weaponTypes } from './tableModel';
import type { Route } from './Router';

const DATA = { classes, weapons, rings: ringInfo };
const KEY = 'ds3-toolkit.build.v1';

const STAT_LABELS: Record<keyof BuildStats, string> = {
  vig: 'Vigor', att: 'Attunement', end: 'Endurance', vit: 'Vitality',
  str: 'Strength', dex: 'Dexterity', int: 'Intelligence', fth: 'Faith', lck: 'Luck',
};

const WEAPON_GROUPS = weaponTypes(weapons).map((type) => ({
  type,
  weapons: weapons.filter((w) => w.weaponType === type).sort((a, b) => a.sortId - b.sortId),
}));
const weaponById = new Map(weapons.map((w) => [w.id, w]));
const RINGS = [...ringInfo].sort((a, b) => a.sortId - b.sortId);
const ringById = new Map<number, RingVersion>(ringInfo.flatMap((r) => r.versions.map((v) => [v.id, v] as [number, RingVersion])));

/** From the link, else the last build in this browser, else a fresh Knight. */
function load(code: string | undefined): { build: Build; invalid: boolean } {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // storage blocked: start fresh
  }
  return decodeBuild(code ?? saved ?? '', DATA) ?? { build: defaultBuild(classes[0]), invalid: !!code };
}

function save(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // storage blocked: the link still holds the build
  }
}

const shareUrl = (code: string) => `${location.origin}${location.pathname}#/build/${code}`;

/** Build planner: class, stats, weapons and rings; the build lives in the URL. */
export function BuildPage({ route }: { route: Extract<Route, { page: 'build' }> }) {
  const [state, setState] = useState(() => load(route.code));
  // A pasted or opened link arrives as a new route object, even for the same code.
  useEffect(() => setState(load(route.code)), [route]);
  const { build, invalid } = state;
  const code = encodeBuild(build);
  useEffect(() => {
    save(code);
    // replaceState: no hashchange, no history entry per edit
    history.replaceState(null, '', `#/build/${code}`);
  }, [code]);

  const set = (patch: Partial<Build>) => setState((s) => ({ build: { ...s.build, ...patch }, invalid: s.invalid }));
  const cls = classes.find((c) => c.name === build.className) ?? classes[0];
  const base = classStats(cls);
  const equippedRings = build.rings.flatMap((id) => (id == null ? [] : [ringById.get(id)!]));
  const bonus = ringStatBonus(equippedRings);
  const stats = withBonus(build.stats, bonus);
  const slots = [
    ...build.right.map((s, i) => ({ label: `R${i + 1}`, slot: s })),
    ...build.left.map((s, i) => ({ label: `L${i + 1}`, slot: s })),
  ];
  const weight =
    slots.reduce((sum, { slot }) => sum + (slot ? weaponById.get(slot.weaponId)!.weight : 0), 0) +
    equippedRings.reduce((sum, r) => sum + r.weight, 0);

  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(shareUrl(code)).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  useEffect(() => setCopied(false), [code]);

  return (
    <div class="build-page">
      <h2>Build planner</h2>
      {invalid && <p class="build-notice">Parts of this link were invalid or from an older version and were reset.</p>}

      <div class="build-share">
        <input type="text" readOnly aria-label="Share link" value={shareUrl(code)} onFocus={(e) => (e.target as HTMLInputElement).select()} />
        <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
        <button type="button" onClick={() => setState({ build: defaultBuild(cls), invalid: false })}>Reset</button>
      </div>

      <div class="build-grid">
        <section class="build-col">
          <h3>Character</h3>
          <label class="build-row">
            <span>Class</span>
            <select
              value={cls.name}
              onChange={(e) => {
                const next = classes.find((c) => c.name === (e.target as HTMLSelectElement).value)!;
                const nb = classStats(next);
                // keep raised stats, but never below the new class's start
                const s = { ...build.stats };
                for (const k of BUILD_STATS) s[k] = Math.max(nb[k], s[k] === base[k] ? nb[k] : s[k]);
                set({ className: next.name, stats: s });
              }}
            >
              {classes.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </label>
          <p class="build-row"><span>Soul level</span><strong>{soulLevel(cls, build.stats)}</strong></p>
          {BUILD_STATS.map((k) => (
            <label key={k} class="build-row">
              <span>{STAT_LABELS[k]}</span>
              <StatInput value={build.stats[k]} min={base[k]} onChange={(v) => set({ stats: { ...build.stats, [k]: v } })} />
              <span class="dim bonus">{bonus[k] ? `+${bonus[k]} → ${stats[k]}` : ''}</span>
            </label>
          ))}
        </section>

        <section class="build-col">
          <h3>Weapons</h3>
          {(['right', 'left'] as const).map((hand) =>
            build[hand].map((slot, i) => (
              <WeaponPicker
                key={`${hand}${i}`}
                label={`${hand === 'right' ? 'R' : 'L'}${i + 1}`}
                slot={slot}
                onChange={(s) => set({ [hand]: build[hand].map((x, j) => (j === i ? s : x)) })}
              />
            )),
          )}
          <h3>Rings</h3>
          {build.rings.map((id, i) => (
            <label key={i} class="build-row">
              <span>Ring {i + 1}</span>
              <select
                value={id ?? ''}
                onChange={(e) => {
                  const v = (e.target as HTMLSelectElement).value;
                  set({ rings: build.rings.map((x, j) => (j === i ? (v ? Number(v) : null) : x)) });
                }}
              >
                <option value="">—</option>
                {RINGS.flatMap((r) => r.versions).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </label>
          ))}
          <p class="build-row"><span>Weight</span><strong>{weight.toFixed(1)}</strong><span class="dim">weapons and rings</span></p>
        </section>
      </div>

      <h3>Attack rating</h3>
      <p class="dim">With ring stat bonuses. Two-handed: STR × 1.5.</p>
      <div class="table-wrap">
        <table class="weapon-table build-table">
          <thead>
            <tr class="col-names">
              <th>Slot</th>
              <th class="name">Weapon</th>
              {REQ_STATS.map((s) => <th key={s}>{s.toUpperCase()}</th>)}
              <th>One-handed</th>
              <th>Two-handed</th>
            </tr>
          </thead>
          <tbody>
            {slots.filter((s) => s.slot).map(({ label, slot }) => {
              const w = weaponById.get(slot!.weaponId)!;
              const unmet1 = unmetRequirements(w, effectiveStats(w, stats, false));
              return (
                <tr key={label}>
                  <td>{label}</td>
                  <td class="name">
                    <a href={`#/weapon/${w.slug}`}>{w.name}</a>
                    {slot!.infusion !== 'Normal' && <span class="infusion">{slot!.infusion}</span>}
                    <span class="level">+{slot!.level}</span>
                  </td>
                  {REQ_STATS.map((s) => (
                    <td key={s}>
                      {w.requirements[s] ? <span class={unmet1.includes(s) ? 'unmet' : undefined}>{w.requirements[s]}</span> : <span class="none">–</span>}
                    </td>
                  ))}
                  <ArCell weapon={w} slot={slot!} stats={stats} twoHanding={false} />
                  <ArCell weapon={w} slot={slot!} stats={stats} twoHanding={true} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!slots.some((s) => s.slot) && <p class="empty">Pick a weapon to see its attack rating.</p>}
    </div>
  );
}

function ArCell({ weapon, slot, stats, twoHanding }: { weapon: Weapon; slot: WeaponSlot; stats: BuildStats; twoHanding: boolean }) {
  const ar = calculateAR(weapon, slot.infusion, stats, slot.level, twoHanding, lookupTables);
  const unmet = unmetRequirements(weapon, effectiveStats(weapon, stats, twoHanding)).length > 0;
  return (
    <td class="build-ar">
      <strong class={unmet ? 'unmet' : undefined}>{ar.total}</strong>
      <span class="parts">
        {DAMAGE_TYPES.filter((t) => ar.perType[t] > 0).map((t) => (
          <span key={t}><Icon name={t} label={t} />{ar.perType[t]}</span>
        ))}
      </span>
    </td>
  );
}

function WeaponPicker({ label, slot, onChange }: { label: string; slot: WeaponSlot | null; onChange: (s: WeaponSlot | null) => void }) {
  const weapon = slot ? weaponById.get(slot.weaponId)! : null;
  const infusions = useMemo(() => (weapon ? INFUSION_ORDER.filter((i) => weapon.infusions[i]) : []), [weapon]);
  return (
    <div class="build-row">
      <span>{label}</span>
      <select
        aria-label={`${label} weapon`}
        value={slot?.weaponId ?? ''}
        onChange={(e) => {
          const w = weaponById.get(Number((e.target as HTMLSelectElement).value));
          if (!w) return onChange(null);
          const infusion = slot && w.infusions[slot.infusion] ? slot.infusion : 'Normal' in w.infusions ? 'Normal' : Object.keys(w.infusions)[0];
          onChange({ weaponId: w.id, infusion, level: w.maxUpgrade });
        }}
      >
        <option value="">—</option>
        {WEAPON_GROUPS.map((g) => (
          <optgroup key={g.type} label={g.type}>
            {g.weapons.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </optgroup>
        ))}
      </select>
      {slot && weapon && (
        <>
          <select aria-label={`${label} infusion`} value={slot.infusion} disabled={infusions.length < 2} onChange={(e) => onChange({ ...slot, infusion: (e.target as HTMLSelectElement).value })}>
            {infusions.map((i) => <option key={i} value={i}>{i}</option>)}
          </select>
          <select aria-label={`${label} upgrade`} value={slot.level} onChange={(e) => onChange({ ...slot, level: Number((e.target as HTMLSelectElement).value) })}>
            {Array.from({ length: weapon.maxUpgrade + 1 }, (_, i) => <option key={i} value={i}>+{i}</option>)}
          </select>
        </>
      )}
    </div>
  );
}

/** Number input that only commits whole values in [min, 99]. */
function StatInput({ value, min, onChange }: { value: number; min: number; onChange: (v: number) => void }) {
  return (
    <input
      type="number"
      min={min}
      max={99}
      inputMode="numeric"
      value={value}
      onInput={(e) => {
        const v = parseInt((e.target as HTMLInputElement).value, 10);
        if (v >= min && v <= 99) onChange(v);
      }}
      onBlur={(e) => {
        const input = e.target as HTMLInputElement;
        const v = parseInt(input.value, 10);
        const clamped = Number.isNaN(v) ? value : Math.max(min, Math.min(99, v));
        input.value = String(clamped);
        if (clamped !== value) onChange(clamped);
      }}
    />
  );
}
