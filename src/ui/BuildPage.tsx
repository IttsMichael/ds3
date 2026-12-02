import { useEffect, useMemo, useState } from 'preact/hooks';
import { classes, lookupTables, otherBuffs, ringInfo, ringNotes, weaponBuffs, weapons } from '../data';
import { DAMAGE_TYPES, calculateAR, effectiveStats, unmetRequirements } from '../calc/ar';
import { BUILD_STATS, MAX_ITEMS, MAX_SPELLS, classStats, optimalClass, ringStatBonus, soulLevel, withBonus, type Build, type BuildStats, type RingVersion, type WeaponSlot } from '../calc/build';
import { calculateSpellBuff } from '../calc/spellBuff';
import { ringRows } from './ringModel';
import type { SpellKind, Weapon } from '../calc/types';
import { Icon } from '../icons';
import { Select } from './Select';
import { decodeBuild, defaultBuild, encodeBuild } from './buildCode';
import { INFUSION_ORDER, REQ_STATS, weaponTypes } from './tableModel';
import type { Route } from './Router';

/** Buff spells and items we have data for (Buffs page): the only choices in the spell and item slots. */
export const SPELLS = [
  ...weaponBuffs.filter((b) => b.kind !== 'consumable').map((b) => ({ id: b.spEffectId, name: b.name, kind: b.kind, fp: b.fpCost, duration: b.duration })),
  ...otherBuffs.filter((b) => b.kind !== 'item' && b.kind !== 'weapon art').map((b) => ({ id: b.spEffectId, name: b.name, kind: b.kind, fp: b.fpCost, duration: b.duration })),
].sort((a, b) => a.name.localeCompare(b.name));
export const ITEMS = [
  ...weaponBuffs.filter((b) => b.kind === 'consumable').map((b) => ({ id: b.spEffectId, name: b.name, duration: b.duration })),
  ...otherBuffs.filter((b) => b.kind === 'item').map((b) => ({ id: b.spEffectId, name: b.name, duration: b.duration })),
].sort((a, b) => a.name.localeCompare(b.name));
const DATA = { classes, weapons, rings: ringInfo, spellIds: new Set(SPELLS.map((s) => s.id)), itemIds: new Set(ITEMS.map((i) => i.id)) };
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
const TYPE_LABELS = { physical: 'Physical', magic: 'Magic', fire: 'Fire', lightning: 'Lightning', dark: 'Dark' };
const ringById = new Map<number, RingVersion>(ringInfo.flatMap((r) => r.versions.map((v) => [v.id, v] as [number, RingVersion])));
/** Short effect text per ring version, as on the Rings page. */
const ringEffect = new Map(ringRows(ringInfo, ringNotes).map((r) => [r.version.id, r.effect]));
const spellById = new Map(SPELLS.map((x) => [x.id, x]));
const itemById = new Map(ITEMS.map((x) => [x.id, x]));
const SPELL_OPTIONS = SPELLS.map((x) => ({ value: String(x.id), label: x.name }));
const ITEM_OPTIONS = ITEMS.map((x) => ({ value: String(x.id), label: x.name }));
const GENDER_OPTIONS = [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }];
const seconds = (d: number) => (d > 0 ? `${d} s` : '–');
/** Values the planner can't show yet: their formulas or data are not extracted. */
const NO_DATA_STATS = ['HP', 'FP', 'Stamina', 'Equip load', 'Poise', 'Item discovery', 'Attunement slots', 'Stamina regen'];
const DEFENSE_ROWS = ['Physical', 'VS Strike', 'VS Slash', 'VS Thrust', 'Magic', 'Fire', 'Lightning', 'Dark'];
const RESIST_ROWS = ['Bleed', 'Poison', 'Frost', 'Curse'];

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
            <div class="build-wide build-pair">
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
              <button
                type="button"
                class="build-btn"
                title="Starting class with the lowest soul level for these stats"
                onClick={() => {
                  const best = optimalClass(classes, build.stats);
                  set({ className: best.cls.name, stats: best.stats });
                }}
              >
                Optimal class
              </button>
            </div>
          </div>
          <div class="build-row">
            <span class="build-label">Gender</span>
            <div class="build-wide">
              <Select label="Gender" value={build.gender} options={GENDER_OPTIONS} onChange={(g) => set({ gender: g as Build['gender'] })} />
            </div>
          </div>
          <div class="build-row">
            <span class="build-label">Soul level</span>
            <strong class="stat-value">{soulLevel(cls, build.stats)}</strong>
          </div>

          <div class="attr-row attr-head" aria-hidden="true">
            <span>Attribute</span><span>Start</span><span>Current</span><span>Rings</span><span>Total</span>
          </div>
          {BUILD_STATS.map((k) => (
            <div key={k} class="attr-row">
              <span class="build-label">{STAT_LABELS[k]}</span>
              <span class="num secondary">{base[k]}</span>
              <span class="stepper">
                <button type="button" aria-label={`Lower ${STAT_LABELS[k]}`} disabled={build.stats[k] <= base[k]} onClick={() => set({ stats: { ...build.stats, [k]: build.stats[k] - 1 } })}>−</button>
                <StatInput label={STAT_LABELS[k]} value={build.stats[k]} min={base[k]} onChange={(v) => set({ stats: { ...build.stats, [k]: v } })} />
                <button type="button" aria-label={`Raise ${STAT_LABELS[k]}`} disabled={build.stats[k] >= 99} onClick={() => set({ stats: { ...build.stats, [k]: build.stats[k] + 1 } })}>+</button>
              </span>
              <span class="num bonus">{bonus[k] ? `+${bonus[k]}` : <span class="secondary">0</span>}</span>
              <strong class="num">{stats[k]}</strong>
            </div>
          ))}

          <label class="build-row">
            <span class="build-label">Hollowing</span>
            <StatInput label="Hollowing" value={build.hollowing} min={0} onChange={(v) => set({ hollowing: v })} />
            <span class="secondary">no effect yet</span>
          </label>
          <div class="build-row">
            <span class="build-label">Next level</span>
            <span class="stat-value secondary">–</span>
            <span class="secondary">souls</span>
          </div>
          <div class="build-row">
            <span class="build-label">Souls spent</span>
            <span class="stat-value secondary">–</span>
            <span class="secondary">at least</span>
          </div>
          <div class="build-row">
            <span class="build-label">Covenant</span>
            <div class="build-wide"><Select label="Covenant" value="" options={[]} placeholder="No covenant" onChange={() => {}} /></div>
          </div>

          <h3>Spells</h3>
          <div class="list-head" aria-hidden="true"><span /><span>FP</span><span>Length</span><span>Buff</span></div>
          {[...build.spells, ...(build.spells.length < MAX_SPELLS ? [null] : [])].map((id, i) => {
            const spell = id == null ? null : spellById.get(id)!;
            const catalysts = spell ? slots.flatMap(({ slot }) => (slot && weaponById.get(slot.weaponId)!.casts.includes(spell.kind as SpellKind) ? [slot] : [])) : [];
            const buff = Math.max(-1, ...catalysts.map((c) => calculateSpellBuff(weaponById.get(c.weaponId)!, c.infusion, stats, c.level, lookupTables) ?? -1));
            return (
              <div key={id == null ? 'new' : `${id}-${i}`} class="list-row">
                <Select
                  label={`Spell ${i + 1}`}
                  value={id == null ? '' : String(id)}
                  options={SPELL_OPTIONS}
                  placeholder="No spell"
                  onChange={(v) => set({ spells: v ? (id == null ? [...build.spells, Number(v)] : build.spells.map((x, j) => (j === i ? Number(v) : x))) : build.spells.filter((_, j) => j !== i) })}
                />
                <span class="num">{spell?.fp ?? '–'}</span>
                <span class="num">{spell ? seconds(spell.duration) : '–'}</span>
                <span class="num" title={spell ? 'Spell buff of the best equipped catalyst for this spell' : undefined}>{buff >= 0 ? buff : '–'}</span>
              </div>
            );
          })}

          <h3>Ammunition</h3>
          {['Arrow 1', 'Arrow 2', 'Bolt 1', 'Bolt 2'].map((name) => (
            <div key={name} class="build-row">
              <span class="build-label">{name}</span>
              <div class="build-wide"><Select label={name} value="" options={[]} placeholder={name.startsWith('Arrow') ? 'No arrow' : 'No bolt'} onChange={() => {}} /></div>
            </div>
          ))}
        </section>

        <section class="build-col build-equipment">
          <h3>Armor</h3>
          {['Head', 'Chest', 'Hands', 'Legs'].map((part) => (
            <div key={part} class="build-row">
              <span class="build-label">{part}</span>
              <div class="build-wide"><Select label={part} value="" options={[]} placeholder="Naked" onChange={() => {}} /></div>
            </div>
          ))}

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
          <div class="build-row">
            <span class="build-label">Skill</span>
            <div class="build-wide build-checks" title="Weapon skills are not in the calculator yet">
              <label><input type="checkbox" disabled /> R1 skill</label>
              <label><input type="checkbox" disabled /> L1 skill</label>
            </div>
          </div>
          <div class="build-row">
            <span class="build-label">Grip</span>
            <div class="build-wide build-checks">
              <label><input type="checkbox" checked={build.twoHanded} onChange={(e) => set({ twoHanded: (e.target as HTMLInputElement).checked })} /> Two-handed</label>
            </div>
          </div>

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

          <h3>Effects</h3>
          {equippedRings.length === 0 ? (
            <p class="secondary">No ring effects.</p>
          ) : (
            <ul class="build-effects">
              {equippedRings.map((r) => (
                <li key={r.id}><span class="effect-name">{r.name}</span> {ringEffect.get(r.id)}</li>
              ))}
            </ul>
          )}
        </section>

        <section class="build-col build-stats">
          <h3>Stats</h3>
          {NO_DATA_STATS.slice(0, 4).map((n) => (
            <div key={n} class="kv-row"><span class="build-label">{n}</span><span class="num secondary">–</span></div>
          ))}
          <div class="kv-row">
            <span class="build-label">Weight</span>
            <span class="num"><strong>{weight.toFixed(1)}</strong> <span class="secondary">weapons and rings</span></span>
          </div>
          {NO_DATA_STATS.slice(4).map((n) => (
            <div key={n} class="kv-row"><span class="build-label">{n}</span><span class="num secondary">–</span></div>
          ))}
          <div class="build-checks" title="Conditions are not in the calculator yet">
            <label><input type="checkbox" disabled /> PvP</label>
            <label><input type="checkbox" disabled /> Low HP</label>
            <label><input type="checkbox" disabled /> Full HP</label>
          </div>

          <h3>Defense</h3>
          <MiniTable cols={['Defense', 'Absorption']} rows={DEFENSE_ROWS} />
          <MiniTable cols={['Resistance', 'Armor']} rows={RESIST_ROWS} />
          <button type="button" class="build-btn" disabled title="No armor data yet">Optimal armor</button>

          <h3>Items</h3>
          <div class="list-head items" aria-hidden="true"><span /><span>Length</span></div>
          {[...build.items, ...(build.items.length < MAX_ITEMS ? [null] : [])].map((id, i) => {
            const item = id == null ? null : itemById.get(id)!;
            return (
              <div key={id == null ? 'new' : `${id}-${i}`} class="list-row items">
                <Select
                  label={`Item ${i + 1}`}
                  value={id == null ? '' : String(id)}
                  options={ITEM_OPTIONS}
                  placeholder="No item"
                  onChange={(v) => set({ items: v ? (id == null ? [...build.items, Number(v)] : build.items.map((x, j) => (j === i ? Number(v) : x))) : build.items.filter((_, j) => j !== i) })}
                />
                <span class="num">{item ? seconds(item.duration) : '–'}</span>
              </div>
            );
          })}
          <p class="secondary">– not in the extracted game data yet.</p>
        </section>

        <section class="build-col build-results">
          <h3>Attack rating</h3>
          {filled.length === 0 ? (
            <p class="secondary">Pick a weapon to see its attack rating.</p>
          ) : (
            <>
              <div class="ar-wrap">
                <table class="ar-table">
                  <colgroup>
                    <col />
                    {REQ_STATS.map((st) => <col key={st} class="c-req" />)}
                    <col class="c-grip" /><col class="c-total" /><col class="c-split" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th class="t-name" aria-hidden="true" />
                      <th colSpan={4} class="t-group">Required</th>
                      <th colSpan={3} class="t-group">Attack rating</th>
                    </tr>
                    <tr>
                      <th class="t-left t-name">Weapon</th>
                      {REQ_STATS.map((st, i) => <th key={st} class={i === 0 ? 't-num g-start' : 't-num'} title={`${STAT_LABELS[st]} needed`}>{st[0].toUpperCase() + st.slice(1)}</th>)}
                      <th class="t-left g-start">Grip</th>
                      <th class="t-num">Total</th>
                      <th class="t-left">By type</th>
                    </tr>
                  </thead>
                  {filled.map(({ label, slot }) => {
                    const w = weaponById.get(slot!.weaponId)!;
                    const unmet1 = unmetRequirements(w, effectiveStats(w, stats, build.twoHanded));
                    return (
                      <tbody key={label}>
                        <tr>
                          <td rowSpan={2} class="t-left t-name">
                            <a class="ar-name" href={`#/weapon/${w.slug}`} title={w.name}>{w.name}</a>
                            <span class="ar-sub">{label} · {slot!.infusion} +{slot!.level}</span>
                          </td>
                          {REQ_STATS.map((st, i) => (
                            <td key={st} rowSpan={2} class={i === 0 ? 't-num g-start' : 't-num'}>
                              {w.requirements[st] ? <span class={unmet1.includes(st) ? 'unmet' : undefined}>{w.requirements[st]}</span> : <span class="secondary">–</span>}
                            </td>
                          ))}
                          <ArCells weapon={w} slot={slot!} stats={stats} twoHanding={false} />
                        </tr>
                        <tr>
                          <ArCells weapon={w} slot={slot!} stats={stats} twoHanding={true} />
                        </tr>
                      </tbody>
                    );
                  })}
                </table>
              </div>
              <p class="secondary ar-note">
                Required: the weapon's stat requirements, red when your stats (with rings, {build.twoHanded ? 'two-handed' : 'one-handed'}) are below them.
                1H one-handed, 2H two-handed (STR × 1.5). A red total means a requirement is not met with that grip.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function ArCells({ weapon, slot, stats, twoHanding }: { weapon: Weapon; slot: WeaponSlot; stats: BuildStats; twoHanding: boolean }) {
  const ar = calculateAR(weapon, slot.infusion, stats, slot.level, twoHanding, lookupTables);
  const unmet = unmetRequirements(weapon, effectiveStats(weapon, stats, twoHanding)).length > 0;
  return (
    <>
      <td class="t-left g-start grip">{twoHanding ? '2H' : '1H'}</td>
      <td class="t-num"><strong class={unmet ? 'unmet' : undefined}>{ar.total}</strong></td>
      <td class="t-left">
        <span class="ar-split">
          {DAMAGE_TYPES.filter((t) => ar.perType[t] > 0).map((t) => (
            <span key={t}><Icon name={t} label={TYPE_LABELS[t]} />{ar.perType[t]}</span>
          ))}
        </span>
      </td>
    </>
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

/** Rows of values the planner has no data for yet. */
function MiniTable({ cols, rows }: { cols: string[]; rows: string[] }) {
  return (
    <div class="ar-wrap">
      <table class="ar-table mini-table">
        <thead>
          <tr><th class="t-left t-name" />{cols.map((c) => <th key={c} class="t-num">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r}><td class="t-left t-name">{r}</td>{cols.map((c) => <td key={c} class="t-num secondary">–</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Number input that only commits whole values in [min, 99]. */
function StatInput({ label, value, min, onChange }: { label: string; value: number; min: number; onChange: (v: number) => void }) {
  return (
    <input
      aria-label={label}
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
