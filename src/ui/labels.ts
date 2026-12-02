import type { ChainName, WeaponBuff } from '../calc/types';
/** Display names that differ from the data. The data keeps singular weapon types. */

const IRREGULAR_PLURALS: Record<string, string> = {
  Staff: 'Staves',
  Torch: 'Torches',
  Flame: 'Pyromancy Flames',
};

export function pluralType(type: string): string {
  return IRREGULAR_PLURALS[type] ?? `${type}s`;
}

export const CHAIN_LABELS: Record<ChainName, string> = {
  oneHandR1: '1H R1',
  oneHandR2: '1H R2',
  twoHandR1: '2H R1',
  twoHandR2: '2H R2',
  dualL1: 'L1 dual',
};

const BUFF_KINDS: Record<WeaponBuff['kind'], string> = { consumable: 'Consumable', sorcery: 'Sorcery', miracle: 'Miracle', pyromancy: 'Pyromancy' };

export const buffKind = (b: WeaponBuff): string => BUFF_KINDS[b.kind];

export function buffEffect(b: WeaponBuff): string {
  if (b.element) return `+${b.base} ${b.element}`;
  if (b.status) return `${b.status.buildup} ${b.status.type} per hit`;
  if (b.physRate !== 1) return `Physical ×${b.physRate}`;
  return 'Invisible weapon';
}

export function buffScaling(b: WeaponBuff): string {
  if (b.scalesInt && b.scalesFth) return 'INT × FTH';
  return b.scalesInt ? 'INT' : b.scalesFth ? 'FTH' : '–';
}
