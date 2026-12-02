/** Damage types in DS3. */
export type DamageType = 'physical' | 'magic' | 'fire' | 'lightning' | 'dark';

/** Scaling stats. */
export type ScalingStat = 'str' | 'dex' | 'int' | 'fth' | 'lck';

/** All damage types as a record. */
export type DamageValues = Record<DamageType, number>;

/** Scaling coefficients per stat. */
export type ScalingValues = Record<ScalingStat, number>;

/** Player stats relevant to damage calculation. */
export interface Stats {
  str: number;
  dex: number;
  int: number;
  fth: number;
  lck: number;
}

/** One infusion variant of a weapon. */
export interface InfusionData {
  baseDamage: DamageValues;
  scaling: ScalingValues;
  reinforceId: number;
  calcCorrectGraphIds: DamageValues;
  attackElementCorrectId: number;
  /** Can take resins and buff spells (isEnhance; elemental infusions can't). */
  buffable: boolean;
  /** Base status buildup per upgrade level (index = level), before luck scaling. */
  statusByLevel: StatusValues[];
}

/** Status effects that weapons build up. */
export type StatusType = 'bleed' | 'poison' | 'frost';

/** Status buildup values; missing = none. */
export type StatusValues = Partial<Record<StatusType, number>>;

/** A weapon with all its infusion variants. */
export interface Weapon {
  id: number;
  name: string;
  slug: string;
  weaponType: string;
  /** In-game menu order. */
  sortId: number;
  weight: number;
  /** Highest upgrade level (10 for regular weapons, 5 for unique/boss weapons). */
  maxUpgrade: number;
  /** Paired weapons (fists, claws, twin weapons): two-handing gives no STR bonus. */
  paired: boolean;
  /** Default physical damage type (0 standard, 1 slash, 2 strike, 3 thrust), from the weapon's type flags. */
  physType: PhysType;
  /** Uninfused version can take resins and weapon buff spells (see InfusionData.buffable). */
  buffable: boolean;
  /** Can cast sorceries, miracles or pyromancies (has a spell buff). */
  castsSpells: boolean;
  /** Spell kinds it casts. */
  casts: SpellKind[];
  requirements: { str: number; dex: number; int: number; fth: number };
  infusions: Record<string, InfusionData>;
}

export type SpellKind = 'sorcery' | 'miracle' | 'pyromancy';

/** A resin, bundle or buff spell (data/weaponBuffs.json). */
export interface WeaponBuff {
  name: string;
  slug: string;
  spEffectId: number;
  kind: 'consumable' | SpellKind;
  /** Element of the added AR; null for Blessed Weapon (physical rate only). */
  element: Exclude<DamageType, 'physical'> | null;
  base: number;
  /** Multiplier on physical AR (Blessed Weapon 1.075). */
  physRate: number;
  /** Added AR scales with the catalyst's INT / FTH spell buff term. */
  scalesInt: boolean;
  scalesFth: boolean;
  /** Seconds. */
  duration: number;
  /** Spell requirements (0 for consumables). */
  requirements: { int: number; fth: number };
  /** Status buildup per hit (Rotten Pine Resin, Carthus Rouge, Frozen Weapon). */
  status: { type: StatusType; buildup: number } | null;
  /** Spells only: FP cost and attunement slots. */
  fpCost: number | null;
  slots: number | null;
}

/** Per-element rates (1 = unchanged). */
export type ElementRates = Record<DamageType, number>;

/** One effect of an info-only buff, read from SpEffectParam (see build_data.py _buff_effects). */
export type BuffEffect =
  /** Damage dealt multiplier; multiplayer = the other value in the data (likely PvP, unverified). */
  | { kind: 'damageDealt'; rates: ElementRates; multiplayer: ElementRates | null }
  /** Attack power multiplier (weapon art buffs). */
  | { kind: 'attackRate'; rates: ElementRates }
  | { kind: 'flatAttack'; element: Exclude<DamageType, 'physical'>; value: number }
  /** Damage taken multiplier. */
  | { kind: 'damageTaken'; rates: ElementRates; multiplayer: ElementRates | null }
  /** Damage taken through a block (shield buffs). */
  | { kind: 'guardTaken'; rates: ElementRates; multiplayer: null }
  | { kind: 'guardStability'; rate: number }
  /** amount HP every interval seconds. */
  | { kind: 'hpRegen'; amount: number; interval: number }
  /** percent of max HP lost every interval seconds. */
  | { kind: 'hpDrain'; percent: number; interval: number }
  /** Extra stamina per second. */
  | { kind: 'staminaRegen'; value: number }
  | { kind: 'itemDiscovery'; value: number }
  /** sightSearchEnemyCut: how much enemy sight is cut (game value). */
  | { kind: 'sight'; value: number }
  | { kind: 'silent' };

/** Body, defense, regen and utility buffs: info page only, never the calculator (data/otherBuffs.json). */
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

/** Ring-only effects, read from SpEffectParam (build_data.py _ring_effects). */
export type RingOnlyEffect =
  | { kind: 'stat'; stat: string; value: number }
  /** Multipliers: max HP, stamina, equip load, buff duration, souls, Estus, blocked stamina damage, skill FP cost. */
  | { kind: 'maxHp' | 'maxStamina' | 'equipLoad' | 'buffDuration' | 'souls' | 'estusHp' | 'estusFp' | 'guardStaminaDamage' | 'artCost' | 'spellCost' | 'spellDamage' | 'backstabTaken'; rate: number }
  | { kind: 'poise' | 'castSpeed' | 'slots' | 'bowRange'; value: number }
  | { kind: 'killHeal'; amount: number }
  | { kind: 'aggro' };

export type RingEffect = BuffEffect | RingOnlyEffect;

/** One ring with its NG+ versions (data/ringInfo.json), for the Rings page only. */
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
    /** e.g. "HP below 20%". */
    condition: string | null;
    effects: RingEffect[];
  }[];
}

/** A ring. */
export interface Ring {
  id: number;
  name: string;
  slug: string;
  weight: number;
  spEffectId: number;
  effects: Record<string, number>;
}

/** CalcCorrectGraph entry — piecewise scaling curve. */
export interface CalcCorrectGraphEntry {
  maxVal: [number, number, number, number, number];
  maxGrowVal: [number, number, number, number, number];
  adjPt: [number, number, number, number, number];
}

/** ReinforceParamWeapon entry — per-upgrade-level multipliers. */
export interface ReinforceEntry {
  atkRates: DamageValues;
  scalingRates: ScalingValues;
}

/** AttackElementCorrect entry — which stats scale which damage types. */
export type AttackElementCorrectEntry = Record<DamageType, Record<ScalingStat, boolean>>;

/** All lookup tables needed for AR calculation. */
export interface LookupTables {
  calcCorrectGraph: Record<string, CalcCorrectGraphEntry>;
  reinforceParamWeapon: Record<string, ReinforceEntry>;
  attackElementCorrect: Record<string, AttackElementCorrectEntry>;
  /** Attack chains per base weapon id, for DPS (data/attackChains.json). */
  attackChains: Record<string, Partial<Record<ChainName, AttackChain>>>;
}

/** One attack of a chain (data/attackChains.json). */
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

/** Why a chain's timing is not exact. */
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

/** A target for DPS (data/enemies.json, or set by hand). */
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

/** armor.json: cutRates are damage multipliers (0.84 = 16% absorbed), poiseRate likewise. */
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

/** ammo.json */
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

/** covenants.json */
export interface Covenant {
  id: number;
  name: string;
  slug: string;
  sortId: number;
  spEffectId: number;
  effects: unknown[];
}

/** spells.json: every spell, with its FP cost, attunement slots and requirements. */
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

/** items.json: quick items. */
export interface QuickItem {
  id: number;
  name: string;
  slug: string;
  sortId: number;
  weight: number;
  maxCount: number;
}
