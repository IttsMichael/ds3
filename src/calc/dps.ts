import { DAMAGE_TYPES, calculateAR } from './ar';
import { hitDamage, NO_DEFENSE } from './defense';
import type { AttackChain, AttackStep, ChainName, DamageValues, Enemy, LookupTables, Stats, Weapon } from './types';

export const FRAMES_PER_SECOND = 60;

export interface ChainDps {
  /** Damage per second, repeating the chain's loop: best estimate. */
  dps: number;
  /** Lowest and highest possible DPS (equal when the timing is exact). */
  dpsMin: number;
  dpsMax: number;
  /** Damage of one pass through the loop. */
  damage: number;
  /** Duration of one pass, in seconds (best estimate). */
  seconds: number;
}

function stepDamage(ar: number[], step: AttackStep, enemy: Enemy): number {
  return step.hits.reduce((sum, mv) => sum + hitDamage(ar, mv, enemy), 0);
}

/**
 * Sustained damage per second of an attack chain against an enemy:
 *   hit damage = Σ_d defense curve(AR_d × motionValue_d / 100, defense_d) × multiplier
 *                (see defense.ts; without defense simply AR_d × motionValue_d / 100)
 *   DPS        = Σ damage over the loop / (Σ loop step frames / 60)
 * Only the loop counts (e.g. R1 2-3-2-3: the first R1 is not repeated). A
 * step lasts until the first frame the next attack can start, so DPS assumes
 * every next input is buffered. The range covers each step's possible frames
 * and the alternative loops.
 *
 * Sources: chain order from the game's behavior script, frames and motion
 * values from the game files (extract/build_data.py); method after
 * heyobi/ds3-frame-dps (MIT). Checked against community frame data and
 * motion values, not in game.
 */
export function chainDps(arValues: DamageValues, chain: AttackChain, enemy: Enemy = NO_DEFENSE): ChainDps {
  const ar = DAMAGE_TYPES.map((t) => arValues[t]);
  const rate = (loop: number[], frames: (s: AttackStep) => number) => {
    const steps = loop.map((i) => chain.steps[i]);
    const damage = steps.reduce((sum, s) => sum + stepDamage(ar, s, enemy), 0);
    const seconds = steps.reduce((sum, s) => sum + frames(s), 0) / FRAMES_PER_SECOND;
    return { damage, seconds, dps: damage / seconds };
  };
  const best = rate(chain.loop, (s) => s.frames);
  const loops = [chain.loop, ...chain.altLoops];
  return {
    dps: best.dps,
    dpsMin: Math.min(...loops.map((l) => rate(l, (s) => s.framesMax).dps)),
    dpsMax: Math.max(...loops.map((l) => rate(l, (s) => s.framesMin).dps)),
    damage: best.damage,
    seconds: best.seconds,
  };
}

export interface BestDps extends ChainDps {
  chain: ChainName;
  /** True when the timing is known exactly (the range rounds to one value). */
  exact: boolean;
}

/**
 * The highest sustained DPS of any attack chain of this weapon and infusion
 * against the enemy (by best estimate), each chain with its own grip. Null if the weapon has no
 * chains (catalysts, bows).
 */
export function bestDps(
  weapon: Weapon,
  infusion: string,
  stats: Stats,
  upgradeLevel: number,
  tables: LookupTables,
  enemy: Enemy = NO_DEFENSE,
): BestDps | null {
  const chains = tables.attackChains[String(weapon.id)] ?? {};
  let best: BestDps | null = null;
  for (const [name, chain] of Object.entries(chains) as [ChainName, AttackChain][]) {
    const ar = calculateAR(weapon, infusion, stats, upgradeLevel, chain.twoHanded, tables).exact;
    const d = chainDps(ar, chain, enemy);
    if (!best || d.dps > best.dps) {
      best = { ...d, chain: name, exact: Math.round(d.dpsMin) === Math.round(d.dpsMax) };
    }
  }
  return best;
}
