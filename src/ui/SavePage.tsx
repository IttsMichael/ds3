import { useState } from 'preact/hooks';
import { BUILD_STATS, classStats, type BuildStats } from '../calc/build';
import { maxStamina, statTotal } from '../calc/player';
import { classes, weapons, ringInfo, armor, ammo, lookupTables, shieldNames } from '../data';
import { parseSl2, decryptEntry, type Sl2Entry } from '../save/sl2';
import { readCharacter, readSystem, EMPTY, type SaveCharacter, type SaveSystem } from '../save/character';
import { checkCharacter, characterBuild, readWeapon, INFUSIONS, type ReportData } from '../save/report';
import { writeCharacter } from '../save/write';
import { EDITABLE_SLOTS, buildEquipData, checkEquipment, slotOptions, type EquipChange } from '../save/equip';
import { encodeBuild } from './buildCode';
import { STAT_LABELS, StatInput } from './BuildPage';

const DATA: ReportData = { classes, weapons, graphs: lookupTables.calcCorrectGraph, ringIds: new Set(ringInfo.flatMap((r) => r.versions.map((v) => v.id))) };
const ARMOR_IDS = new Set(armor.map((a) => a.id));
const RING_NAMES = new Map(ringInfo.flatMap((r) => r.versions.map((v) => [v.id, v.name] as const)));
const ARMOR_NAMES = new Map(armor.map((a) => [a.id, a.name]));
const EQUIP = buildEquipData(ringInfo, armor, ammo);

interface Loaded {
  fileName: string;
  bytes: Uint8Array;
  system: SaveSystem;
  slots: { entry: Sl2Entry; character: SaveCharacter | null; error?: string }[];
}

async function load(bytes: Uint8Array, fileName: string): Promise<Loaded> {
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
  return { fileName, bytes, system, slots };
}

function weaponName(id: number): string {
  if (id === EMPTY || id === 110000) return '';
  const r = readWeapon(id, weapons);
  const shield = shieldNames.get(id - (id % 10000));
  const inf = Math.floor((id % 10000) / 100);
  if (!r) return shield ? `${inf ? (INFUSIONS[inf] ?? `#${inf}`) + ' ' : ''}${shield} +${id % 100}` : `Not in our data (id ${id})`;
  const { infusion, level } = r.slot;
  return `${infusion === 'Normal' ? '' : infusion + ' '}${r.weapon.name} +${level}`;
}

const itemName = (names: Map<number, string>) => (id: number) => (id === EMPTY ? '' : names.get(id) ?? `Not in our data (id ${id})`);

function equipName(kind: string, id: number): string {
  const plain = id & 0x0fffffff;
  if (kind === 'weapon') return weaponName(plain) || 'Empty';
  return (kind === 'ring' ? itemName(RING_NAMES) : itemName(ARMOR_NAMES))(plain) || 'Empty';
}

/** One dropdown per editable slot, listing owned items that fit; value = inventory row. */
function EquipmentTable({ c, rows, onChange }: { c: SaveCharacter; rows: Record<number, number>; onChange: (slot: number, row: number) => void }) {
  return (
    <table class="save-table">
      <tbody>
        {EDITABLE_SLOTS.map(({ slot, label, kind }) => {
          const current = c.inventory.find((i) => i.handle === c.handles[slot]);
          const options = slotOptions(c, kind, EQUIP);
          const value = rows[slot] ?? current?.row ?? -1;
          const names = options.map((o) => equipName(kind, o.id));
          return (
            <tr key={slot}>
              <th class="t-left">{label}</th>
              <td class="t-left">
                <select aria-label={label} value={value} onChange={(e) => onChange(slot, Number((e.currentTarget as HTMLSelectElement).value))}>
                  {!options.some((o) => o.row === value) && <option value={value} disabled>{current ? equipName(kind, current.id) : 'Empty'}</option>}
                  {options.map((o, i) => (
                    <option key={o.row} value={o.row}>
                      {names[i]}{names.indexOf(names[i]) !== i || names.lastIndexOf(names[i]) !== i ? ` (copy ${names.slice(0, i + 1).filter((n) => n === names[i]).length})` : ''}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function download(bytes: Uint8Array<ArrayBuffer>, fileName: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes]));
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(a.href);
}

function CharacterDetail({ c, system, checksumOk, onWrite }: { c: SaveCharacter; system: SaveSystem; checksumOk: boolean; onWrite: (stats: BuildStats, equipment: EquipChange[]) => void }) {
  const checks = checkCharacter(c, system, checksumOk, DATA);
  const cls = classes[c.classIndex];
  const [stats, setStats] = useState(c.stats);
  const base = cls ? classStats(cls) : c.stats;
  const [rows, setRows] = useState<Record<number, number>>({});
  const equipment = Object.entries(rows)
    .map(([slot, row]) => ({ equipSlot: Number(slot), row }))
    .filter(({ equipSlot, row }) => c.inventory.find((i) => i.row === row)?.handle !== c.handles[equipSlot]);
  const equipProblems = checkEquipment(c, equipment, EQUIP);
  const changed = BUILD_STATS.some((k) => stats[k] !== c.stats[k]) || equipment.length > 0;
  const failing = checks.some((x) => x.ok === false);
  const staminaUnknown = maxStamina(stats.end) == null;
  return (
    <div class="save-detail">
      <h3>
        {c.name} <span class="count">level {c.level} · {cls?.name ?? `class ${c.classIndex}`} · {c.ngCycle ? `NG+${c.ngCycle}` : 'NG'}</span>
      </h3>
      <div class="save-columns">
        <table class="save-table">
          <thead><tr><th /><th>Save</th><th>New</th></tr></thead>
          <tbody>
            <tr><th class="t-left">Level</th><td>{c.level}</td><td>{statTotal(stats) - 89}</td></tr>
            {BUILD_STATS.map((k) => (
              <tr key={k}>
                <th class="t-left">{STAT_LABELS[k]}</th>
                <td>{c.stats[k]}</td>
                <td>
                  <StatInput label={STAT_LABELS[k]} value={stats[k]} min={base[k]} onChange={(v) => setStats({ ...stats, [k]: v })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <EquipmentTable c={c} rows={rows} onChange={(slot, row) => setRows({ ...rows, [slot]: row })} />
        <ul class="save-checks">
          {checks.map((x) => (
            <li key={x.label} class={x.ok === false ? 'unmet' : undefined}>
              <span aria-hidden="true">{x.ok === true ? '✓' : x.ok === false ? '✗' : '–'}</span> {x.label}
              {x.detail && <span class="count"> {x.detail}</span>}
            </li>
          ))}
        </ul>
      </div>
      <div class="save-actions">
        <button type="button" class="build-btn" disabled={!changed || failing || !cls || staminaUnknown || equipProblems.length > 0} onClick={() => onWrite(stats, equipment)}>Download edited save</button>
        <a class="build-btn" href={`#/build/${encodeBuild(characterBuild(c, { ...DATA, armorIds: ARMOR_IDS }))}`}>Open in build planner</a>
      </div>
      <p class="plan-note">
        {failing ? 'This character fails a check above, so it is not changed. ' : ''}
        {equipProblems.map((p) => <span key={p} class="unmet">{p} </span>)}
        {staminaUnknown ? `Stamina at Endurance ${stats.end} is not known yet: use 9-41, 45, 50, 60, 70, 80, 90 or 99. ` : ''}
        Back up your save first. Load the edited character in Offline Mode, then quit to the main menu before you go online.
      </p>
    </div>
  );
}

export function SavePage() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  // Each load resets the stat fields to the file's values.
  const [loads, setLoads] = useState(0);

  const onFile = async (e: Event) => {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const l = await load(new Uint8Array(await file.arrayBuffer()), file.name);
      setLoaded(l);
      setLoads((n) => n + 1);
      setError(null);
      setSelected(Math.max(0, l.slots.findIndex((s) => s.character)));
    } catch (err) {
      setLoaded(null);
      setError(err instanceof Error ? err.message : 'The file could not be read.');
    }
  };

  // The page then shows the downloaded file, checks included.
  const onWrite = async (stats: BuildStats, equipment: EquipChange[]) => {
    if (!loaded) return;
    try {
      const out = await writeCharacter(loaded.bytes, selected, stats, equipment, { ...DATA, equip: EQUIP });
      download(out, loaded.fileName);
      setLoaded(await load(out, loaded.fileName));
      setLoads((n) => n + 1);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The save could not be written.');
    }
  };

  const slot = loaded?.slots[selected];
  return (
    <section class="save-page">
      <h2>Save file <span class="count">preview</span></h2>
      <p class="plan-note">
        Open your DS30000.sl2 (Windows: %APPDATA%\DarkSoulsIII\&lt;id&gt;\). It is read in your browser only and never uploaded. Edits are downloaded as a new file.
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
          {slot?.character && (
            <CharacterDetail key={`${loads}-${selected}`} c={slot.character} system={loaded.system} checksumOk={slot.entry.checksumOk} onWrite={onWrite} />
          )}
        </>
      )}
    </section>
  );
}
