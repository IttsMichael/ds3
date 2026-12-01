import type { WeaponBuff } from '../calc/types';
import { catalystExamples } from '../calc/weaponBuff';
import { floorDisplay } from '../calc/ar';
import { buffNotes, lookupTables, weaponBuffs, weapons } from '../data';
import { buffEffect, buffKind, buffScaling } from './labels';

const requirements = (b: WeaponBuff) => (b.kind === 'consumable' ? '–' : `${b.requirements.int} / ${b.requirements.fth}`);
const seconds = (b: WeaponBuff) => `${b.duration} s`;

/** Stats table: every buff on the list page, one row on a buff's page. */
function BuffTable({ buffs, links }: { buffs: WeaponBuff[]; links: boolean }) {
  return (
    <table class="ring-table buff-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Type</th>
          <th>Effect</th>
          <th title="Spell buff term of the catalyst the added AR scales with">Scales with</th>
          <th>Duration</th>
          <th title="Intelligence / Faith">Int / Fth</th>
          <th>FP</th>
          <th title="Attunement slots">Slots</th>
        </tr>
      </thead>
      <tbody>
        {buffs.map((b) => (
          <tr key={b.slug}>
            <td class="name">{links ? <a href={`#/buff/${b.slug}`}>{b.name}</a> : b.name}</td>
            <td>{buffKind(b)}</td>
            <td>{buffEffect(b)}</td>
            <td>{buffScaling(b)}</td>
            <td>{seconds(b)}</td>
            <td>{requirements(b)}</td>
            <td>{b.fpCost ?? '–'}</td>
            <td>{b.slots ?? '–'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Every resin, bundle and buff spell with its numbers. */
export function BuffListPage() {
  return (
    <div class="buff-list">
      <h2>Weapon buffs</h2>
      <BuffTable buffs={weaponBuffs} links />
    </div>
  );
}

const catalysts = weapons.filter((w) => w.casts.length > 0);
const EXAMPLE_STATS = [20, 30, 40, 50, 60, 99];
const EXAMPLE_PHYSICAL = [200, 300, 400, 500];

/** Example numbers: added AR per catalyst, or what a flat, rate or status buff does. */
function Examples({ b }: { b: WeaponBuff }) {
  if (b.element && (b.scalesInt || b.scalesFth)) {
    const stat = b.scalesInt && b.scalesFth ? 'INT = FTH' : b.scalesInt ? 'INT' : 'FTH';
    // only stat values at which some catalyst can cast it
    const statValues = EXAMPLE_STATS.filter((v) => v >= Math.max(b.scalesInt ? b.requirements.int : 0, b.scalesFth ? b.requirements.fth : 0));
    const rows = catalystExamples(b, catalysts, statValues, lookupTables);
    return (
      <>
        <p class="note">Added {b.element} AR by catalyst, fully upgraded, at each {stat} value. – means the spell or catalyst requirement isn't met.</p>
        <table class="ring-table buff-table">
          <thead>
            <tr>
              <th>Catalyst</th>
              {statValues.map((v) => <th key={v}>{stat} {v}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ catalyst, values }) => (
              <tr key={catalyst.id}>
                <td class="name">{catalyst.name} +{catalyst.maxUpgrade}</td>
                {values.map((v, i) => <td key={i}>{v === null ? '–' : `+${floorDisplay(v)}`}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  }
  if (b.element) return <p class="note">Adds {b.base} {b.element} AR to any weapon that can take buffs, whatever your stats. Example: a weapon with 300 physical AR shows {300 + b.base} with it.</p>;
  if (b.physRate !== 1) {
    return (
      <>
        <p class="note">Multiplies physical AR by {b.physRate}; elemental AR is unchanged and your stats don't matter.</p>
        <table class="ring-table buff-table">
          <thead>
            <tr><th>Physical AR</th>{EXAMPLE_PHYSICAL.map((v) => <th key={v}>{v}</th>)}</tr>
          </thead>
          <tbody>
            <tr><td class="name">With {b.name}</td>{EXAMPLE_PHYSICAL.map((v) => <td key={v}>{floorDisplay(v * b.physRate)}</td>)}</tr>
          </tbody>
        </table>
      </>
    );
  }
  if (b.status) return <p class="note">Every hit adds {b.status.buildup} {b.status.type} buildup on top of the weapon's own; it adds no damage.</p>;
  return <p class="note">Adds no damage or buildup.</p>;
}

/** How the added AR is worked out, for buffs that scale. */
function scalingText(b: WeaponBuff): string | null {
  if (!b.element || !(b.scalesInt || b.scalesFth)) return null;
  const terms = [b.scalesInt && '(1 + INT part / 100)', b.scalesFth && '(1 + FTH part / 100)'].filter(Boolean).join(' × ');
  return `Added AR = ${b.base} × ${terms}, using the catalyst's spell buff parts (spell buff = 100 + INT part + FTH part).`;
}

/** One buff: summary, location and every number. */
export function BuffPage({ slug }: { slug: string }) {
  const b = weaponBuffs.find((x) => x.slug === slug);
  if (!b) return <p class="empty">Buff not found.</p>;
  const note = buffNotes[b.spEffectId];
  const scaling = scalingText(b);
  return (
    <div class="weapon-page buff-page">
      <a class="back" href="#/buffs">← All buffs</a>
      <h2>{b.name}</h2>
      {note && (
        <div class="weapon-note">
          <p>{note.summary}{note.wiki && <> <a href={note.wiki} target="_blank" rel="noopener noreferrer">More ↗</a></>}</p>
          {note.location && (
            <dl class="facts">
              <div><dt>Location</dt><dd>{note.location}</dd></div>
            </dl>
          )}
        </div>
      )}
      <section class="page-section">
        <h3>Stats</h3>
        <BuffTable buffs={[b]} links={false} />
        {scaling && <p class="note">{scaling}</p>}
      </section>
      <section class="page-section">
        <h3>Examples</h3>
        <Examples b={b} />
      </section>
    </div>
  );
}
