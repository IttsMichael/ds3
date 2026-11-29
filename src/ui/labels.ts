/** Display names that differ from the data. The data keeps singular weapon types. */

const IRREGULAR_PLURALS: Record<string, string> = {
  Staff: 'Staves',
  Torch: 'Torches',
  Flame: 'Pyromancy Flames',
};

/** Plural label for a weapon category, e.g. "Dagger" → "Daggers". */
export function pluralType(type: string): string {
  return IRREGULAR_PLURALS[type] ?? `${type}s`;
}
