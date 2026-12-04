import { maxHp, maxFp, maxStamina } from '../calc/player';
import { attunementSlots } from '../calc/build';
import { lookupTables, weapons } from '../data';

const graphs = lookupTables.calcCorrectGraph;

// [stat, what it gives, CalcCorrectGraph id]; ids and their meaning: see calc/player.ts
const PLAYER_CURVES: [string, string, number][] = [
  ['Vigor', 'HP', 100],
  ['Vigor', 'Extra frost resistance', 120],
  ['Attunement', 'FP', 101],
  ['Strength', 'Physical defense', 130],
  ['Vitality', 'Physical defense', 131],
  ['Intelligence', 'Magic defense', 132],
  ['Faith', 'Dark defense', 133],
  ['Strength', 'Fire defense', 134],
  ['Endurance', 'Lightning defense', 135],
  ['Stat total', 'Base defense', 102],
  ['Stat total', 'Base resistances', 110],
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

const capHeads = (
  <>
    <th class="num">Soft cap 1</th><th class="num">Soft cap 2</th><th class="num">Soft cap 3</th><th class="num">Hard cap</th>
  </>
);

/** Soft and hard caps of a curve: the stat value, with what it gives underneath. */
function Caps({ id, unit = '' }: { id: number; unit?: string }) {
  const g = graphs[String(id)];
  return (
    <>
      {g.maxVal.slice(1).map((v, i) => (
        <td key={i} class="num">
          <div class="cap-stat">{v}</div>
          <div class="cap-value">{g.maxGrowVal[i + 1]}{unit}</div>
        </td>
      ))}
    </>
  );
}

export function StatsPage() {
  const softCaps = new Set([...graphs['100'].maxVal, ...graphs['101'].maxVal]);
  return (
    <section class="stats-page page-section">
      <h2>Stat curves</h2>
      <p>Big number: the stat. Small number: what it gives there. Gains slow down after each soft cap.</p>

      <h3>Player stats</h3>
      <table class="credits-table">
        <thead><tr><th>Stat</th><th>Gives</th>{capHeads}</tr></thead>
        <tbody>
          {PLAYER_CURVES.map(([stat, gives, id]) => (
            <tr key={id}><td>{stat}</td><td>{gives}</td><Caps id={id} /></tr>
          ))}
        </tbody>
      </table>
      <p class="note">Without rings or embers. Stat total = soul level + 89.</p>

      <h3>By level</h3>
      <table class="credits-table">
        <thead>
          <tr><th class="num">Level</th><th class="num">HP</th><th class="num">FP</th><th class="num">Spell slots</th><th class="num">Stamina</th></tr>
        </thead>
        <tbody>
          {LEVELS.map((n) => (
            <tr key={n} class={softCaps.has(n) ? 'cap-row' : undefined}>
              <td class="num">{n}</td>
              <td class="num">{maxHp(graphs, n)}</td>
              <td class="num">{maxFp(graphs, n)}</td>
              <td class="num">{attunementSlots(n, [])}</td>
              <td class="num">{maxStamina(n) ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="note">HP from Vigor, FP and slots from Attunement, stamina from Endurance. Highlighted: HP/FP soft caps. – = not measured yet.</p>

      <h3>Weapon scaling</h3>
      <table class="credits-table">
        <thead><tr><th>Curve</th><th>Used for</th>{capHeads}</tr></thead>
        <tbody>
          {[...WEAPON_CURVE_USES.keys()].sort((a, b) => a - b).map((id) => (
            <tr key={id}>
              <td>{id}</td>
              <td>{[...WEAPON_CURVE_USES.get(id)!].sort((a, b) => b[1] - a[1]).map(([type, n]) => `${type} (${n})`).join(', ')}</td>
              <Caps id={id} unit="%" />
            </tr>
          ))}
          <tr><td>7</td><td>Luck → bleed, poison</td><Caps id={7} unit="%" /></tr>
        </tbody>
      </table>
      <p class="note">% of the weapon's full scaling bonus. In brackets: number of weapon infusions using it.</p>
    </section>
  );
}
