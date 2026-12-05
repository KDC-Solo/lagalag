import { describe, expect, it } from 'vitest';
import { createCombat, foeFromTemplate, type Combat, type Foe } from './combat.ts';
import {
  afterToughness,
  chooseFoeSpecials,
  dodgesAttack,
  hates,
  landBlowOnFoe,
  parseFellAbilities,
  planFoeAttack,
  planFoeProtection,
  relevantConditions,
  roundStartLosses,
  shrugsOffWound,
  willSpendHate,
  worseWoundFace,
  type FoeTactics,
} from './foeTactics.ts';
import { createHero } from './hero.ts';
import type { AdversaryTemplate } from './gear.ts';

// Invented foes. The abilities' names are game terms; their wording here is our own.
const base: AdversaryTemplate = {
  id: 'gnasher', name: 'Test Gnasher', attributeLevel: 5, endurance: 20, might: 1, hate: 3, parry: 1, armour: 2,
  attacks: [{ name: 'Claws', rating: 3, damage: 5, injury: 16, special: 'Pierce, Break Shield' }],
  fellAbilities: '', sourceReference: '',
};
const foe = (fell: string, patch: Partial<AdversaryTemplate> = {}): Foe => foeFromTemplate({ ...base, ...patch, fellAbilities: fell });
const fight = (f: Foe, tactics: FoeTactics = 'book'): Combat => createCombat({ name: 't', heroIds: ['h'], foes: [f], foeTactics: tactics });
const hero = createHero({ name: 'Wren', culture: 'Dwarves of the Test Hills' });

describe('reading Fell Abilities from a stat block', () => {
  it('skips the features before the first ability and knows the ones it plays', () => {
    const list = parseFellAbilities(
      "Grim, Sly. Its 'Hate' is Resolve. Snake-like Speed: costs a point, makes you miss. Odd Habit: does something only you can play. Hatred (Dwarves): it loathes them.",
    );
    expect(list.map((a) => a.name)).toEqual(['Snake-like Speed', 'Odd Habit', 'Hatred (Dwarves)']);
    expect(list.map((a) => a.key)).toEqual(['snake-like-speed', null, 'hatred']);
    expect(list[1].text).toBe('does something only you can play.');
    expect(list[2].target).toBe('Dwarves');
  });

  it('a hatred of Dwarves finds a hero of a Dwarf culture, and only them', () => {
    const f = foe('Hatred (Dwarves): it loathes them.');
    expect(hates(f, hero)).toBe(true);
    expect(hates(f, { ...hero, culture: 'Hobbits of the Test Shire' })).toBe(false);
  });
});

describe('how hard the foes play', () => {
  it('gentle never spends; by the book keeps the last point unless it saves its life; merciless spends it', () => {
    const last = { ...foe(''), hate: 1 };
    expect(willSpendHate('gentle', foe(''))).toBe(false);
    expect(willSpendHate('book', foe(''))).toBe(true);
    expect(willSpendHate('book', last)).toBe(false);
    expect(willSpendHate('book', last, true)).toBe(true);
    expect(willSpendHate('merciless', last)).toBe(true);
    // Never past Might in a round (core p.143).
    expect(willSpendHate('merciless', { ...foe(''), hateSpent: 1 })).toBe(false);
  });

  it('an attack gains a die for Hate, and Fierce makes it Favoured too', () => {
    expect(planFoeAttack(fight(foe('')), foe(''), hero)).toMatchObject({ hate: 1, extraDice: 1, favoured: false });
    const fierce = foe('Fierce: a die and a better roll.');
    expect(planFoeAttack(fight(fierce), fierce, hero)).toMatchObject({ hate: 1, extraDice: 1, favoured: true });
    expect(planFoeAttack(fight(fierce, 'gentle'), fierce, hero)).toMatchObject({ hate: 0, favoured: false });
  });

  it('darkness favours a denizen of the dark, and only when the fight is marked dark', () => {
    const lurker = foe('Denizen of the Dark: better in the dark.');
    const c = fight(lurker, 'gentle');
    expect(relevantConditions(c)).toEqual(['dark']);
    expect(planFoeAttack(c, lurker, hero).favoured).toBe(false);
    expect(planFoeAttack({ ...c, conditions: { ...c.conditions, dark: true } }, lurker, hero).favoured).toBe(true);
  });

  it('sixes go where they do something now, the rest on Heavy Blow; gentle foes take only Heavy Blows', () => {
    const claws = foe('').attacks[0];
    expect(chooseFoeSpecials('book', claws, 3, { face: 8, heroHasShield: true })).toEqual(['Pierce', 'Break Shield', 'Heavy Blow']);
    // Already a Piercing Blow, or too far off for +2 to reach 10: no Pierce. No shield: no Break Shield.
    expect(chooseFoeSpecials('book', claws, 2, { face: 'rune', heroHasShield: false })).toEqual(['Heavy Blow', 'Heavy Blow']);
    expect(chooseFoeSpecials('book', claws, 1, { face: 5, heroHasShield: false })).toEqual(['Heavy Blow']);
    expect(chooseFoeSpecials('gentle', claws, 2, { face: 8, heroHasShield: true })).toEqual(['Heavy Blow', 'Heavy Blow']);
  });
});

describe('the hero’s blows against tough foes', () => {
  it('Snake-like Speed spends Hate to spoil the attack, while it has Hate to spare', () => {
    const quick = foe('Snake-like Speed: costs a point, makes you miss.');
    expect(dodgesAttack(fight(quick), quick)).toBe(true);
    expect(dodgesAttack(fight({ ...quick, hate: 1 }), { ...quick, hate: 1 })).toBe(false);
  });

  it('Hideous Toughness turns a felling blow into a Piercing Blow, then sets its Endurance to half', () => {
    const troll = foe('Hideous Toughness: hard to fell, and unarmed blows do nothing.');
    const hit = landBlowOnFoe(fight(troll), troll.id, 25, false);
    expect(hit.forcePiercing).toBe(true);
    expect(hit.combat.foes[0].status).toBe('active');
    expect(afterToughness(hit.combat, troll.id).foes[0].endurance).toBe(10);
    // Bare hands do nothing.
    expect(landBlowOnFoe(fight(troll), troll.id, 5, true).combat.foes[0].endurance).toBe(20);
  });

  it('Deathless rises at full Endurance once, spending its last point if it must', () => {
    const wight = { ...foe('Deathless: hard to kill.'), hate: 1 };
    const hit = landBlowOnFoe(fight(wight), wight.id, 30, false);
    expect(hit.combat.foes[0]).toMatchObject({ status: 'active', endurance: 20, hate: 0 });
    // With no Hate left, it falls.
    expect(landBlowOnFoe(hit.combat, wight.id, 30, false).combat.foes[0].status).toBe('defeated');
    expect(shrugsOffWound(fight(wight), wight)).toBe(true);
    expect(shrugsOffWound(fight(wight, 'gentle'), wight)).toBe(false);
  });

  it('Thick Hide buys two dice on Protection; others one', () => {
    const hide = foe('Thick Hide: tough skin.');
    expect(planFoeProtection(fight(hide), hide, hero)).toMatchObject({ hate: 1, extraDice: 2 });
    expect(planFoeProtection(fight(foe('')), foe(''), hero)).toMatchObject({ hate: 1, extraDice: 1 });
  });
});

describe('round by round, and the wounds foes deal', () => {
  it('sunlight and fire cost the foes that fear them a point of Hate', () => {
    const orc = { ...foe('Hate Sunlight: dislikes the sun. Fear of Fire: dislikes flames.'), engaged: 'h' };
    const c = fight(orc);
    expect(roundStartLosses(c).notes).toEqual([]);
    const out = roundStartLosses({ ...c, conditions: { dark: false, sunlight: true, fire: true } });
    expect(out.combat.foes[0].hate).toBe(1);
    expect(out.notes).toHaveLength(2);
  });

  it('a Deadly Wound keeps the worse face for the hero: the Eye, then more days, then a rune', () => {
    expect(worseWoundFace('rune', 3)).toBe(3);
    expect(worseWoundFace(4, 9)).toBe(9);
    expect(worseWoundFace(9, 'eye')).toBe('eye');
  });
});
