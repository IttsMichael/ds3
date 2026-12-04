import { maxHp, maxFp, maxStamina } from '../calc/player';
import { attunementSlots } from '../calc/build';
import { lookupTables, weapons } from '../data';
import { DAMAGE_TYPES, SCALING_STATS } from '../calc/ar';
import { STATUS_LUCK_GRAPH_ID } from '../calc/status';
import type { ScalingStat } from '../calc/types';
import { STAT_LABELS } from './BuildPage';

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

// Which curve each stat uses for each damage type, counted over all weapon infusions
// (same lookup as softCaps in calc/softCaps.ts: the stat must scale the weapon and the infusion's flags must link it to that type).
const MIN_USES = 50; // rarer combinations belong to a few special weapons; the build planner shows their caps
const uses = new Map<string, { stat: ScalingStat; type: string; curve: number; n: number; infusions: Map<string, number> }>();
for (const w of weapons)
  for (const [name, inf] of Object.entries(w.infusions)) {
    const flags = lookupTables.attackElementCorrect[String(inf.attackElementCorrectId)];
    for (const type of DAMAGE_TYPES) {
      if (inf.baseDamage[type] <= 0 || !flags) continue;
      for (const stat of SCALING_STATS) {
        if (inf.scaling[stat] <= 0 || !flags[type][stat]) continue;
        const curve = inf.calcCorrectGraphIds[type];
        const key = `${stat}/${type}/${curve}`;
        const u = uses.get(key) ?? { stat, type, curve, n: 0, infusions: new Map() };
        u.n++;
        u.infusions.set(name, (u.infusions.get(name) ?? 0) + 1);
        uses.set(key, u);
      }
    }
  }
const WEAPON_ROWS = [...uses.values()]
  .filter((u) => u.n >= MIN_USES)
  .sort((a, b) => SCALING_STATS.indexOf(a.stat) - SCALING_STATS.indexOf(b.stat) || b.n - a.n)
  .map((u) => {
    const main = [...u.infusions].filter(([, n]) => n >= MIN_USES).map(([name]) => (name === 'Normal' ? 'Uninfused' : name));
    return { ...u, label: main.length > 3 ? 'Uninfused and most infusions' : main.join(', ') };
  });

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

      <h3>Weapon damage scaling</h3>
      <table class="credits-table">
        <thead><tr><th>Stat</th><th>Damage</th><th>Infusion</th>{capHeads}</tr></thead>
        <tbody>
          {WEAPON_ROWS.map((r) => (
            <tr key={`${r.stat}/${r.type}/${r.curve}`}>
              <td>{STAT_LABELS[r.stat]}</td>
              <td>{r.type[0].toUpperCase() + r.type.slice(1)}</td>
              <td>{r.label}</td>
              <Caps id={r.curve} unit="%" />
            </tr>
          ))}
          <tr><td>{STAT_LABELS.lck}</td><td>Bleed, poison</td><td>Any with Luck scaling</td><Caps id={STATUS_LUCK_GRAPH_ID} unit="%" /></tr>
        </tbody>
      </table>
      <p class="note">% of the full stat bonus. A few special weapons use other curves.</p>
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

    </section>
  );
}
