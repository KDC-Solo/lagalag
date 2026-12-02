// Applying a hero variant's mechanical rules (VariantEffects, e.g. the
// Elf-lord's) at the points in play where they bite. The rules themselves
// come from the player's pack; this module only knows how each named
// effect changes a number.

import { halveRoundUp, NO_VARIANT_EFFECTS, type VariantEffects } from './creation.ts';
import type { FeatDieFace } from './dice.ts';
import type { Hero } from './types.ts';

export function heroEffects(hero: Hero | undefined): VariantEffects {
  return hero?.variant?.effects ?? NO_VARIANT_EFFECTS;
}

export interface AdjustedChange {
  delta: number;
  /** Plain words for what changed and why, or null if nothing did. */
  note: string | null;
}

/**
 * The resource change a hero actually takes. Endurance losses are halved
 * only when they come from an attack or injury (`injury`), since the rule
 * names those sources; Fatigue gains are halved whatever their source.
 */
export function adjustResourceChange(
  hero: Hero | undefined,
  field: string,
  delta: number,
  options: { injury?: boolean } = {},
): AdjustedChange {
  const effects = heroEffects(hero);
  const who = hero?.variant?.name ?? '';
  if (field === 'endurance' && delta < 0 && options.injury && effects.halveEnduranceLoss) {
    const halved = -halveRoundUp(-delta);
    return { delta: halved, note: `${-delta} halved to ${-halved} (${who})` };
  }
  if (field === 'fatigue' && delta > 0 && effects.halveFatigueGain) {
    const halved = halveRoundUp(delta);
    return { delta: halved, note: `${delta} halved to ${halved} (${who})` };
  }
  return { delta, note: null };
}

export type RepeatWoundOutcome =
  | { kind: 'unharmed' }
  | { kind: 'endurance'; amount: number }
  | { kind: 'dying' };

/** A further Wound for a hero with resilient wounds, read off the Feat die. */
export function repeatWoundOutcome(face: FeatDieFace): RepeatWoundOutcome {
  if (face === 'rune') return { kind: 'unharmed' };
  if (face === 'eye') return { kind: 'dying' };
  return { kind: 'endurance', amount: face };
}
