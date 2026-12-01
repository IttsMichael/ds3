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
import { BuffListPage, BuffPage } from './ui/BuffPages';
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
          <a href="#/buffs" class={route.page === 'buffs' || route.page === 'buff' ? 'current' : undefined}>Buffs</a>
          <a href="#/credits" class={route.page === 'credits' ? 'current' : undefined}>Credits</a>
        </nav>
        <a class="github" href="https://github.com/IttsMichael/ds3-toolkit" target="_blank" rel="noopener noreferrer" aria-label="Source code on GitHub" title="Source code on GitHub">
          {/* GitHub mark (Octicons "mark-github", MIT) */}
          <svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true" fill="currentColor">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
          </svg>
        </a>
      </header>

      <main class={route.page === 'home' || route.page === 'buffs' ? 'layout' : undefined}>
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
        {route.page === 'buffs' && <BuffListPage settings={settings} onChange={update} />}
        {route.page === 'buff' && <BuffPage slug={route.slug} />}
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
