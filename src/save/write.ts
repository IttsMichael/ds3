import { BUILD_STATS, classStats, type BuildStats } from '../calc/build';
import type { StartingClass } from '../calc/bestStats';
import type { CalcCorrectGraphEntry } from '../calc/types';
import { statTotal } from '../calc/player';
import { parseSl2, decryptEntry, replaceEntries } from './sl2';
import { readCharacter, withStats, withSummaryLevel } from './character';

/**
 * The save with one character's stats changed: its stats and level, and the level on its
 * load-screen summary. Every other entry stays byte-identical. Throws on anything unsafe.
 * HP and FP are written from their curves (the game does not recompute them on load).
 * Endurance must stay as it is: stamina's formula is unknown, so it cannot be kept in step.
 */
export async function writeStats(
  file: Uint8Array,
  slot: number,
  stats: BuildStats,
  data: { classes: StartingClass[]; graphs: Record<string, CalcCorrectGraphEntry> },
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
  if (stats.end !== c.stats.end) throw new Error('Endurance cannot be changed yet (stamina formula unknown).');
  return replaceEntries(file, [
    { entry, plain: withStats(plain, stats, data.graphs) },
    { entry: system, plain: withSummaryLevel(await decryptEntry(file, system), slot, statTotal(stats) - 89) },
  ]);
}
