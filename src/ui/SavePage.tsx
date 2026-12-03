import { useState } from 'preact/hooks';
import { BUILD_STATS } from '../calc/build';
import { classes, weapons, ringInfo, armor } from '../data';
import { parseSl2, decryptEntry, type Sl2Entry } from '../save/sl2';
import { readCharacter, readSystem, EMPTY, type SaveCharacter, type SaveSystem } from '../save/character';
import { checkCharacter, characterBuild, readWeapon, type ReportData } from '../save/report';
import { encodeBuild } from './buildCode';
import { STAT_LABELS } from './BuildPage';

const DATA: ReportData = { classes, weapons, ringIds: new Set(ringInfo.flatMap((r) => r.versions.map((v) => v.id))) };
const ARMOR_IDS = new Set(armor.map((a) => a.id));
const RING_NAMES = new Map(ringInfo.flatMap((r) => r.versions.map((v) => [v.id, v.name] as const)));
const ARMOR_NAMES = new Map(armor.map((a) => [a.id, a.name]));

interface Loaded {
  fileName: string;
  system: SaveSystem;
  slots: { entry: Sl2Entry; character: SaveCharacter | null; error?: string }[];
}

async function load(file: File): Promise<Loaded> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = parseSl2(bytes);
  // Other FromSoftware saves are BND4 too, but do not decrypt with the DS3 key.
  const systemData = await decryptEntry(bytes, entries[10]).catch(() => {
    throw new Error('Not a Dark Souls III PC save (it could not be decrypted).');
  });
  const system = readSystem(systemData);
  const slots = await Promise.all(
    entries.slice(0, 10).map(async (entry) => {
      try {
        return { entry, character: readCharacter(await decryptEntry(bytes, entry), entry.index) };
      } catch {
        return { entry, character: null, error: 'Could not be read' };
      }
    }),
  );
  return { fileName: file.name, system, slots };
}

function weaponName(id: number): string {
  if (id === EMPTY || id === 110000) return '';
  const r = readWeapon(id, weapons);
  if (!r) return `Not in our data (id ${id})`;
  const { infusion, level } = r.slot;
  return `${infusion === 'Normal' ? '' : infusion + ' '}${r.weapon.name} +${level}`;
}

const itemName = (names: Map<number, string>) => (id: number) => (id === EMPTY ? '' : names.get(id) ?? `Not in our data (id ${id})`);

function List({ label, values }: { label: string; values: string[] }) {
  return (
    <tr>
      <th class="t-left">{label}</th>
      <td class="t-left">{values.some(Boolean) ? values.map((v, i) => <div key={i}>{v || <span class="none">–</span>}</div>) : <span class="none">–</span>}</td>
    </tr>
  );
}

function CharacterDetail({ c, system, checksumOk }: { c: SaveCharacter; system: SaveSystem; checksumOk: boolean }) {
  const checks = checkCharacter(c, system, checksumOk, DATA);
  const cls = classes[c.classIndex];
  return (
    <div class="save-detail">
      <h3>
        {c.name} <span class="count">level {c.level} · {cls?.name ?? `class ${c.classIndex}`} · {c.ngCycle ? `NG+${c.ngCycle}` : 'NG'}</span>
      </h3>
      <div class="save-columns">
        <table class="save-table">
          <tbody>
            {BUILD_STATS.map((k) => (
              <tr key={k}><th class="t-left">{STAT_LABELS[k]}</th><td>{c.stats[k]}</td></tr>
            ))}
          </tbody>
        </table>
        <table class="save-table">
          <tbody>
            <List label="Right hand" values={c.right.map(weaponName)} />
            <List label="Left hand" values={c.left.map(weaponName)} />
            <List label="Armor" values={c.armor.map(itemName(ARMOR_NAMES))} />
            <List label="Rings" values={c.rings.map(itemName(RING_NAMES))} />
          </tbody>
        </table>
        <ul class="save-checks">
          {checks.map((x) => (
            <li key={x.label} class={x.ok === false ? 'unmet' : undefined}>
              <span aria-hidden="true">{x.ok === true ? '✓' : x.ok === false ? '✗' : '–'}</span> {x.label}
              {x.detail && <span class="count"> {x.detail}</span>}
            </li>
          ))}
        </ul>
      </div>
      <a class="build-btn" href={`#/build/${encodeBuild(characterBuild(c, { ...DATA, armorIds: ARMOR_IDS }))}`}>Open in build planner</a>
    </div>
  );
}

export function SavePage() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);

  const onFile = async (e: Event) => {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const l = await load(file);
      setLoaded(l);
      setError(null);
      setSelected(Math.max(0, l.slots.findIndex((s) => s.character)));
    } catch (err) {
      setLoaded(null);
      setError(err instanceof Error ? err.message : 'The file could not be read.');
    }
  };

  const slot = loaded?.slots[selected];
  return (
    <section class="save-page">
      <h2>Save file <span class="count">preview, read only</span></h2>
      <p class="plan-note">
        Open your DS30000.sl2 (Windows: %APPDATA%\DarkSoulsIII\&lt;id&gt;\). It is read in your browser only and never uploaded or changed.
      </p>
      <input type="file" accept=".sl2" onChange={onFile} />
      {error && <p class="unmet">{error}</p>}
      {loaded && (
        <>
          <div class="save-slots">
            {loaded.slots.map(({ entry, character, error: slotError }, i) => (
              <button
                key={entry.index}
                type="button"
                class={`save-slot${i === selected ? ' current' : ''}`}
                disabled={!character}
                onClick={() => setSelected(i)}
              >
                <span class="save-slot-name">{character?.name || (slotError ?? 'Empty')}</span>
                {character && <span class="count">level {character.level}</span>}
              </button>
            ))}
          </div>
          {slot?.character && <CharacterDetail c={slot.character} system={loaded.system} checksumOk={slot.entry.checksumOk} />}
        </>
      )}
    </section>
  );
}
