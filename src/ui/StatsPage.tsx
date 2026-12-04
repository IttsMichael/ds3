import { maxHp, maxFp, maxStamina } from '../calc/player';
import { attunementSlots } from '../calc/build';
import { lookupTables, weapons } from '../data';

const graphs = lookupTables.calcCorrectGraph;

// [stat, what it gives, CalcCorrectGraph id]; ids and their meaning: see calc/player.ts
const PLAYER_CURVES: [string, string, number][] = [
  ['Vigor', 'HP', 100],
  ['Vigor', 'Frost resistance bonus', 120],
  ['Attunement', 'FP', 101],
  ['Strength', 'Physical defense', 130],
  ['Vitality', 'Physical defense', 131],
  ['Intelligence', 'Magic defense', 132],
  ['Faith', 'Dark defense', 133],
  ['Strength', 'Fire defense', 134],
  ['Endurance', 'Lightning defense', 135],
  ['Soul level + 89', 'Base defense (all types)', 102],
  ['Soul level + 89', 'Base resistances', 110],
];

// How many weapon infusions use each scaling curve, per damage type (curves only matter where the damage exists).
const WEAPON_CURVE_USES = new Map<number, Map<string, number>>();
for (const w of weapons)
  for (const inf of Object.values(w.infusions))
    for (const [type, id] of Object.entries(inf.calcCorrectGraphIds)) {
      if ((inf.baseDamage as Record<string, number>)[type] <= 0) continue;
      const byType = WEAPON_CURVE_USES.get(id) ?? new Map<string, number>();
      byType.set(type, (byType.get(type) ?? 0) + 1);
      WEAPON_CURVE_USES.set(id, byType);
    }

const LEVELS = Array.from({ length: 99 }, (_, i) => i + 1);

function Breakpoints({ id, unit = '' }: { id: number; unit?: string }) {
  const g = graphs[String(id)];
  return (
    <>
      {g.maxVal.map((v, i) => (
        <td key={i} style={{ whiteSpace: "nowrap" }}>
          {v} → {g.maxGrowVal[i]}
          {unit}
        </td>
      ))}
    </>
  );
}

export function StatsPage() {
  const softCaps = new Set([...graphs['100'].maxVal, ...graphs['101'].maxVal]);
  return (
    <section class="info-page page-section">
      <h2>Stat curves</h2>
      <p>
        Each curve is a set of breakpoints from the game's CalcCorrectGraph param. Between two breakpoints the value
        rises at one rate; at a breakpoint the rate changes. The middle breakpoints are the soft caps, the last one is
        the hard cap.
      </p>

      <h3>Player stats</h3>
      <table class="credits-table">
        <thead>
          <tr><th>Stat</th><th>Gives</th><th>Start</th><th>Soft cap 1</th><th>Soft cap 2</th><th>Soft cap 3</th><th>Hard cap</th></tr>
        </thead>
        <tbody>
          {PLAYER_CURVES.map(([stat, gives, id]) => (
            <tr key={id}><td>{stat}</td><td>{gives}</td><Breakpoints id={id} /></tr>
          ))}
        </tbody>
      </table>
      <p>
        Values are before rings and embers. Defense: the base value and the stat bonuses add up. Intelligence, Faith,
        Strength and Endurance defense curves are identical, so which curve id belongs to which type is not certain,
        only which stat raises which type.
      </p>

      <h3>By level</h3>
      <p>
        Stamina has no curve in the game files: values are from level-up screens (and one wiki value at 41); a dash
        means not measured. Spell slots are the community-documented thresholds, without rings. Equip load by
        Vitality is not known yet. Bold rows are HP or FP soft caps.
      </p>
      <table class="credits-table">
        <thead>
          <tr><th>Level</th><th>HP (Vigor)</th><th>FP (Attunement)</th><th>Spell slots (Attunement)</th><th>Stamina (Endurance)</th></tr>
        </thead>
        <tbody>
          {LEVELS.map((n) => (
            <tr key={n} style={softCaps.has(n) ? { fontWeight: 'bold' } : undefined}>
              <td>{n}</td>
              <td>{maxHp(graphs, n)}</td>
              <td>{maxFp(graphs, n)}</td>
              <td>{attunementSlots(n, [])}</td>
              <td>{maxStamina(n) ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Weapon scaling curves</h3>
      <p>
        Share of a weapon's full stat bonus reached at each stat value (100 = the full scaling bonus). Each infusion
        picks one curve per damage type; every stat that scales that damage type uses it.
      </p>
      <table class="credits-table">
        <thead>
          <tr><th>Curve</th><th>Used by (weapon infusions)</th><th>Start</th><th>Soft cap 1</th><th>Soft cap 2</th><th>Soft cap 3</th><th>Hard cap</th></tr>
        </thead>
        <tbody>
          {[...WEAPON_CURVE_USES.keys()].sort((a, b) => a - b).map((id) => (
            <tr key={id}>
              <td>{id}</td>
              <td>{[...WEAPON_CURVE_USES.get(id)!].map(([type, n]) => `${type} ${n}`).join(', ')}</td>
              <Breakpoints id={id} unit="%" />
            </tr>
          ))}
        </tbody>
      </table>
      <p>Luck scaling of bleed and poison buildup uses curve 7 (not set on the weapons; fitted to known values):</p>
      <table class="credits-table">
        <thead><tr><th>Start</th><th>Soft cap 1</th><th>Soft cap 2</th><th>Soft cap 3</th><th>Hard cap</th></tr></thead>
        <tbody><tr><Breakpoints id={7} unit="%" /></tr></tbody>
      </table>
    </section>
  );
}
