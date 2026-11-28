import { render } from 'preact';
import { useState } from 'preact/hooks';
import type { Stats } from './calc/types';
import './style.css';
import { weapons, rings, lookupTables } from './data';
import { useRoute } from './ui/Router';
import { StatBar } from './ui/StatBar';
import { WeaponList } from './ui/WeaponList';
import { WeaponPage } from './ui/WeaponPage';

function App() {
  const route = useRoute();
  const [stats, setStats] = useState<Stats>({ str: 20, dex: 20, int: 10, fth: 10, lck: 10 });
  const [upgradeLevel, setUpgradeLevel] = useState(10);
  const [twoHanding, setTwoHanding] = useState(false);

  return (
    <div class="app">
      <header>
        <h1><a href="#/">DS3 Toolkit</a></h1>
        <nav>
          <a href="#/">Weapons</a>
          <a href="#/rings">Rings</a>
        </nav>
      </header>

      <StatBar
        stats={stats}
        upgradeLevel={upgradeLevel}
        twoHanding={twoHanding}
        onStatsChange={setStats}
        onUpgradeLevelChange={setUpgradeLevel}
        onTwoHandingChange={setTwoHanding}
      />

      <main>
        {route.page === 'home' && (
          <WeaponList
            weapons={weapons}
            stats={stats}
            upgradeLevel={upgradeLevel}
            twoHanding={twoHanding}
            tables={lookupTables}
          />
        )}
        {route.page === 'weapon' && (() => {
          const weapon = weapons.find((w) => w.slug === route.slug);
          if (!weapon) return <p>Weapon not found.</p>;
          return (
            <WeaponPage
              weapon={weapon}
              stats={stats}
              upgradeLevel={upgradeLevel}
              twoHanding={twoHanding}
              tables={lookupTables}
            />
          );
        })()}
        {route.page === 'rings' && (
          <div class="ring-list">
            <h2>Rings</h2>
            <table class="ring-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Weight</th>
                  <th>Effects</th>
                </tr>
              </thead>
              <tbody>
                {rings.map((r) => (
                  <tr key={r.id} class="ring-row" onClick={() => { window.location.hash = `#/ring/${r.slug}`; }}>
                    <td>{r.name}</td>
                    <td>{r.weight}</td>
                    <td>{formatEffects(r.effects)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rings.length === 0 && <p>No rings loaded. Run the extraction scripts to load data.</p>}
          </div>
        )}
        {route.page === 'ring' && (() => {
          const ring = rings.find((r) => r.slug === route.slug);
          if (!ring) return <p>Ring not found.</p>;
          return (
            <div class="ring-page">
              <button class="back-btn" onClick={() => { window.location.hash = '#/rings'; }}>← Back</button>
              <h2>{ring.name}</h2>
              <dl>
                <dt>Weight</dt><dd>{ring.weight}</dd>
                <dt>Effects</dt><dd>{formatEffects(ring.effects)}</dd>
              </dl>
            </div>
          );
        })()}
      </main>
    </div>
  );
}

function formatEffects(effects: Record<string, number>): string {
  return Object.entries(effects)
    .map(([k, v]) => {
      if (k.endsWith('AtkRate')) {
        return `${k.replace('AtkRate', '')} ×${v}`;
      }
      return `${k.toUpperCase()} ${v > 0 ? '+' : ''}${v}`;
    })
    .join(', ');
}

render(<App />, document.getElementById('app')!);
