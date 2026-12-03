import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { enterNext } from './enterNext';
import { ammo, armor, classes, covenants, lookupTables, otherBuffs, ringInfo, ringNotes, weaponBuffs, weapons } from '../data';
import { DAMAGE_TYPES, calculateAR, effectiveStats, unmetRequirements } from '../calc/ar';
import { BUILD_STATS, MAX_ITEMS, attunementSlots, classStats, optimalClass, ringStatBonus, soulLevel, withBonus, type Build, type BuildStats, type RingVersion, type WeaponSlot } from '../calc/build';
import { softCaps } from '../calc/softCaps';
import { baseDefense, baseResist, combineArmor, maxFp, maxHp } from '../calc/player';
import { NO_CONDITIONS, absorptionWithRings, damageRates, maxHpRate, optimizeRings, ringDamage, ringSummary, takenRates, type RingConditions, type RingGoal, type RingScore } from '../calc/rings';
import { ringRows } from './ringModel';
import { Icon } from '../icons';
import { Select } from './Select';
import { ITEMS, ITEM_OPTIONS, LINK_DATA, SPELLS, SPELL_OPTIONS } from './planLists';
import { applyEquip, decodeBuild, defaultBuild, encodeBuild } from './buildCode';
import { INFUSION_ORDER, REQ_STATS, weaponTypes } from './tableModel';
import type { Route } from './Router';

const ARMOR_SLOTS = [['head', 'Head'], ['chest', 'Chest'], ['hands', 'Hands'], ['legs', 'Legs']] as const;
const ARMOR_OPTIONS = ARMOR_SLOTS.map(([slot]) =>
  armor.filter((a) => a.slot === slot).sort((a, b) => a.sortId - b.sortId).map((a) => ({ value: String(a.id), label: a.name })));
const armorById = new Map(armor.map((a) => [a.id, a]));
const ARROWS = ammo.filter((a) => a.kind !== 'bolt');
const BOLTS = ammo.filter((a) => a.kind === 'bolt');
const ammoById = new Map(ammo.map((a) => [a.id, a]));
const toOptions = (list: { id: number; name: string; sortId: number }[]) => [...list].sort((a, b) => a.sortId - b.sortId).map((x) => ({ value: String(x.id), label: x.name }));
const AMMO_SLOTS = [['Arrow 1', toOptions(ARROWS)], ['Arrow 2', toOptions(ARROWS)], ['Bolt 1', toOptions(BOLTS)], ['Bolt 2', toOptions(BOLTS)]] as const;
const COVENANT_OPTIONS = toOptions(covenants);
const DATA = { classes, weapons, rings: ringInfo, ...LINK_DATA };
const KEY = 'ds3-toolkit.build.v1';

export const STAT_LABELS: Record<keyof BuildStats, string> = {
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
const ringEffect = new Map(ringRows(ringInfo, ringNotes).map((r) => [r.version.id, r.effect]));
const spellById = new Map(SPELLS.map((x) => [x.id, x]));
const itemById = new Map(ITEMS.map((x) => [x.id, x]));
const RING_GOALS = [
  { value: 'damage', label: 'Highest damage' },
  { value: 'defense', label: 'Highest defense' },
];
const ALT_TIP = 'AR: best equipped weapon with these rings, for the grip set above. Damage taken: change from the rings alone (not armor), physical and the average of physical, magic, fire, lightning and dark; minus is less damage. HP: max HP with these rings.';
const takenText = (rate: number) => {
  const p = Math.round((rate - 1) * 1000) / 10;
  return p === 0 ? '±0%' : `${p < 0 ? '−' : '+'}${Math.abs(p)}%`;
};
const GENDER_OPTIONS = [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }];

const DASH = <span class="none" aria-label="none">–</span>;
const seconds = (d: number) => (d > 0 ? `${d} s` : DASH);

// Layout slots for values the planner has no data for yet (formulas or game data not extracted): they show a dash.
const OTHER_STATS = ['Item discovery', 'Stamina regen'];
const ITEM_ROWS = 5;
const DEFENSE_ROWS = [['physical', 'Physical'], ['strike', 'VS Strike'], ['slash', 'VS Slash'], ['thrust', 'VS Thrust'], ['magic', 'Magic'], ['fire', 'Fire'], ['lightning', 'Lightning'], ['dark', 'Dark']] as const;
const RESIST_ROWS = [['bleed', 'Bleed'], ['poison', 'Poison'], ['frost', 'Frost'], ['curse', 'Curse']] as const;
const graphs = lookupTables.calcCorrectGraph;
const DEFENSE_TIP = 'The status screen shows less defense while an armor slot is empty. Click for the measured values.';

/** From the link, else the last build in this browser, else a fresh Knight; `equip` puts a weapon in R1 (and maybe class and stats). */
function load(route: Extract<Route, { page: 'build' }>): { build: Build; invalid: boolean } {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // storage blocked: start fresh
  }
  const state = decodeBuild(route.code ?? saved ?? '', DATA) ?? { build: defaultBuild(classes[0]), invalid: !!route.code };
  if (route.equip == null) return state;
  const build = applyEquip(state.build, route.equip, DATA);
  return build ? { build, invalid: false } : { ...state, invalid: true };
}

function save(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // storage blocked: the link still holds the build
  }
}

const shareUrl = (code: string) => `${location.origin}${location.pathname}#/build/${code}`;

function Title({ children, count }: { children: preact.ComponentChildren; count?: string }) {
  return (
    <h3 class="plan-title">
      {children}
      {count && <span class="count">{count}</span>}
    </h3>
  );
}

/**
 * Change against the previous value, shown for ~2 s after it changes
 * (green up, red down). Keyed by slot by the caller, so a new weapon in the
 * same slot shows its difference too.
 */
function Delta({ value }: { value: number }) {
  const prev = useRef(value);
  const [d, setD] = useState<{ n: number; at: number } | null>(null);
  useEffect(() => {
    if (value === prev.current) return;
    setD({ n: value - prev.current, at: Date.now() });
    prev.current = value;
  }, [value]);
  useEffect(() => {
    if (!d) return;
    const t = setTimeout(() => setD(null), 2000);
    return () => clearTimeout(t);
  }, [d]);
  if (!d) return null;
  return (
    <span key={d.at} class={d.n > 0 ? 'delta up' : 'delta down'} aria-hidden="true">
      {d.n > 0 ? '+' : '−'}{Math.abs(d.n)}
    </span>
  );
}

export function BuildPage({ route }: { route: Extract<Route, { page: 'build' }> }) {
  const [state, setState] = useState(() => load(route));
  // A pasted or opened link arrives as a new route object, even for the same code.
  useEffect(() => setState(load(route)), [route]);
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
  const filled = slots.flatMap(({ label, slot }) => (slot ? [{ label, slot, weapon: weaponById.get(slot.weaponId)! }] : []));
  const pieces = build.armor.flatMap((id) => (id == null ? [] : [armorById.get(id)!]));
  const ammoWorn = build.ammo.flatMap((id) => (id == null ? [] : [ammoById.get(id)!]));
  const weight = [...filled.map((f) => f.weapon), ...equippedRings, ...pieces, ...ammoWorn].reduce((sum, x) => sum + x.weight, 0);
  const defense = baseDefense(graphs, stats);
  const worn = combineArmor(pieces);
  const resist = baseResist(graphs, stats);
  // HP, FP and poise shown are without ring effects; ring damage and damage taken are approximate (calc/rings.ts).
  const [conditions, setConditions] = useState<RingConditions>({ ...NO_CONDITIONS, fullHp: true });
  const ringWeight = equippedRings.reduce((sum, r) => sum + r.weight, 0);
  const rates = damageRates(equippedRings, conditions, weight);
  const taken = takenRates(equippedRings, conditions);
  const ratesChange = Object.values(rates).some((r) => r !== 1);
  const ringNote = (kinds: string[]) => (equippedRings.some((r) => r.effects.some((e) => kinds.includes(e.kind))) ? 'Ring effects not included' : undefined);

  const ars = filled.map((f) => ({
    ...f,
    oneHand: calculateAR(f.weapon, f.slot.infusion, stats, f.slot.level, false, lookupTables),
    twoHand: calculateAR(f.weapon, f.slot.infusion, stats, f.slot.level, true, lookupTables),
  }));
  type Alternative = { ids: (number | null)[]; names: string; damage: number; takenPhysical: number; taken: number; hp: number };
  const ringMenu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const menu = ringMenu.current;
      if (menu?.open && (e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.contains(e.target as Node))) menu.open = false;
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);
  const [alternatives, setAlternatives] = useState<Alternative[] | null>(null);
  // another build was opened: the list belongs to the old one
  useEffect(() => setAlternatives(null), [route]);
  const optimize = (goal: RingGoal) => {
    const score: RingScore = {
      damage: (rs, r) => filled
        .map((f) => ringDamage(calculateAR(f.weapon, f.slot.infusion, withBonus(build.stats, ringStatBonus(rs)), f.slot.level, build.twoHanded, lookupTables).perType, r))
        .reduce((best, d) => (d.total > best.total ? d : best)).perType,
      hp: (rs) => maxHp(graphs, build.stats.vig + (ringStatBonus(rs).vig ?? 0)) * maxHpRate(rs),
      conditions,
      // no armor: Flynn's Ring is judged on weapons and ammo only
      weight: weight - ringWeight - pieces.reduce((sum, p) => sum + p.weight, 0),
    };
    const alts = optimizeRings(goal, ringInfo, score).map((rs) => ({
      ids: [0, 1, 2, 3].map((i) => rs[i]?.id ?? null),
      names: rs.length ? rs.map((r) => r.name).join(' · ') : 'No ring helps',
      ...ringSummary(rs, score),
    }));
    setAlternatives(alts);
    set({ rings: alts[0].ids });
  };
  const bestAR = ars.length ? Math.max(...ars.map((a) => (build.twoHanded ? a.twoHand : a.oneHand).total)) : null;

  const caps = useMemo(() => {
    const out: Partial<Record<keyof BuildStats, Set<number>>> = {};
    for (const f of filled) {
      for (const [st, vs] of Object.entries(softCaps(f.weapon, f.slot.infusion, lookupTables))) {
        for (const v of vs) (out[st as keyof BuildStats] ??= new Set()).add(v);
      }
    }
    return out;
  }, [code]);

  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(shareUrl(code)).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  useEffect(() => setCopied(false), [code]);

  // Spell slots: every slot attunement gives; a spell using more than one greys out the next rows.
  const slotCount = attunementSlots(stats.att, equippedRings);
  type SpellRow = { kind: 'spell'; id: number; i: number } | { kind: 'taken'; by: string } | { kind: 'empty' };
  const spellRows: SpellRow[] = [];
  build.spells.forEach((id, i) => {
    const sp = spellById.get(id)!;
    spellRows.push({ kind: 'spell', id, i });
    for (let k = 1; k < sp.slots; k++) spellRows.push({ kind: 'taken', by: sp.name });
  });
  const usedSlots = spellRows.length;
  while (spellRows.length < slotCount) spellRows.push({ kind: 'empty' });

  const [itemRows, setItemRows] = useState(ITEM_ROWS);
  const itemCount = Math.max(itemRows, build.items.length);

  const setList = (key: 'spells' | 'items', list: number[], i: number, id: number | null, v: string) =>
    set({ [key]: v ? (id == null ? [...list, Number(v)] : list.map((x, j) => (j === i ? Number(v) : x))) : list.filter((_, j) => j !== i) });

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

      <dl class="plan-summary">
        <div><dt>Soul level</dt><dd>{soulLevel(cls, build.stats)}</dd></div>
        <div><dt>HP</dt><dd title={ringNote(['maxHp'])}>{maxHp(graphs, stats.vig)}</dd></div>
        <div><dt>FP</dt><dd>{maxFp(graphs, stats.att)}</dd></div>
        <div><dt>Stamina</dt><dd>{DASH}</dd></div>
        <div><dt>Equip load</dt><dd>{DASH}</dd></div>
        <div><dt>Weight</dt><dd>{weight.toFixed(1)}</dd></div>
        <div>
          <dt>Best AR <span class="unit">{build.twoHanded ? '2H' : '1H'}</span></dt>
          <dd>{bestAR ?? DASH}{bestAR != null && <Delta value={bestAR} />}</dd>
        </div>
      </dl>

      <div class="plan-layout">
        <section class="plan-col plan-char" aria-label="Character">
          <Title>Character</Title>
          <div class="plan-row">
            <span class="plan-label">Class</span>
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
              Optimal
            </button>
          </div>
          <div class="plan-row">
            <span class="plan-label">Gender</span>
            <Select label="Gender" value={build.gender} options={GENDER_OPTIONS} onChange={(g) => set({ gender: g as Build['gender'] })} />
          </div>
          <div class="plan-row">
            <span class="plan-label">Covenant</span>
            <Select
              label="Covenant"
              value={build.covenant == null ? '' : String(build.covenant)}
              options={COVENANT_OPTIONS}
              placeholder="No covenant"
              onChange={(v) => set({ covenant: v ? Number(v) : null })}
            />
          </div>

          <p class="plan-line">
            <span>Level <strong>{soulLevel(cls, build.stats)}</strong></span>
            <span>Souls spent {DASH}</span>
            <span>Next level {DASH}</span>
          </p>
          <table class="plan-table attr-table">
            <thead>
              <tr>
                <th class="t-left">Attribute</th>
                <th>Start</th>
                <th>Level</th>
                <th>Rings</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {BUILD_STATS.map((k) => {
                const c = caps[k] ? [...caps[k]!].sort((a, b) => a - b) : [];
                const atCap = c.includes(stats[k]);
                return (
                  <tr key={k}>
                    <td class="t-left plan-label">{STAT_LABELS[k]}</td>
                    <td class="dim">{base[k]}</td>
                    <td>
                      <StatInput
                        label={STAT_LABELS[k]}
                        value={build.stats[k]}
                        min={base[k]}
                        title={c.length ? `Soft caps of equipped weapons: ${c.join(', ')} (one-handed values)` : undefined}
                        onChange={(v) => set({ stats: { ...build.stats, [k]: v } })}
                      />
                    </td>
                    <td class={bonus[k] ? 'bonus' : 'dim'}>{bonus[k] ? `+${bonus[k]}` : 0}</td>
                    <td>
                      <span class={atCap ? 'at-cap' : undefined} title={atCap ? `On a soft cap (${stats[k]})` : undefined}>{stats[k]}</span>
                    </td>
                  </tr>
                );
              })}
              <tr>
                <td class="t-left plan-label">Hollowing</td>
                <td class="dim">0</td>
                <td><StatInput label="Hollowing" value={build.hollowing} min={0} onChange={(v) => set({ hollowing: v })} /></td>
                <td />
                <td>{DASH}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="plan-col plan-equip" aria-label="Equipment">
          <Title count={`${filled.length}/6`}>Weapons</Title>
          {(['right', 'left'] as const).map((hand) =>
            build[hand].map((slot, i) => (
              <WeaponPicker
                key={`${hand}${i}`}
                label={`${hand === 'right' ? 'R' : 'L'}${i + 1}`}
                name={`${hand === 'right' ? 'Right hand' : 'Left hand'} ${i + 1}`}
                slot={slot}
                stats={stats}
                twoHanded={build.twoHanded}
                onChange={(s) => set({ [hand]: build[hand].map((x, j) => (j === i ? s : x)) })}
              />
            )),
          )}
          <div class="plan-row checks">
            <span class="plan-label">Grip</span>
            <label><input type="checkbox" checked={build.twoHanded} onChange={(e) => set({ twoHanded: (e.target as HTMLInputElement).checked })} /> Two-handed</label>
            <label class="off" title="Weapon skills are not in the calculator yet"><input type="checkbox" disabled /> R1 skill</label>
            <label class="off" title="Weapon skills are not in the calculator yet"><input type="checkbox" disabled /> L1 skill</label>
          </div>

          <Title count={`${equippedRings.length}/4`}>Rings</Title>
          <div class="plan-row ring-opt">
            {filled.length === 0 ? (
              <button type="button" class="build-btn" disabled title="Equip a weapon first">Optimize rings</button>
            ) : (
              <details class="ring-menu" ref={ringMenu}>
                <summary class="build-btn" title="Replaces all four rings with base (NG) versions; uses Low HP and Full HP below">Optimize rings ▾</summary>
                <div class="ring-menu-list">
                  {RING_GOALS.map((g) => (
                    <button key={g.value} type="button" onClick={() => { ringMenu.current!.open = false; optimize(g.value as RingGoal); }}>{g.label}</button>
                  ))}
                </div>
              </details>
            )}
          </div>
          {alternatives && (
            <div class="ring-alts" role="group" aria-label="Ring alternatives">
              {alternatives.map((a) => {
                const current = a.ids.every((id, i) => id === build.rings[i]);
                return (
                  <button key={a.names} type="button" class={current ? 'ring-alt current' : 'ring-alt'} aria-pressed={current} onClick={() => set({ rings: a.ids })}>
                    <span>{a.names}</span>
                    <span class="dim" title={ALT_TIP}>
                      AR {Math.floor(a.damage)} · Damage taken {takenText(a.takenPhysical)} phys / {takenText(a.taken)} avg · HP {Math.floor(a.hp)}
                    </span>
                  </button>
                );
              })}
              <button type="button" class="remove-slot" aria-label="Hide alternatives" title="Hide alternatives" onClick={() => setAlternatives(null)}>×</button>
            </div>
          )}
          {build.rings.map((id, i) => (
            <div key={i} class="plan-row ring-row">
              <span class="plan-label slot-label">
                {i + 1}
                {id != null && <RemoveButton label={`Clear ring slot ${i + 1}`} onClick={() => set({ rings: build.rings.map((x, j) => (j === i ? null : x)) })} />}
              </span>
              <Select
                label={`Ring ${i + 1}`}
                value={id == null ? '' : String(id)}
                options={RING_OPTIONS}
                placeholder="No ring"
                onChange={(v) => set({ rings: build.rings.map((x, j) => (j === i ? (v ? Number(v) : null) : x)) })}
              />
              <span class="effect" title={id == null ? undefined : ringEffect.get(id)}>{id == null ? '' : ringEffect.get(id)}</span>
            </div>
          ))}

          <Title count={`${pieces.length}/4`}>Armor</Title>
          {ARMOR_SLOTS.map(([, part], i) => {
            const id = build.armor[i];
            const clear = () => set({ armor: build.armor.map((x, j) => (j === i ? null : x)) });
            return (
              <div key={part} class="plan-row">
                <span class="plan-label slot-label">{part}{id != null && <RemoveButton label={`Clear ${part}`} onClick={clear} />}</span>
                <Select
                  label={part}
                  value={id == null ? '' : String(id)}
                  options={ARMOR_OPTIONS[i]}
                  placeholder="Naked"
                  onChange={(v) => set({ armor: build.armor.map((x, j) => (j === i ? (v ? Number(v) : null) : x)) })}
                />
              </div>
            );
          })}

          <Title count={`${usedSlots}/${slotCount}`}>Spells</Title>
          {spellRows.length === 0 ? (
            <p class="plan-empty">No spell slots: Attunement 10 gives the first.</p>
          ) : (
            <div class="plan-row list-row list-head" aria-hidden="true"><span /><span /><span>FP</span><span>Slots</span><span>Requirements</span></div>
          )}
          {spellRows.map((row, n) => {
            // past the slots, or a spell whose slots run past them: it cannot be carried
            const over = n >= slotCount || (row.kind === 'spell' && n + spellById.get(row.id)!.slots > slotCount);
            const num = (remove?: () => void, what?: string) => (
              <span class={over ? 'plan-label slot-label unmet' : 'plan-label slot-label'} title={over ? 'Not enough attunement slots' : undefined}>
                {n + 1}
                {remove && <RemoveButton label={`Remove ${what}`} onClick={remove} />}
              </span>
            );
            if (row.kind === 'taken') {
              return (
                <div key={`taken-${n}`} class="plan-row list-row taken">
                  {num()}
                  <Select label={`Spell slot ${n + 1}`} value="taken" options={[{ value: 'taken', label: row.by }]} placeholder="" disabled title={`Also used by ${row.by} (takes more than one slot)`} onChange={() => {}} />
                  <span /><span /><span />
                </div>
              );
            }
            const id = row.kind === 'spell' ? row.id : null;
            const spell = id == null ? null : spellById.get(id)!;
            const lowInt = !!spell && stats.int < spell.int;
            const lowFth = !!spell && stats.fth < spell.fth;
            return (
              <div key={row.kind === 'spell' ? `${row.id}-${row.i}` : `empty-${n}`} class={lowInt || lowFth ? 'plan-row list-row cannot-cast' : 'plan-row list-row'}>
                {/* × only for a spell that no longer fits the slots (e.g. after lowering Attunement) */}
                {row.kind === 'spell' && over ? num(() => setList('spells', build.spells, row.i, row.id, ''), spell!.name) : num()}
                <Select label={`Spell slot ${n + 1}`} value={id == null ? '' : String(id)} options={SPELL_OPTIONS} placeholder="No spell" onChange={(v) => setList('spells', build.spells, row.kind === 'spell' ? row.i : -1, id, v)} />
                <span>{spell?.fp ?? DASH}</span>
                <span class={spell && over ? 'unmet' : undefined} title={spell && over ? 'Not enough attunement slots' : undefined}>{spell?.slots ?? DASH}</span>
                {spell && (spell.int || spell.fth) ? (
                  <span class="reqs" title={lowInt || lowFth ? 'Requirements; red: not met, the spell cannot be cast' : 'Requirements'}>
                    {spell.int > 0 && <span><span class="dim">Int</span> <span class={lowInt ? 'unmet' : undefined}>{spell.int}</span></span>}
                    {spell.fth > 0 && <span><span class="dim">Fth</span> <span class={lowFth ? 'unmet' : undefined}>{spell.fth}</span></span>}
                  </span>
                ) : (
                  <span>{DASH}</span>
                )}
              </div>
            );
          })}

          <Title count={`${build.items.length}/${MAX_ITEMS}`}>Items</Title>
          {Array.from({ length: itemCount }, (_, i) => {
            const id = build.items[i] ?? null;
            const item = id == null ? null : itemById.get(id)!;
            return (
              <div key={id == null ? `empty-${i}` : `${id}-${i}`} class="plan-row list-row">
                <span class="plan-label slot-label">
                  {i + 1}
                  <RemoveButton
                    label={item ? `Remove ${item.name} and its slot` : `Remove item slot ${i + 1}`}
                    onClick={() => {
                      if (id != null) setList('items', build.items, i, id, '');
                      setItemRows(itemCount - 1);
                    }}
                  />
                </span>
                <Select label={`Item ${i + 1}`} value={id == null ? '' : String(id)} options={ITEM_OPTIONS} placeholder="No item" onChange={(v) => setList('items', build.items, i, id, v)} />
                <span />
                <span>{item ? seconds(item.duration) : DASH}</span>
                <span />
              </div>
            );
          })}
          {itemCount < MAX_ITEMS && (
            <div class="plan-row">
              <span />
              <button type="button" class="add-slot" onClick={() => setItemRows(itemCount + 1)}>+ Add slot</button>
            </div>
          )}

          <Title>Ammunition</Title>
          {AMMO_SLOTS.map(([name, options], i) => {
            const id = build.ammo[i];
            const clear = () => set({ ammo: build.ammo.map((x, j) => (j === i ? null : x)) });
            return (
              <div key={name} class="plan-row">
                <span class="plan-label slot-label">{name}{id != null && <RemoveButton label={`Clear ${name}`} onClick={clear} />}</span>
                <Select
                  label={name}
                  value={id == null ? '' : String(id)}
                  options={options}
                  placeholder={name.startsWith('Bolt') ? 'No bolt' : 'No arrow'}
                  onChange={(v) => set({ ammo: build.ammo.map((x, j) => (j === i ? (v ? Number(v) : null) : x)) })}
                />
              </div>
            );
          })}
        </section>

        <aside class="plan-col plan-results" aria-label="Results">
          <Title count={ars.length ? String(ars.length) : undefined}>Attack rating</Title>
          {ars.length === 0 ? (
            <p class="plan-empty">Equip a weapon to see its attack rating.</p>
          ) : (
            <table class="plan-table ar-table">
              <colgroup><col class="c-grip" /><col /><col class="c-total" /></colgroup>
              {ars.map((a) => (
                <tbody key={a.label}>
                  <tr class="ar-head">
                    <td colSpan={3} class="t-left">
                      <a href={`#/weapon/${a.weapon.slug}`}>{a.weapon.name}</a>
                      <span class="sub">{a.label} · {a.slot.infusion === 'Normal' ? 'Uninfused' : a.slot.infusion} +{a.slot.level}</span>
                    </td>
                  </tr>
                  {([['1H', a.oneHand], ['2H', a.twoHand]] as const).map(([grip, ar]) => {
                    const unmet = unmetRequirements(a.weapon, effectiveStats(a.weapon, stats, grip === '2H')).length > 0;
                    return (
                      <tr key={grip}>
                        <td class="t-left dim">{grip}</td>
                        <td class="t-left">
                          <span class="ar-split">
                            {DAMAGE_TYPES.filter((t) => ar.perType[t] > 0).map((t) => (
                              <span key={t}><Icon name={t} label={TYPE_LABELS[t]} />{ar.perType[t]}</span>
                            ))}
                          </span>
                        </td>
                        <td class="total">
                          <Delta key={`${a.label}${grip}`} value={ar.total} />
                          <span class={unmet ? 'unmet' : undefined} title={unmet ? 'A requirement is not met with this grip' : undefined}>{ar.total}</span>
                        </td>
                      </tr>
                    );
                  })}
                  {ratesChange && (() => {
                    const d = ringDamage((build.twoHanded ? a.twoHand : a.oneHand).perType, rates);
                    return (
                      <tr class="ring-dmg" title="AR with ring damage effects (approximate), for the grip set above">
                        <td class="t-left dim">Rings</td>
                        <td class="t-left">
                          <span class="ar-split">
                            {DAMAGE_TYPES.filter((t) => d.perType[t] > 0).map((t) => (
                              <span key={t}><Icon name={t} label={TYPE_LABELS[t]} />{d.perType[t]}</span>
                            ))}
                          </span>
                        </td>
                        <td class="total">{d.total}</td>
                      </tr>
                    );
                  })()}
                </tbody>
              ))}
            </table>
          )}

          <Title>Stats</Title>
          <table class="plan-table kv-table">
            <tbody>
              <tr><td class="t-left plan-label">Equip load</td><td>{DASH}</td></tr>
              <tr><td class="t-left plan-label">Weight</td><td>{weight.toFixed(1)}</td></tr>
              <tr><td class="t-left plan-label">Poise</td><td title={ringNote(['poise'])}>{worn.poise.toFixed(2)} <span class="dim">armor</span></td></tr>
              <tr><td class="t-left plan-label">Attunement slots</td><td title="Slot table not yet checked in game">{slotCount}</td></tr>
              {OTHER_STATS.map((n) => (
                <tr key={n}><td class="t-left plan-label">{n}</td><td>{DASH}</td></tr>
              ))}
            </tbody>
          </table>
          <div class="plan-row checks">
            <label title="HP below 20%: Red and Blue Tearstone Rings"><input type="checkbox" checked={conditions.lowHp} onChange={(e) => setConditions({ ...conditions, lowHp: (e.target as HTMLInputElement).checked, fullHp: false })} /> Low HP</label>
            <label title="HP above 99%: Lloyd's Sword and Shield Rings"><input type="checkbox" checked={conditions.fullHp} onChange={(e) => setConditions({ ...conditions, fullHp: (e.target as HTMLInputElement).checked, lowHp: false })} /> Full HP</label>
          </div>

          <Title>Defense</Title>
          <p class="plan-note">
            Assumes all four armor pieces are worn.
            <a class="info tip-left" href="#/info/defense" data-tip={DEFENSE_TIP} aria-label={DEFENSE_TIP}>i</a>
          </p>
          <table class="plan-table kv-table">
            <thead><tr><th class="t-left" /><th>Defense</th><th>Absorption</th><th title="Armor and ring damage-taken effects combined (approximate)">With rings</th></tr></thead>
            <tbody>
              {DEFENSE_ROWS.map(([k, r]) => (
                <tr key={k}>
                  <td class="t-left plan-label">{r}</td><td>{defense[k]}</td><td>{worn.absorption[k].toFixed(1)}</td>
                  <td>{absorptionWithRings(worn.absorption[k], taken[k in taken ? (k as keyof typeof taken) : 'physical']).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <Title>Resistances</Title>
          <table class="plan-table kv-table">
            <thead><tr><th class="t-left" /><th>Resistance</th><th>Armor</th></tr></thead>
            <tbody>
              {RESIST_ROWS.map(([k, r]) => (
                <tr key={k}><td class="t-left plan-label">{r}</td><td>{resist[k] + worn.resist[k]}</td><td>{worn.resist[k]}</td></tr>
              ))}
            </tbody>
          </table>
          <button type="button" class="build-btn" disabled title="Not available yet">Optimal armor</button>
        </aside>
      </div>
    </div>
  );
}

function WeaponPicker({ label, name, slot, stats, twoHanded, onChange }: {
  label: string;
  name: string;
  slot: WeaponSlot | null;
  stats: BuildStats;
  twoHanded: boolean;
  onChange: (s: WeaponSlot | null) => void;
}) {
  const weapon = slot ? weaponById.get(slot.weaponId)! : null;
  const infusions = useMemo(() => (weapon ? INFUSION_ORDER.filter((i) => weapon.infusions[i]) : []), [weapon]);
  const unmet = weapon ? unmetRequirements(weapon, effectiveStats(weapon, stats, twoHanded)) : [];
  return (
    <div class="plan-row weapon-row">
      <span class="plan-label slot-label" title={name}>
        {label}
        {slot && <RemoveButton label={`Clear ${name}`} onClick={() => onChange(null)} />}
      </span>
      <Select
        label={`${name} weapon`}
        value={slot ? String(slot.weaponId) : ''}
        options={WEAPON_OPTIONS}
        placeholder="Bare Fists"
        onChange={(v) => {
          const w = weaponById.get(Number(v));
          if (!w) return onChange(null);
          const infusion = slot && w.infusions[slot.infusion] ? slot.infusion : 'Normal' in w.infusions ? 'Normal' : Object.keys(w.infusions)[0];
          onChange({ weaponId: w.id, infusion, level: w.maxUpgrade });
        }}
      />
      {slot && weapon ? (
        <>
          <Select label={`${name} infusion`} value={slot.infusion} options={infusions.map((i) => ({ value: i, label: i === 'Normal' ? 'Uninfused' : i }))} onChange={(infusion) => onChange({ ...slot, infusion })} />
          <Select
            label={`${name} upgrade`}
            value={String(slot.level)}
            options={Array.from({ length: weapon.maxUpgrade + 1 }, (_, i) => ({ value: String(i), label: `+${i}` }))}
            onChange={(v) => onChange({ ...slot, level: Number(v) })}
          />
          <span class="reqs" title={`Requirements${twoHanded ? ' (two-handed)' : ''}; red: not met`}>
            {REQ_STATS.filter((st) => weapon.requirements[st]).map((st) => (
              <span key={st}>
                <span class="dim">{st[0].toUpperCase() + st.slice(1)}</span> <span class={unmet.includes(st) ? 'unmet' : undefined}>{weapon.requirements[st]}</span>
              </span>
            ))}
          </span>
        </>
      ) : (
        <span class="span3" />
      )}
    </div>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" class="remove-slot" aria-label={label} title={label} onClick={onClick}>
      ×
    </button>
  );
}

export function StatInput({ label, value, min, title, onChange }: { label: string; value: number; min: number; title?: string; onChange: (v: number) => void }) {
  return (
    <input
      class="stat-input"
      aria-label={label}
      title={title}
      type="number"
      min={min}
      max={99}
      inputMode="numeric"
      value={value}
      onKeyDown={enterNext}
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
