import type {
  Weapon,
  Ring,
  CalcCorrectGraphEntry,
  ReinforceEntry,
  AttackElementCorrectEntry,
  LookupTables,
  AttackChain,
  ChainName,
  Enemy,
  WeaponBuff,
  OtherBuff,
  RingInfo,
  Armor,
  Ammo,
  Covenant,
  Spell,
  QuickItem,
} from './calc/types';

// JSON imports — these are bundled by Vite at build time.
// The files must exist before building; during development with
// placeholder data, `npm run dev` will hot-reload when they change.
import weaponsData from '../data/weapons.json';
import ringsData from '../data/rings.json';
import calcCorrectGraphData from '../data/calcCorrectGraph.json';
import reinforceData from '../data/reinforceParamWeapon.json';
import attackElementCorrectData from '../data/attackElementCorrect.json';
import attackChainsData from '../data/attackChains.json';
import enemiesData from '../data/enemies.json';
import weaponNotesData from '../data/weaponNotes.json';
import classesData from '../data/classes.json';
import weaponBuffsData from '../data/weaponBuffs.json';
import buffNotesData from '../data/buffNotes.json';
import otherBuffsData from '../data/otherBuffs.json';
import ringInfoData from '../data/ringInfo.json';
import ringNotesData from '../data/ringNotes.json';
import armorData from '../data/armor.json';
import ammoData from '../data/ammo.json';
import covenantsData from '../data/covenants.json';
import spellsData from '../data/spells.json';
import itemsData from '../data/items.json';
import type { StartingClass } from './calc/bestStats';

export const weapons: Weapon[] = weaponsData as unknown as Weapon[];
export const rings: Ring[] = ringsData as Ring[];

/** Repeatable attack chains per base weapon id, for DPS. */
export const attackChains = attackChainsData as unknown as Record<string, Partial<Record<ChainName, AttackChain>>>;

export const lookupTables: LookupTables = {
  calcCorrectGraph: calcCorrectGraphData as unknown as Record<string, CalcCorrectGraphEntry>,
  reinforceParamWeapon: reinforceData as unknown as Record<string, ReinforceEntry>,
  attackElementCorrect: attackElementCorrectData as unknown as Record<string, AttackElementCorrectEntry>,
  attackChains,
};

/** Bosses and enemies with their defense and absorption (NG). */
export const enemies = enemiesData as Enemy[];

export interface WeaponNote { summary: string; location: string; skill?: string; skillEffect?: string; upgrade?: string; wiki?: string }

/** Hand-written notes per weapon id. */
export const weaponNotes = weaponNotesData as unknown as Record<string, WeaponNote>;

/** Starting classes from CharaInitParam (Knight … Deprived). */
export const classes = classesData as StartingClass[];

/** Resins, bundles and buff spells that add attack rating. */
export const weaponBuffs = weaponBuffsData as WeaponBuff[];

/** effect: short list text for buffs whose effect isn't readable from the data. */
export interface BuffNote { summary: string; location: string; details?: string; effect?: string; wiki?: string }

/** Hand-written notes per buff, keyed by SpEffect id. */
export const buffNotes = buffNotesData as unknown as Record<string, BuffNote>;

/** Body, defense, regen and utility buffs, for the Buffs page only. */
export const otherBuffs = otherBuffsData as unknown as OtherBuff[];

/** Rings with their NG+ versions, for the Rings page. */
export const ringInfo = ringInfoData as unknown as RingInfo[];

/** locations: one per version (base first). wikiEffects: short effect per version for rings whose numbers aren't in the game data (from the wiki; not named on the site). */
export interface RingNote { category: string; summary: string; details?: string; locations: string[]; wikiEffects?: string[]; wiki?: string }

/** Hand-written notes per ring slug. */
export const ringNotes = ringNotesData as unknown as Record<string, RingNote>;

/** Armor pieces (Build planner). */
export const armor = armorData as unknown as Armor[];

/** Arrows, greatarrows and bolts (Build planner). */
export const ammo = ammoData as unknown as Ammo[];

/** Covenant items (Build planner). */
export const covenants = covenantsData as unknown as Covenant[];

/** All spells (Build planner). */
export const spells = spellsData as unknown as Spell[];

/** Quick items (Build planner). */
export const items = itemsData as unknown as QuickItem[];
