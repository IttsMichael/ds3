import { EMPTY, type InventoryItem, type SaveCharacter } from './character';

/** Equipment slots the editor can change (indexes into the 22 stored slots, see character.ts). */
export const EDITABLE_SLOTS = [
  { slot: 1, label: 'R1', kind: 'weapon' },
  { slot: 3, label: 'R2', kind: 'weapon' },
  { slot: 5, label: 'R3', kind: 'weapon' },
  { slot: 0, label: 'L1', kind: 'weapon' },
  { slot: 2, label: 'L2', kind: 'weapon' },
  { slot: 4, label: 'L3', kind: 'weapon' },
  { slot: 12, label: 'Head', kind: 'head' },
  { slot: 13, label: 'Chest', kind: 'chest' },
  { slot: 14, label: 'Hands', kind: 'hands' },
  { slot: 15, label: 'Legs', kind: 'legs' },
  { slot: 17, label: 'Ring 1', kind: 'ring' },
  { slot: 18, label: 'Ring 2', kind: 'ring' },
  { slot: 19, label: 'Ring 3', kind: 'ring' },
  { slot: 20, label: 'Ring 4', kind: 'ring' },
] as const;

export type SlotKind = (typeof EDITABLE_SLOTS)[number]['kind'];

export interface EquipData {
  /** Plain armor id → part. */
  armorParts: Map<number, string>;
  /** Ring id → ring name without the +N (versions of one ring cannot be worn together). */
  ringFamilies: Map<number, string>;
  /**
   * Rings whose effects change stats, max HP/stamina or attunement slots. The save stores max
   * HP/FP/stamina and the game keeps them on load, so these are not changed yet.
   */
  lockedRings: Set<number>;
  /** Arrow and bolt ids (they are weapons in the save, but go in the ammo slots). */
  ammoIds: Set<number>;
}

export interface EquipChange {
  equipSlot: number;
  row: number;
}

const FISTS = 110000;
const plainId = (i: InventoryItem) => i.id & 0x0fffffff;
const category = (i: InventoryItem) => i.handle >>> 28;

function fits(i: InventoryItem, kind: SlotKind, data: EquipData): boolean {
  const id = plainId(i);
  if (kind === 'weapon') return category(i) === 0x8 && id !== FISTS && !data.ammoIds.has(id - (id % 100));
  if (kind === 'ring') return category(i) === 0xa && data.ringFamilies.has(id);
  return category(i) === 0x9 && data.armorParts.get(id) === kind;
}

/** Inventory items that can go in a slot (each copy separately: every copy has its own handle). */
export function slotOptions(c: SaveCharacter, kind: SlotKind, data: EquipData): InventoryItem[] {
  return c.inventory.filter((i) => fits(i, kind, data));
}

/** Why the changes cannot be written; empty when they can. */
export function checkEquipment(c: SaveCharacter, changes: EquipChange[], data: EquipData): string[] {
  const problems: string[] = [];
  const handles = [...c.handles];
  const ids = handles.map((_, k) => equippedId(c, k));
  for (const { equipSlot, row } of changes) {
    const def = EDITABLE_SLOTS.find((s) => s.slot === equipSlot);
    const item = c.inventory.find((i) => i.row === row);
    if (!def) { problems.push(`Slot ${equipSlot} cannot be changed.`); continue; }
    if (!item || !fits(item, def.kind, data)) { problems.push(`${def.label}: that item does not fit or is not owned.`); continue; }
    if (def.kind === 'ring') {
      if (data.lockedRings.has(ids[equipSlot])) problems.push(`${def.label}: the equipped ring changes stats, HP, FP, stamina or attunement slots, so it cannot be swapped here yet.`);
      if (data.lockedRings.has(plainId(item))) problems.push(`${def.label}: that ring changes stats, HP, FP, stamina or attunement slots, so it cannot be equipped here yet.`);
    }
    handles[equipSlot] = item.handle;
    ids[equipSlot] = plainId(item);
  }
  const seen = new Set<number>();
  EDITABLE_SLOTS.forEach(({ slot, label }) => {
    const h = handles[slot];
    // An empty hand holds Fists; they are not offered here.
    if (!h || ids[slot] === FISTS) return;
    if (seen.has(h)) problems.push(`${label}: that item is already equipped in another slot.`);
    seen.add(h);
  });
  const families = EDITABLE_SLOTS.filter((s) => s.kind === 'ring').map((s) => data.ringFamilies.get(ids[s.slot])).filter(Boolean);
  if (new Set(families).size !== families.length) problems.push('Two versions of the same ring cannot be worn together.');
  return problems;
}

function equippedId(c: SaveCharacter, k: number): number {
  const item = c.inventory.find((i) => i.handle === c.handles[k]);
  return item ? plainId(item) : EMPTY;
}

const LOCKED_KINDS = new Set(['maxHp', 'maxStamina', 'stat', 'slots']);

export function buildEquipData(
  ringInfo: { name: string; versions: { id: number; effects: { kind: string }[] }[] }[],
  armor: { id: number; slot: string }[],
  ammo: { id: number }[],
): EquipData {
  return {
    armorParts: new Map(armor.map((a) => [a.id, a.slot])),
    ringFamilies: new Map(ringInfo.flatMap((r) => r.versions.map((v) => [v.id, r.name] as const))),
    lockedRings: new Set(ringInfo.filter((r) => r.versions.some((v) => v.effects.some((e) => LOCKED_KINDS.has(e.kind)))).flatMap((r) => r.versions.map((v) => v.id))),
    ammoIds: new Set(ammo.map((a) => a.id)),
  };
}
