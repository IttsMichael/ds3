export type DamageType = 'physical' | 'magic' | 'fire' | 'lightning' | 'dark';

export type ScalingStat = 'str' | 'dex' | 'int' | 'fth' | 'lck';

export type DamageValues = Record<DamageType, number>;

export type ScalingValues = Record<ScalingStat, number>;

export interface Stats {
  str: number;
  dex: number;
  int: number;
  fth: number;
  lck: number;
}

export interface InfusionData {
  baseDamage: DamageValues;
  scaling: ScalingValues;
  reinforceId: number;
  calcCorrectGraphIds: DamageValues;
  attackElementCorrectId: number;
  buffable: boolean;
  /** Index = upgrade level; before luck scaling. */
  statusByLevel: StatusValues[];
}

export type StatusType = 'bleed' | 'poison' | 'frost';

export type StatusValues = Partial<Record<StatusType, number>>;

export interface Weapon {
  id: number;
  name: string;
  slug: string;
  weaponType: string;
  sortId: number;
  weight: number;
  maxUpgrade: number;
  /** Paired weapons (fists, claws, twin weapons): two-handing gives no STR bonus. */
  paired: boolean;
  /** Default physical damage type (0 standard, 1 slash, 2 strike, 3 thrust), from the weapon's type flags. */
  physType: PhysType;
  buffable: boolean;
  castsSpells: boolean;
  casts: SpellKind[];
  requirements: { str: number; dex: number; int: number; fth: number };
  infusions: Record<string, InfusionData>;
}

export type SpellKind = 'sorcery' | 'miracle' | 'pyromancy';

export interface WeaponBuff {
  name: string;
  slug: string;
  spEffectId: number;
  kind: 'consumable' | SpellKind;
  /** Element of the added AR; null for Blessed Weapon (physical rate only). */
  element: Exclude<DamageType, 'physical'> | null;
  base: number;
  /** Multiplier on physical AR. */
  physRate: number;
  /** Added AR scales with the catalyst's INT / FTH spell buff term. */
  scalesInt: boolean;
  scalesFth: boolean;
  /** Seconds. */
  duration: number;
  requirements: { int: number; fth: number };
  status: { type: StatusType; buildup: number } | null;
  fpCost: number | null;
  slots: number | null;
}

/** Per-element rates (1 = unchanged). */
export type ElementRates = Record<DamageType, number>;

export type BuffEffect =
  /** Damage dealt multiplier; multiplayer = the other value in the data (likely PvP, unverified). */
  | { kind: 'damageDealt'; rates: ElementRates; multiplayer: ElementRates | null }
  | { kind: 'attackRate'; rates: ElementRates }
  | { kind: 'flatAttack'; element: Exclude<DamageType, 'physical'>; value: number }
  | { kind: 'damageTaken'; rates: ElementRates; multiplayer: ElementRates | null }
  | { kind: 'guardTaken'; rates: ElementRates; multiplayer: null }
  | { kind: 'guardStability'; rate: number }
  /** amount HP every interval seconds. */
  | { kind: 'hpRegen'; amount: number; interval: number }
  /** percent of max HP lost every interval seconds. */
  | { kind: 'hpDrain'; percent: number; interval: number }
  | { kind: 'staminaRegen'; value: number }
  | { kind: 'itemDiscovery'; value: number }
  | { kind: 'sight'; value: number }
  | { kind: 'silent' };

export interface OtherBuff {
  name: string;
  slug: string;
  spEffectId: number;
  kind: SpellKind | 'item' | 'weapon art';
  category: 'damage' | 'weapon' | 'defense' | 'regen' | 'utility';
  /** Weapon arts: skill name in weaponNotes, or the one weapon's name. */
  skill: string | null;
  /** Seconds; -1 until cancelled, 0 until triggered. */
  duration: number;
  effects: BuffEffect[];
  requirements: { int: number; fth: number };
  fpCost: number | null;
  slots: number | null;
}

export type RingOnlyEffect =
  | { kind: 'stat'; stat: string; value: number }
  /** Multipliers: max HP, stamina, equip load, buff duration, souls, Estus, blocked stamina damage, skill FP cost. */
  | { kind: 'maxHp' | 'maxStamina' | 'equipLoad' | 'buffDuration' | 'souls' | 'estusHp' | 'estusFp' | 'guardStaminaDamage' | 'artCost' | 'spellCost' | 'spellDamage' | 'backstabTaken'; rate: number }
  | { kind: 'poise' | 'castSpeed' | 'slots' | 'bowRange'; value: number }
  | { kind: 'killHeal'; amount: number }
  | { kind: 'aggro' };

export type RingEffect = BuffEffect | RingOnlyEffect;

export interface RingInfo {
  name: string;
  slug: string;
  sortId: number;
  versions: {
    id: number;
    name: string;
    /** 0 base, 1-3 for +1..+3. */
    level: number;
    weight: number;
    spEffectId: number;
    condition: string | null;
    effects: RingEffect[];
  }[];
}

export interface Ring {
  id: number;
  name: string;
  slug: string;
  weight: number;
  spEffectId: number;
  effects: Record<string, number>;
}

export interface CalcCorrectGraphEntry {
  maxVal: [number, number, number, number, number];
  maxGrowVal: [number, number, number, number, number];
  adjPt: [number, number, number, number, number];
}

export interface ReinforceEntry {
  atkRates: DamageValues;
  scalingRates: ScalingValues;
}

export type AttackElementCorrectEntry = Record<DamageType, Record<ScalingStat, boolean>>;

export interface LookupTables {
  calcCorrectGraph: Record<string, CalcCorrectGraphEntry>;
  reinforceParamWeapon: Record<string, ReinforceEntry>;
  attackElementCorrect: Record<string, AttackElementCorrectEntry>;
  attackChains: Record<string, Partial<Record<ChainName, AttackChain>>>;
}

export interface AttackStep {
  /** Frames (60 fps) from the start of the attack until the next one can start: best estimate. */
  frames: number;
  /** Earliest and latest possible value of `frames` (equal when exact). */
  framesMin: number;
  framesMax: number;
  /** Motion values per hit, in percent: [physical, magic, fire, lightning, dark]. */
  hits: number[][];
}

export type ChainName = 'oneHandR1' | 'oneHandR2' | 'twoHandR1' | 'twoHandR2' | 'dualL1';

export type ChainUncertainty = 'weight' | 'loop' | 'hits';

/** A chain of attacks; `loop` (step indices) is what repeats in sustained attacking. */
export interface AttackChain {
  twoHanded: boolean;
  steps: AttackStep[];
  loop: number[];
  /** Other possible loops, when the follow-up order is not known for certain. */
  altLoops: number[][];
  uncertain: ChainUncertainty[];
}

/** Physical damage type of a hit: 0 standard, 1 slash, 2 strike, 3 thrust. */
export type PhysType = 0 | 1 | 2 | 3;

export interface Enemy {
  name: string;
  boss?: boolean;
  /** Defense per damage type: [physical, magic, fire, lightning, dark]. */
  defense: number[];
  /**
   * Damage taken multiplier (1 - absorption):
   * [standard, slash, strike, thrust, magic, fire, lightning, dark].
   */
  multiplier: number[];
}

export type ArmorSlot = 'head' | 'chest' | 'hands' | 'legs';

/** cutRates and poiseRate are multipliers: 0.84 = 16% absorbed. */
export interface Armor {
  id: number;
  name: string;
  slug: string;
  slot: ArmorSlot;
  sortId: number;
  weight: number;
  poiseRate: number;
  cutRates: Record<'physical' | 'strike' | 'slash' | 'thrust' | 'magic' | 'fire' | 'lightning' | 'dark', number>;
  resist: Record<'bleed' | 'poison' | 'frost' | 'curse', number>;
  durability: number;
  spEffectIds: number[];
  effects: unknown[];
}

export interface Ammo {
  id: number;
  name: string;
  slug: string;
  kind: 'arrow' | 'greatarrow' | 'bolt';
  sortId: number;
  weight: number;
  damage: Record<'physical' | 'magic' | 'fire' | 'lightning' | 'dark', number>;
  physType: string | null;
  status: Partial<Record<'bleed' | 'poison' | 'frost', number>>;
  dragonslayer: boolean;
  maxCount: number;
}

export interface Covenant {
  id: number;
  name: string;
  slug: string;
  sortId: number;
  spEffectId: number;
  effects: unknown[];
}

export interface Spell {
  id: number;
  name: string;
  slug: string;
  school: 'sorcery' | 'miracle' | 'pyromancy';
  sortId: number;
  fp: number;
  slots: number;
  int: number;
  fth: number;
}

export interface QuickItem {
  id: number;
  name: string;
  slug: string;
  sortId: number;
  weight: number;
  maxCount: number;
  /** Uses a throwing animation (EquipParamGoods goodsUseAnim). */
  throwable: boolean;
}
