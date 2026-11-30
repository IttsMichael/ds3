import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
// Fonts (OFL-1.1, bundled; latin subset only)
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import './style.css';
import { weapons, rings, lookupTables, attackChains, enemies } from './data';
import { useRoute } from './ui/Router';
import { Sidebar } from './ui/Sidebar';
import { ControlBar } from './ui/ControlBar';
import { CreditsPage } from './ui/CreditsPage';
import { CalculatorPage } from './ui/CalculatorPage';
import { WeaponPage } from './ui/WeaponPage';
import { DpsInfoPage } from './ui/DpsInfoPage';
import { ScrollHint } from './ui/ScrollHint';
import { BestStatsDialog } from './ui/BestStats';
import { loadSettings, saveSettings, type Settings } from './ui/settings';
import { weaponTypes } from './ui/tableModel';

const ALL_GROUPS = weaponTypes(weapons);

function App() {
  const route = useRoute();
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  useEffect(() => saveSettings(settings), [settings]);
  const [optimizing, setOptimizing] = useState(false);

  const weapon = route.page === 'weapon' ? weapons.find((w) => w.slug === route.slug) : undefined;
  const calcPage = route.page === 'home' || route.page === 'weapon';

  return (
    <div class="app">
      <header>
        <h1><a href="#/">DS3 Toolkit</a></h1>
        <nav>
          <a href="#/" class={calcPage ? 'current' : undefined}>Weapons</a>
          <a href="#/credits" class={route.page === 'credits' ? 'current' : undefined}>Credits</a>
        </nav>
      </header>

      <main class={route.page === 'home' ? 'layout' : undefined}>
        {route.page === 'home' && <Sidebar settings={settings} allGroups={ALL_GROUPS} onChange={update} />}
        {calcPage && (
          <div class="content">
            <ControlBar
              settings={settings}
              onChange={update}
              compact={route.page === 'weapon'}
              enemies={enemies}
              onOptimize={route.page === 'home' || !weapon ? () => setOptimizing(true) : () => update({ bestStatsOpen: toggle(settings.bestStatsOpen, weapon.id) })}
              optimizeOpen={weapon ? settings.bestStatsOpen.includes(weapon.id) : undefined}
            />
            {optimizing && (
              <BestStatsDialog weapons={weapons} tables={lookupTables} settings={settings} onChange={update} onClose={() => setOptimizing(false)} />
            )}
            {route.page === 'home' && (
              <CalculatorPage weapons={weapons} tables={lookupTables} settings={settings} allGroups={ALL_GROUPS} onChange={update} />
            )}
            {route.page === 'weapon' &&
              (weapon ? (
                <WeaponPage weapon={weapon} tables={lookupTables} chains={attackChains[weapon.id] ?? {}} settings={settings} onChange={update} />
              ) : (
                <p class="empty">Weapon not found.</p>
              ))}
          </div>
        )}
        {route.page === 'credits' && <CreditsPage />}
        {route.page === 'dps-info' && <DpsInfoPage />}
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
      <ScrollHint />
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

const toggle = (ids: number[], id: number) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

render(<App />, document.getElementById('app')!);
