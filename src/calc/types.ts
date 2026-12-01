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
