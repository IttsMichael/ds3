import { useEffect, useMemo, useState } from 'preact/hooks';
import { classes, lookupTables, ringInfo, weapons } from '../data';
import { DAMAGE_TYPES, calculateAR, effectiveStats, unmetRequirements } from '../calc/ar';
import { BUILD_STATS, classStats, ringStatBonus, soulLevel, withBonus, type Build, type BuildStats, type RingVersion, type WeaponSlot } from '../calc/build';
import type { Weapon } from '../calc/types';
import { Icon } from '../icons';
import { Select } from './Select';
import { decodeBuild, defaultBuild, encodeBuild } from './buildCode';
import { INFUSION_ORDER, REQ_STATS, weaponTypes } from './tableModel';
import type { Route } from './Router';

const DATA = { classes, weapons, rings: ringInfo };
const KEY = 'ds3-toolkit.build.v1';

const STAT_LABELS: Record<keyof BuildStats, string> = {
  vig: 'Vigor', att: 'Attunement', end: 'Endurance', vit: 'Vitality',
  str: 'Strength', dex: 'Dexterity', int: 'Intelligence', fth: 'Faith', lck: 'Luck',
};

const WEAPON_OPTIONS = weaponTypes(weapons).map((type) => ({
  group: type,
  options: weapons
    .filter((w) => w.weaponType === type)
    .sort((a, b) => a.sortId - b.sortId)
    .map((w) => ({ value: String(w.id), label: w.name })),
}));
const weaponById = new Map(weapons.map((w) => [w.id, w]));
const RING_OPTIONS = [...ringInfo].sort((a, b) => a.sortId - b.sortId).flatMap((r) => r.versions.map((v) => ({ value: String(v.id), label: v.name })));
const CLASS_OPTIONS = classes.map((c) => ({ value: c.name, label: c.name }));
const STAT_SHORT = { str: 'Str', dex: 'Dex', int: 'Int', fth: 'Fth' };
const TYPE_LABELS = { physical: 'Physical', magic: 'Magic', fire: 'Fire', lightning: 'Lightning', dark: 'Dark' };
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

  const filled = slots.filter((s) => s.slot);

  return (
    <div class="build-page">
      <div class="build-head">
        <h2>Build planner</h2>
        <div class="build-share">
          <input type="text" readOnly aria-label="Share link" value={shareUrl(code)} onFocus={(e) => (e.target as HTMLInputElement).select()} />
          <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
          <button type="button" onClick={() => setState({ build: defaultBuild(cls), invalid: false })}>Reset</button>
        </div>
        {invalid && <p class="build-notice">Parts of this link were invalid or from an older version and were reset.</p>}
      </div>

      <div class="build-grid">
        <section class="build-col build-character">
          <h3>Character</h3>
          <div class="build-row">
            <span class="build-label">Class</span>
            <div class="build-wide">
              <Select
                label="Class"
                value={cls.name}
                options={CLASS_OPTIONS}
                onChange={(name) => {
                  const next = classes.find((c) => c.name === name)!;
                  const nb = classStats(next);
                  // keep raised stats, but never below the new class's start
                  const s = { ...build.stats };
                  for (const k of BUILD_STATS) s[k] = Math.max(nb[k], s[k] === base[k] ? nb[k] : s[k]);
                  set({ className: next.name, stats: s });
                }}
              />
            </div>
          </div>
          <div class="build-row">
            <span class="build-label">Soul level</span>
            <strong class="stat-value">{soulLevel(cls, build.stats)}</strong>
          </div>
          {BUILD_STATS.map((k) => (
            <label key={k} class="build-row">
              <span class="build-label">{STAT_LABELS[k]}</span>
              <StatInput value={build.stats[k]} min={base[k]} onChange={(v) => set({ stats: { ...build.stats, [k]: v } })} />
              {bonus[k] ? <span class="bonus">+{bonus[k]} → {stats[k]}</span> : null}
            </label>
          ))}
        </section>

        <section class="build-col build-equipment">
          <h3>Weapons</h3>
          {(['right', 'left'] as const).map((hand) =>
            build[hand].map((slot, i) => (
              <WeaponPicker
                key={`${hand}${i}`}
                label={`${hand === 'right' ? 'R' : 'L'}${i + 1}`}
                name={`${hand === 'right' ? 'Right hand' : 'Left hand'} ${i + 1}`}
                slot={slot}
                onChange={(s) => set({ [hand]: build[hand].map((x, j) => (j === i ? s : x)) })}
              />
            )),
          )}
          <h3>Rings</h3>
          {build.rings.map((id, i) => (
            <div key={i} class="build-row">
              <span class="build-label">Ring {i + 1}</span>
              <div class="build-wide">
                <Select
                  label={`Ring ${i + 1}`}
                  value={id == null ? '' : String(id)}
                  options={RING_OPTIONS}
                  placeholder="—"
                  onChange={(v) => set({ rings: build.rings.map((x, j) => (j === i ? (v ? Number(v) : null) : x)) })}
                />
              </div>
            </div>
          ))}
          <div class="build-row">
            <span class="build-label">Weight</span>
            <span class="build-wide select-static">
              <strong>{weight.toFixed(1)}</strong>&nbsp;<span class="secondary">weapons and rings</span>
            </span>
          </div>
        </section>

        <section class="build-col build-results">
          <h3>Attack rating</h3>
          {filled.length === 0 ? (
            <p class="secondary">Pick a weapon to see its attack rating.</p>
          ) : (
            <>
              <div class="table-wrap build-table">
                <table class="weapon-table">
                  <colgroup>
                    <col class="name" />
                    {DAMAGE_TYPES.map((t) => <col key={t} />)}
                    <col class="total" />
                    <col class="total" />
                    {REQ_STATS.map((st) => <col key={st} />)}
                  </colgroup>
                  <thead>
                    <tr class="col-groups">
                      <th rowSpan={2} class="name">Weapon</th>
                      <th colSpan={6} class="col-group gstart">One-handed</th>
                      <th class="col-group gstart" title="Two-handed: STR × 1.5">2H</th>
                      <th colSpan={4} class="col-group gstart">Requirements</th>
                    </tr>
                    <tr class="col-names">
                      {DAMAGE_TYPES.map((t, i) => (
                        <th key={t} class={i === 0 ? 'gstart' : undefined}><Icon name={t} label={TYPE_LABELS[t]} /></th>
                      ))}
                      <th>Total</th>
                      <th class="gstart">Total</th>
                      {REQ_STATS.map((st, i) => <th key={st} class={i === 0 ? 'gstart' : undefined}>{STAT_SHORT[st]}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {filled.map(({ label, slot }) => {
                      const w = weaponById.get(slot!.weaponId)!;
                      const ar1 = calculateAR(w, slot!.infusion, stats, slot!.level, false, lookupTables);
                      const ar2 = calculateAR(w, slot!.infusion, stats, slot!.level, true, lookupTables);
                      const unmet1 = unmetRequirements(w, effectiveStats(w, stats, false));
                      const unmet2 = unmetRequirements(w, effectiveStats(w, stats, true));
                      return (
                        <tr key={label}>
                          <td class="name">
                            <a href={`#/weapon/${w.slug}`}>
                              {w.name}
                              {slot!.infusion !== 'Normal' && <span class="infusion">{slot!.infusion}</span>}
                              <span class="level">+{slot!.level}</span>
                            </a>
                            <span class="type">{label}</span>
                          </td>
                          {DAMAGE_TYPES.map((t, i) => (
                            <td key={t} class={i === 0 ? 'gstart' : undefined}>{ar1.perType[t] || <span class="none">–</span>}</td>
                          ))}
                          <td><span class={unmet1.length ? 'unmet' : undefined}>{ar1.total}</span></td>
                          <td class="gstart"><span class={unmet2.length ? 'unmet' : undefined}>{ar2.total}</span></td>
                          {REQ_STATS.map((st, i) => (
                            <td key={st} class={i === 0 ? 'gstart' : undefined}>
                              {w.requirements[st] ? <span class={unmet1.includes(st) ? 'unmet' : undefined}>{w.requirements[st]}</span> : <span class="none">–</span>}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p class="secondary ar-note">
                Requirements in red are not met one-handed (stats include ring bonuses). 2H: two-handed, STR × 1.5; red when a
                requirement is not met two-handed.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function WeaponPicker({ label, name, slot, onChange }: { label: string; name: string; slot: WeaponSlot | null; onChange: (s: WeaponSlot | null) => void }) {
  const weapon = slot ? weaponById.get(slot.weaponId)! : null;
  const infusions = useMemo(() => (weapon ? INFUSION_ORDER.filter((i) => weapon.infusions[i]) : []), [weapon]);
  return (
    <div class="build-row">
      <span class="build-label" title={name}>{label}</span>
      <div class="build-weapon">
        <Select
          label={`${name} weapon`}
          value={slot ? String(slot.weaponId) : ''}
          options={WEAPON_OPTIONS}
          placeholder="—"
          onChange={(v) => {
            const w = weaponById.get(Number(v));
            if (!w) return onChange(null);
            const infusion = slot && w.infusions[slot.infusion] ? slot.infusion : 'Normal' in w.infusions ? 'Normal' : Object.keys(w.infusions)[0];
            onChange({ weaponId: w.id, infusion, level: w.maxUpgrade });
          }}
        />
      </div>
      {slot && weapon && (
        <>
          <Select label={`${name} infusion`} value={slot.infusion} options={infusions.map((i) => ({ value: i, label: i }))} onChange={(infusion) => onChange({ ...slot, infusion })} />
          <Select
            label={`${name} upgrade`}
            value={String(slot.level)}
            options={Array.from({ length: weapon.maxUpgrade + 1 }, (_, i) => ({ value: String(i), label: `+${i}` }))}
            onChange={(v) => onChange({ ...slot, level: Number(v) })}
          />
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
