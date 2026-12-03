// The skill-roll dice engine (F1.6–F1.9, F1.11, F1.12). Resolution is a pure
// function over already-known face values — deciding *what* the faces are is
// a separate concern (rollFeatDie/rollSuccessDie for app-rolls mode; UI
// tap-selection for player-rolls/hybrid) so that F1.13 holds: interpretation,
// degrees of success, and logging behave identically regardless of input
// mode, which only changes where the numbers come from.

import { randomInt } from './random.ts';

export type FeatDieFace = number | 'eye' | 'rune'; // number is 1-10
export type SuccessDieFace = 1 | 2 | 3 | 4 | 5 | 6;
export type FavourMode = 'normal' | 'favoured' | 'ill-favoured';
export type DegreeOfSuccess = 'none' | 'success' | 'great' | 'extraordinary';

/**
 * F1.5/F1.6 (D8): TN = 20 − Attribute in standard company play; TN = 18 −
 * Attribute when the solo adjustment is active (company of exactly one).
 */
export function targetNumber(attributeValue: number, companySize: number): number {
  const base = companySize === 1 ? 18 : 20;
  return base - attributeValue;
}

function featDieRank(face: FeatDieFace): number {
  if (face === 'eye') return -1; // worst possible outcome
  if (face === 'rune') return 11; // best possible outcome (auto success)
  return face;
}

function pickFeatDie(
  dice: FeatDieFace[],
  favourMode: FavourMode,
): { used: FeatDieFace; discarded?: FeatDieFace } {
  if (dice.length === 1) return { used: dice[0] };
  const [a, b] = dice;
  const wantHigher = favourMode !== 'ill-favoured'; // favoured or (defensively) normal-with-2
  const aWins = wantHigher ? featDieRank(a) >= featDieRank(b) : featDieRank(a) <= featDieRank(b);
  return aWins ? { used: a, discarded: b } : { used: b, discarded: a };
}

export interface SkillRollInput {
  /** One die normally; two when favoured or ill-favoured (F1.9). */
  featDice: FeatDieFace[];
  favourMode: FavourMode;
  /** Length should equal the skill rank; may be empty for a rank-0 skill. */
  successDice: SuccessDieFace[];
  targetNumber: number;
  /** Weary (F1.9, F1.15): Success dice showing 1–3 count as zero. Scoped to
   * Success dice only, not the Feat die, which already has its own special
   * faces — check this against your book if the ruling differs. */
  weary?: boolean;
  /** Miserable (core p.137): an Eye on the Feat die is a failure, whatever
   * the total. Spending Hope is not here: it adds Success dice before the
   * roll (core p.18), so it is part of the dice rolled. */
  miserable?: boolean;
  /** Hope was spent for the roll's extra dice; recorded so the caller
   * can take the point (actions.ts, spendHopeIfUsed). */
  hopeSpent?: boolean;
}

export interface SkillRollResult {
  /** A point of Hope was spent on this roll and must be taken from the hero. */
  hopeSpent: boolean;
  featDieUsed: FeatDieFace;
  discardedFeatDie?: FeatDieFace;
  successDiceRolled: SuccessDieFace[];
  effectiveSuccessValues: number[];
  rune: boolean;
  eye: boolean;
  sixCount: number;
  total: number;
  targetNumber: number;
  success: boolean;
  degreeOfSuccess: DegreeOfSuccess;
}

export function resolveSkillRoll(input: SkillRollInput): SkillRollResult {
  const { used, discarded } = pickFeatDie(input.featDice, input.favourMode);
  const rune = used === 'rune';
  const eye = used === 'eye';
  const featNumeric = typeof used === 'number' ? used : 0; // eye and rune both contribute 0

  const effectiveSuccessValues: number[] = input.successDice.map((v) =>
    input.weary && v <= 3 ? 0 : v,
  );
  const sixCount = effectiveSuccessValues.filter((v) => v === 6).length;

  const successSum = effectiveSuccessValues.reduce((a, b) => a + b, 0);
  const total = featNumeric + successSum;

  // F1.7: rune is an automatic success regardless of total. Eye counts as
  // zero but does not itself force a failure — it's judged on the total
  // like any other roll, just handicapped.
  const success = rune ? true : eye && input.miserable ? false : total >= input.targetNumber;

  const degreeOfSuccess: DegreeOfSuccess = !success
    ? 'none'
    : sixCount >= 3
      ? 'extraordinary'
      : sixCount === 2
        ? 'great'
        : 'success';

  return {
    hopeSpent: input.hopeSpent ?? false,
    featDieUsed: used,
    discardedFeatDie: discarded,
    successDiceRolled: input.successDice,
    effectiveSuccessValues,
    rune,
    eye,
    sixCount,
    total,
    targetNumber: input.targetNumber,
    success,
    degreeOfSuccess,
  };
}

/** F1.11 — what to present before rolling, so the requirement is unambiguous
 * in player-rolls and hybrid modes. */
export interface RollRequirement {
  featDiceCount: 1 | 2;
  successDiceCount: number;
  targetNumber: number;
  favourMode: FavourMode;
  weary: boolean;
}

export function describeRollRequirement(params: {
  skillRank: number;
  attributeValue: number;
  companySize: number;
  favourMode: FavourMode;
  weary: boolean;
  /** Success-dice adjustment from circumstances — e.g. the Skirmish stance's
   * lost (1d) on ranged attacks (Strider Mode p.15, `combat.ts`) or Gain
   * Ground bonus dice. Never drops the pool below zero. */
  successDiceDelta?: number;
  /** Direct TN override (F5.7/N7) — e.g. a combat stance TN entered by the
   * player, replacing the attribute-derived formula. */
  targetNumberOverride?: number;
  /** Added to the attribute-derived TN — e.g. a Virtue lowering one TN by 1
   * passes -1. Ignored when the TN is overridden outright. */
  targetNumberModifier?: number;
}): RollRequirement {
  return {
    featDiceCount: params.favourMode === 'normal' ? 1 : 2,
    successDiceCount: Math.max(0, params.skillRank + (params.successDiceDelta ?? 0)),
    targetNumber:
      params.targetNumberOverride ??
      targetNumber(params.attributeValue, params.companySize) + (params.targetNumberModifier ?? 0),
    favourMode: params.favourMode,
    weary: params.weary,
  };
}

/** app-rolls mode only — player-rolls/hybrid get face values from the UI. */
export function rollFeatDie(): FeatDieFace {
  const n = randomInt(12); // 0..11, each face equally likely
  if (n === 10) return 'eye';
  if (n === 11) return 'rune';
  return n + 1;
}

export function rollSuccessDie(): SuccessDieFace {
  return (randomInt(6) + 1) as SuccessDieFace;
}

/**
 * The exact chance a roll succeeds, before it is made — so the player can
 * judge whether a point of Hope is worth spending. Same rules as
 * `resolveSkillRoll`: the Feat die's rune always succeeds, its Eye counts 0
 * (and fails outright when Miserable), the better/worse of two Feat dice
 * when Favoured/Ill-favoured, Success dice of 1-3 count 0 when Weary.
 */
export function successChance(req: RollRequirement, miserable = false): number {
  // Distribution of the Success dice total.
  let sums = [1];
  for (let i = 0; i < req.successDiceCount; i++) {
    const next: number[] = new Array(sums.length + 6).fill(0);
    sums.forEach((p, s) => {
      if (!p) return;
      for (let face = 1; face <= 6; face++) {
        const v = req.weary && face <= 3 ? 0 : face;
        next[s + v] += p / 6;
      }
    });
    sums = next;
  }
  const atLeast = (n: number) => sums.reduce((acc, p, s) => (s >= n ? acc + p : acc), 0);

  // Feat die faces by rank: 0 = Eye, 1-10, 11 = rune; each 1/12.
  const single = Array.from({ length: 12 }, () => 1 / 12);
  let feat = single;
  if (req.featDiceCount === 2) {
    feat = single.map((_, r) => {
      const le = (r + 1) / 12;
      const lt = r / 12;
      return req.favourMode === 'ill-favoured' ? (1 - lt) ** 2 - (1 - le) ** 2 : le ** 2 - lt ** 2;
    });
  }
  let chance = 0;
  feat.forEach((p, rank) => {
    if (rank === 11) chance += p;
    else if (rank === 0) chance += miserable ? 0 : p * atLeast(req.targetNumber);
    else chance += p * atLeast(req.targetNumber - rank);
  });
  return Math.min(1, Math.max(0, chance));
}
