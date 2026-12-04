import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
// Fonts (OFL-1.1, bundled; latin subset only)
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import './style.css';
import { weapons, lookupTables, attackChains, enemies } from './data';
import { useRoute, type Route } from './ui/Router';
import { Sidebar } from './ui/Sidebar';
import { ControlBar } from './ui/ControlBar';
import { InfoPage } from './ui/InfoPage';
import { SpellListPage, SpellPage } from './ui/SpellPages';
import { CalculatorPage } from './ui/CalculatorPage';
import { WeaponPage } from './ui/WeaponPage';
import { BuffListPage, BuffPage } from './ui/BuffPages';
import { RingListPage, RingPage } from './ui/RingPages';
import { BuildPage } from './ui/BuildPage';
import { SavePage } from './ui/SavePage';
import { StatsPage } from './ui/StatsPage';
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

  const tab = NAV.find(([, , pages]) => pages.includes(route.page));
  // The planner keeps its own last build, and edits change its URL without a route change.
  if (tab && tab[0] !== 'Build planner') lastPage[tab[0]] = location.hash;

  const weapon = route.page === 'weapon' ? weapons.find((w) => w.slug === route.slug) : undefined;
  const calcPage = route.page === 'home' || route.page === 'weapon';

  return (
    <div class="app">
      <header>
        <h1><a href="#/">DS3 Toolkit</a></h1>
        <nav>
          {NAV.map(([label, root, pages]) => {
            const here = pages.includes(route.page);
            // the current tab leads to its start page, the others back to the page last open there
            return <a key={label} href={here ? root : (lastPage[label] ?? root)} class={here ? 'current' : undefined}>{label}</a>;
          })}
        </nav>
        <a class="github" href="https://github.com/IttsMichael/ds3-toolkit" target="_blank" rel="noopener noreferrer" aria-label="Source code on GitHub" title="Source code on GitHub">
          {/* GitHub mark (Octicons "mark-github", MIT) */}
          <svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true" fill="currentColor">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
          </svg>
        </a>
      </header>

      <main class={route.page === 'home' || route.page === 'buffs' || route.page === 'spells' || route.page === 'rings' || route.page === 'info' ? 'layout' : undefined}>
        {route.page === 'home' && <Sidebar settings={settings} allGroups={ALL_GROUPS} onChange={update} />}
        {calcPage && (
          <div class="content">
            <ControlBar
              settings={settings}
              onChange={update}
              compact={route.page === 'weapon'}
              enemies={enemies}
              onOptimize={route.page === 'home' || !weapon ? () => setOptimizing(true) : () => update({ bestStatsClosed: toggle(settings.bestStatsClosed, weapon.id) })}
              optimizeOpen={weapon ? !settings.bestStatsClosed.includes(weapon.id) : undefined}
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
        {route.page === 'spells' && <SpellListPage settings={settings} onChange={update} />}
        {route.page === 'spell' && <SpellPage slug={route.slug} />}
        {route.page === 'info' && <InfoPage section={route.section} />}
        {route.page === 'rings' && <RingListPage settings={settings} onChange={update} />}
        {route.page === 'ring' && <RingPage slug={route.slug} />}
        {route.page === 'build' && <BuildPage route={route} />}
        {route.page === 'save' && <SavePage />}
        {route.page === 'stats' && <StatsPage />}
      </main>
      <footer>
        Unofficial fan project, not affiliated with or endorsed by FromSoftware or Bandai Namco. Dark Souls is a trademark of its owners.
        Data from Dark Souls III 1.15.2. Runs in your browser: no accounts, no tracking; settings stay on your device.{' '}
        <a href="#/info/credits">Credits</a>
      </footer>
      {route.page !== 'build' && <ScrollHint />}
    </div>
  );
}

const NAV: [string, string, Route['page'][]][] = [
  ['Weapons', '#/', ['home', 'weapon']],
  ['Buffs', '#/buffs', ['buffs', 'buff']],
  ['Spells', '#/spells', ['spells', 'spell']],
  ['Rings', '#/rings', ['rings', 'ring']],
  ['Build planner', '#/build', ['build']],
  ['Info', '#/info', ['info']],
];
// shortcut: forgotten on reload (the open page itself survives, it is in the URL)
const lastPage: Record<string, string> = {};

const toggle = (ids: number[], id: number) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

render(<App />, document.getElementById('app')!);
