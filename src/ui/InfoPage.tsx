import { GuideInfoPage } from './GuideInfoPage';
import { DpsInfoPage } from './DpsInfoPage';
import { DefenseInfoPage } from './DefenseInfoPage';
import { QuirksInfoPage } from './QuirksInfoPage';
import { CreditsPage } from './CreditsPage';

const SECTIONS = [
  { id: 'guide', label: 'How it works' },
  { id: 'dps', label: 'DPS inaccuracy' },
  { id: 'defense', label: 'Defense with empty armor slots' },
  { id: 'quirks', label: 'Game quirks' },
  { id: 'credits', label: 'Credits' },
];

export function InfoPage({ section }: { section?: string }) {
  return (
    <>
      <aside class="sidebar info-index">
        <h2>Info</h2>
        {SECTIONS.map((s) => (
          <a
            key={s.id}
            href={`#/info/${s.id}`}
            class={s.id === section ? 'current' : undefined}
            // same hash again fires no hashchange: scroll here too
            onClick={() => document.getElementById(s.id)?.scrollIntoView()}
          >
            {s.label}
          </a>
        ))}
      </aside>
      <div class="content info-sections">
        <GuideInfoPage />
        <DpsInfoPage />
        <DefenseInfoPage />
        <QuirksInfoPage />
        <CreditsPage />
      </div>
    </>
  );
}
