import { BUILD_STATS, classStats, type BuildStats } from '../calc/build';
import type { StartingClass } from '../calc/bestStats';
import type { CalcCorrectGraphEntry } from '../calc/types';
import { statTotal } from '../calc/player';
import { parseSl2, decryptEntry, replaceEntries } from './sl2';
import { readCharacter, withEquipment, withStats, withSummaryLevel } from './character';
import { checkEquipment, type EquipChange, type EquipData } from './equip';

/**
 * The save with one character's stats and equipment changed: stats, level, HP/FP/stamina and
 * equipped items, plus the level and equipment on its load-screen summary. Every other entry
 * stays byte-identical. Throws on anything unsafe.
 * HP, FP and stamina are written with the stats (the game does not recompute them on load).
 */
export async function writeCharacter(
  file: Uint8Array,
  slot: number,
  stats: BuildStats,
  equipment: EquipChange[],
  data: { classes: StartingClass[]; graphs: Record<string, CalcCorrectGraphEntry>; equip: EquipData },
): Promise<Uint8Array<ArrayBuffer>> {
  const entries = parseSl2(file);
  const entry = entries[slot];
  const system = entries[10];
  if (!entry || slot > 9) throw new Error(`No character slot ${slot}.`);
  if (!entry.checksumOk || !system.checksumOk) throw new Error('The save has a checksum error; not changing it.');
  const plain = await decryptEntry(file, entry);
  const c = readCharacter(plain, slot);
  if (!c) throw new Error(`Slot ${slot + 1} is empty.`);
  const cls = data.classes[c.classIndex];
  if (!cls) throw new Error(`Unknown class ${c.classIndex}.`);
  const base = classStats(cls);
  for (const k of BUILD_STATS) {
    if (!Number.isInteger(stats[k]) || stats[k] < base[k] || stats[k] > 99) throw new Error(`${k} must be ${base[k]}-99 for a ${cls.name}.`);
  }
  const problems = checkEquipment(c, equipment, data.equip);
  if (problems.length) throw new Error(problems.join(' '));
  const equipped = withEquipment(withStats(plain, stats, data.graphs), await decryptEntry(file, system), slot, equipment);
  return replaceEntries(file, [
    { entry, plain: equipped.plain },
    { entry: system, plain: withSummaryLevel(equipped.system, slot, statTotal(stats) - 89) },
  ]);
}
