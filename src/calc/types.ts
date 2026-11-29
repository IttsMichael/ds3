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
  /** Can take resins and weapon buff spells. */
  buffable: boolean;
  /** Can cast sorceries, miracles or pyromancies (has a spell buff). */
  castsSpells: boolean;
  requirements: { str: number; dex: number; int: number; fth: number };
  infusions: Record<string, InfusionData>;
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
}
