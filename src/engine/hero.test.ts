import { describe, expect, it } from 'vitest';
import { DEFAULT_SKILL_NAMES } from '../data/skills.ts';
import { createHero, deriveHeroStates } from './hero.ts';

describe('createHero', () => {
  it('seeds all default skills at rank 0', () => {
    const hero = createHero({ name: 'Idis' });
    for (const skill of DEFAULT_SKILL_NAMES) {
      expect(hero.skills[skill]).toBe(0);
    }
  });

  it('starts with zeroed resources and attributes', () => {
    const hero = createHero({ name: 'Idis' });
    expect(hero.attributes).toEqual({ strength: 0, heart: 0, wits: 0 });
    expect(hero.resources).toEqual({
      endurance: 0,
      hope: 0,
      enduranceMax: 0,
      hopeMax: 0,
      fatigue: 0,
      shadow: 0,
      shadowScars: 0,
    });
  });

  it('gives every hero a unique id', () => {
    const a = createHero({ name: 'Idis' });
    const b = createHero({ name: 'Halbarad' });
    expect(a.id).not.toBe(b.id);
  });
});

describe('deriveHeroStates', () => {
  it('is neither weary nor miserable once Endurance/Hope are set and untaxed', () => {
    const hero = createHero({ name: 'Idis' });
    hero.resources.endurance = 20;
    hero.resources.hope = 10;
    expect(deriveHeroStates(hero)).toMatchObject({ weary: false, miserable: false });
  });

  it('a freshly created hero (Endurance/Hope still 0) reads as Weary/Miserable', () => {
    // Degenerate but correct per the literal rule (fatigue/shadow >= 0):
    // chargen must set real Endurance/Hope before this becomes meaningful.
    const hero = createHero({ name: 'Idis' });
    expect(deriveHeroStates(hero)).toMatchObject({ weary: true, miserable: true });
  });

  it('flags Weary when Endurance falls to total Load: gear plus Fatigue (core p.70)', () => {
    const hero = createHero({ name: 'Idis' });
    hero.weapons = [{ id: 'w', name: 'Sword', damage: 4, injury: '16', load: 2, proficiency: 'Swords', notes: '', sourceReference: '' }];
    hero.resources.endurance = 7;
    hero.resources.fatigue = 4;
    expect(deriveHeroStates(hero).load).toBe(6);
    expect(deriveHeroStates(hero).weary).toBe(false);
    hero.resources.fatigue = 5;
    expect(deriveHeroStates(hero).weary).toBe(true);
  });

  it('flags Miserable when Shadow reaches Hope (F1.15)', () => {
    const hero = createHero({ name: 'Idis' });
    hero.resources.hope = 10;
    hero.resources.shadow = 10;
    expect(deriveHeroStates(hero).miserable).toBe(true);
    hero.resources.shadow = 9;
    expect(deriveHeroStates(hero).miserable).toBe(false);
  });

  it('counts Scars as Shadow, and turns every roll Ill-favoured at maximum Hope (core p.137)', () => {
    const hero = createHero({ name: 'Idis' });
    hero.resources.hopeMax = 12;
    hero.resources.hope = 6;
    hero.resources.shadow = 4;
    hero.resources.shadowScars = 2;
    expect(deriveHeroStates(hero)).toMatchObject({ miserable: true, illFavoured: false, shadow: 6 });
    hero.resources.shadow = 10;
    expect(deriveHeroStates(hero).illFavoured).toBe(true);
  });
});

describe('resource maxima', () => {
  it('cap current Endurance and Hope when recovering', async () => {
    const { applyResourceDelta } = await import('./resources.ts');
    const hero = createHero({ name: 'Idis' });
    hero.resources = { ...hero.resources, endurance: 20, enduranceMax: 22, hope: 3, hopeMax: 0 };
    expect(applyResourceDelta(hero, 'endurance', 5).resources.endurance).toBe(22);
    // No maximum recorded: no cap.
    expect(applyResourceDelta(hero, 'hope', 5).resources.hope).toBe(8);
  });
});
