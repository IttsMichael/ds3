/**
 * Damage type and status icons. These are original Dark Souls III interface
 * icons (© FromSoftware / Bandai Namco), not openly licensed. They were
 * provided and approved by the project owner as an explicit exception to the
 * image rule in CLAUDE.md. They are listed on the Credits page.
 */
import physical from './game/physical.avif';
import magic from './game/magic.avif';
import fire from './game/fire.avif';
import lightning from './game/lightning.avif';
import dark from './game/dark.avif';
import bleed from './game/bleed.avif';
import poison from './game/poison.avif';
import frost from './game/frost.avif';

const SRC = { physical, magic, fire, lightning, dark, bleed, poison, frost };

export type IconName = keyof typeof SRC;

interface IconProps {
  name: IconName;
  /** Accessible name and tooltip. */
  label: string;
}

export function Icon({ name, label }: IconProps) {
  return <img class="icon" src={SRC[name]} alt={label} title={label} width={24} height={24} />;
}

export interface IconCredit {
  file: IconName;
  usedFor: string;
  original: string;
}

export const ICON_CREDITS: IconCredit[] = [
  { file: 'physical', usedFor: 'Physical damage', original: 'Icon-strikedef' },
  { file: 'magic', usedFor: 'Magic damage', original: 'Icon-magicbonus' },
  { file: 'fire', usedFor: 'Fire damage', original: 'Icon-firebonus' },
  { file: 'lightning', usedFor: 'Lightning damage', original: 'Icon-lightningbonus' },
  { file: 'dark', usedFor: 'Dark damage', original: 'Icon-darkbonus' },
  { file: 'bleed', usedFor: 'Bleed buildup', original: 'Icon-bleedres' },
  { file: 'poison', usedFor: 'Poison buildup', original: 'Icon-poisonrespng' },
  { file: 'frost', usedFor: 'Frost buildup', original: 'Icon-wp_frost' },
];

export const ICON_OWNER = 'FromSoftware / Bandai Namco Entertainment';
export const ICON_CHANGES = 'None. Files are unchanged, only renamed.';
