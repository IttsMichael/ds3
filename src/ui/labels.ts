import type { ChainName } from '../calc/types';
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

/** Short names of the attack chains (DPS). */
export const CHAIN_LABELS: Record<ChainName, string> = {
  oneHandR1: '1H R1',
  oneHandR2: '1H R2',
  twoHandR1: '2H R1',
  twoHandR2: '2H R2',
  dualL1: 'L1 dual',
};
