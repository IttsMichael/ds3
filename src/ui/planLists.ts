import { ammo, armor, covenants, items, otherBuffs, spells, weaponBuffs } from '../data';
import type { BuildData } from './buildCode';

const SCHOOLS = [['sorcery', 'Sorceries'], ['miracle', 'Miracles'], ['pyromancy', 'Pyromancies']] as const;

/** Every spell, by game order. */
export const SPELLS = [...spells].sort((a, b) => a.sortId - b.sortId);
export const SPELL_OPTIONS = SCHOOLS.map(([school, group]) => ({
  group,
  options: SPELLS.filter((s) => s.school === school).map((s) => ({ value: String(s.id), label: s.name })),
}));

/** Buff items keep their duration from the Buffs data (by name). */
const buffItems = [
  ...weaponBuffs.filter((b) => b.kind === 'consumable'),
  ...otherBuffs.filter((b) => b.kind === 'item'),
];
const buffSpells = [
  ...weaponBuffs.filter((b) => b.kind !== 'consumable'),
  ...otherBuffs.filter((b) => b.kind !== 'item' && b.kind !== 'weapon art'),
];
const duration = new Map(buffItems.map((b) => [b.name, b.duration]));
export const ITEMS = [...items].sort((a, b) => a.sortId - b.sortId).map((i) => ({ ...i, duration: duration.get(i.name) ?? 0 }));
export const ITEM_OPTIONS = ITEMS.map((i) => ({ value: String(i.id), label: i.name }));

const idByName = (list: { id: number; name: string }[]) => new Map(list.map((x) => [x.name, x.id]));
/** Old links (before version 4) stored the buff's SpEffect id. */
const legacy = (buffs: { spEffectId: number; name: string }[], list: { id: number; name: string }[]) => {
  const byName = idByName(list);
  return new Map(buffs.flatMap((b) => (byName.has(b.name) ? [[b.spEffectId, byName.get(b.name)!] as [number, number]] : [])));
};

export const ARMOR_SLOT_KEYS = ['head', 'chest', 'hands', 'legs'] as const;

/** What a share link may contain. */
export const LINK_DATA: Omit<BuildData, 'classes' | 'weapons' | 'rings'> = {
  spellIds: new Set(spells.map((s) => s.id)),
  itemIds: new Set(items.map((i) => i.id)),
  legacySpells: legacy(buffSpells, spells),
  legacyItems: legacy(buffItems, items),
  armorIds: ARMOR_SLOT_KEYS.map((slot) => new Set(armor.filter((a) => a.slot === slot).map((a) => a.id))),
  arrowIds: new Set(ammo.filter((a) => a.kind !== 'bolt').map((a) => a.id)),
  boltIds: new Set(ammo.filter((a) => a.kind === 'bolt').map((a) => a.id)),
  covenantIds: new Set(covenants.map((c) => c.id)),
};
