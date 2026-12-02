import { describe, expect, it } from 'vitest';
import { createCombat, takeExtraAction, beginNextRound } from './combat.ts';
import { createHero } from './hero.ts';
import { adjustResourceChange, heroEffects, repeatWoundOutcome } from './variantRules.ts';
import type { Hero } from './types.ts';

const plain: Hero = createHero({ name: 'Plain' });
const lord: Hero = {
  ...createHero({ name: 'Lord' }),
  variant: {
    name: 'Old One',
    rules: [],
    effects: { extraMainActions: 1, halveEnduranceLoss: true, halveFatigueGain: true, resilientWounds: true },
  },
};

describe('variant resource rules', () => {
  it('leaves ordinary heroes alone', () => {
    expect(adjustResourceChange(plain, 'endurance', -5, { injury: true })).toEqual({ delta: -5, note: null });
    expect(heroEffects(plain).extraMainActions).toBe(0);
  });

  it('halves Endurance lost to injury, rounding up, but not other losses', () => {
    expect(adjustResourceChange(lord, 'endurance', -5, { injury: true }).delta).toBe(-3);
    expect(adjustResourceChange(lord, 'endurance', -5, { injury: false }).delta).toBe(-5);
    expect(adjustResourceChange(lord, 'endurance', 4, { injury: true }).delta).toBe(4);
  });

  it('halves Fatigue gains, never losses', () => {
    const r = adjustResourceChange(lord, 'fatigue', 3);
    expect(r.delta).toBe(2);
    expect(r.note).toContain('Old One');
    expect(adjustResourceChange(lord, 'fatigue', -3).delta).toBe(-3);
  });
});

describe('a further Wound for a resilient hero', () => {
  it('reads the Feat die', () => {
    expect(repeatWoundOutcome('rune')).toEqual({ kind: 'unharmed' });
    expect(repeatWoundOutcome('eye')).toEqual({ kind: 'dying' });
    expect(repeatWoundOutcome(7)).toEqual({ kind: 'endurance', amount: 7 });
  });
});

describe('extra main actions', () => {
  it('rerun the turn for the same hero and reset each round', () => {
    let combat = createCombat({ name: 'Ambush', stepTemplateId: 't', heroIds: [lord.id] });
    combat = { ...combat, currentStepIndex: 3 };
    combat = takeExtraAction(combat, lord.id);
    expect(combat.currentStepIndex).toBe(0);
    expect(combat.extraActionsTaken[lord.id]).toBe(1);
    expect(beginNextRound({ ...combat, betweenRounds: true }).extraActionsTaken).toEqual({});
  });
});
