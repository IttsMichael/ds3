import type { WeaponBuff } from '../calc/types';
import { buffNotes, weaponBuffs } from '../data';
import { buffEffect, buffKind, buffScaling } from './labels';

const requirements = (b: WeaponBuff) => (b.kind === 'consumable' ? '–' : `${b.requirements.int} / ${b.requirements.fth}`);
const seconds = (b: WeaponBuff) => `${b.duration} s`;

/** Every resin, bundle and buff spell with its numbers. */
export function BuffListPage() {
  return (
    <div class="buff-list">
      <h2>Weapon buffs</h2>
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
          {weaponBuffs.map((b) => (
            <tr key={b.slug}>
              <td class="name"><a href={`#/buff/${b.slug}`}>{b.name}</a></td>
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
    </div>
  );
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
      <dl class="facts">
        <div><dt>Type</dt><dd>{buffKind(b)}</dd></div>
        <div><dt>Effect</dt><dd>{buffEffect(b)}</dd></div>
        <div><dt>Scales with</dt><dd>{buffScaling(b)}</dd></div>
        <div><dt>Duration</dt><dd>{seconds(b)}</dd></div>
        {b.kind !== 'consumable' && <div><dt>Requirements</dt><dd>{b.requirements.int} INT / {b.requirements.fth} FTH</dd></div>}
        {b.fpCost !== null && <div><dt>FP cost</dt><dd>{b.fpCost}</dd></div>}
        {b.slots !== null && <div><dt>Attunement slots</dt><dd>{b.slots}</dd></div>}
      </dl>
      {scaling && <p class="note">{scaling}</p>}
    </div>
  );
}
