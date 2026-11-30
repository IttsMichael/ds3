import { calculateAR, levelForWeapon } from '../calc/ar';
import { chainDps, type ChainDps } from '../calc/dps';
import type { AttackChain, ChainName, Enemy, LookupTables, Stats, Weapon } from '../calc/types';
import { INFUSION_ORDER } from './tableModel';
import { CHAIN_LABELS } from './labels';

const CHAINS = (Object.keys(CHAIN_LABELS) as ChainName[]).map((key) => ({ key, label: CHAIN_LABELS[key] }));

interface DpsSectionProps {
  weapon: Weapon;
  chains: Partial<Record<ChainName, AttackChain>>;
  stats: Stats;
  level: number;
  enemy: Enemy;
  tables: LookupTables;
}

/** Highest sustained DPS per infusion and attack chain, with the chains' frames and motion values. */
export function DpsSection({ weapon, chains, stats, level, enemy, tables }: DpsSectionProps) {
  const cols = CHAINS.filter((c) => chains[c.key]);
  if (cols.length === 0) return null;
  const lvl = levelForWeapon(weapon, level);
  const rows = INFUSION_ORDER.filter((inf) => weapon.infusions[inf]).map((inf) => {
    const dps = cols.map((c) => {
      const chain = chains[c.key]!;
      return chainDps(calculateAR(weapon, inf, stats, lvl, chain.twoHanded, tables).exact, chain, enemy);
    });
    return { inf, dps, best: Math.max(...dps.map((d) => d.dps)) };
  });

  return (
    <section id="dps" class="page-section dps">
      <h3>
        DPS <a class="info-link" href="#/dps-info">Info</a>
      </h3>
      <p class="note">
        Sustained damage per second repeating each attack chain, against the enemy chosen above ({enemy.name}). Grip
        is set by the chain; your stats and upgrade apply. Values with ~ are estimates.
      </p>
      <div class="dps-tables">
        <div>
          <h4>By infusion</h4>
          <table class="ring-table dps-table">
            <thead>
              <tr>
                <th class="name">Infusion</th>
                {cols.map((c) => <th key={c.key}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.inf}>
                  <td class="name">{r.inf === 'Normal' ? 'Uninfused' : r.inf}</td>
                  {r.dps.map((d, i) => (
                    <td key={cols[i].key} class={d.dps === r.best ? 'best' : undefined}>
                      <DpsValue d={d} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div id="chains">
          <h4>Attack chains</h4>
          <table class="ring-table dps-table">
            <thead>
              <tr>
                <th class="name">Chain</th>
                <th title="Frames at 60 fps until the next attack can start; range if not exact">Frames per attack</th>
                <th title="Physical motion value of each hit, in percent">Motion values</th>
                <th title="Attacks repeated for sustained DPS">Loop</th>
              </tr>
            </thead>
            <tbody>
              {cols.map((c) => {
                const chain = chains[c.key]!;
                const loops = [chain.loop, ...chain.altLoops].map((l) => l.map((i) => i + 1).join('-'));
                return (
                  <tr key={c.key}>
                    <td class="name">{c.label}</td>
                    <td>{chain.steps.map((s) => (s.framesMin === s.framesMax ? s.frames : `${s.framesMin}-${s.framesMax}`)).join(' / ')}</td>
                    <td>{chain.steps.map((s) => s.hits.map((h) => h[0]).join(' + ')).join(' / ')}</td>
                    <td>{loops.join(' or ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/** Exact value, or the estimate with ~ (and the possible range as tooltip). */
function DpsValue({ d }: { d: ChainDps }) {
  const lo = Math.round(d.dpsMin);
  const hi = Math.round(d.dpsMax);
  if (lo === hi) return <>{Math.round(d.dps)}</>;
  return <span title={`Between ${lo} and ${hi}`}>~{Math.round(d.dps)}</span>;
}
