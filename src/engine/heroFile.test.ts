import { describe, expect, it } from 'vitest';
import { createQuickStartHero } from './hero.ts';
import { HeroFileError, heroFileName, isHeroFile, parseHeroFile, serializeHero } from './heroFile.ts';

describe('a character file', () => {
  const hero = { ...createQuickStartHero('Aldred the Tall'), skills: { Awe: 2 }, virtues: ['Invented virtue'] };

  it('carries the hero whole, and comes back with a fresh id', () => {
    const back = parseHeroFile(serializeHero(hero));
    expect(back.id).not.toBe(hero.id);
    expect({ ...back, id: hero.id }).toEqual(hero);
  });

  it('is told apart from packs and full saves', () => {
    expect(isHeroFile(JSON.parse(serializeHero(hero)))).toBe(true);
    expect(isHeroFile({ format: 'lagalag', cultures: [] })).toBe(false);
    expect(isHeroFile({ format: 'lagalag', chronicle: {}, log: [], hero: {} })).toBe(false);
  });

  it('is named after the hero', () => {
    expect(heroFileName(hero)).toBe('lagalag-hero-aldred-the-tall.json');
    expect(heroFileName({ ...hero, name: 'Frár Dís' })).toBe('lagalag-hero-frar-dis.json');
  });

  it('refuses what is not a character', () => {
    expect(() => parseHeroFile('nope')).toThrow(HeroFileError);
    expect(() => parseHeroFile(JSON.stringify({ format: 'other', hero }))).toThrow(/Not a Lagalag file/);
    expect(() => parseHeroFile(JSON.stringify({ format: 'lagalag', hero: { ...hero, attributes: { strength: 'x' } } }))).toThrow(/Strength/);
    expect(() => parseHeroFile(JSON.stringify({ format: 'lagalag', schemaVersion: 1e9, hero }))).toThrow(/newer/);
  });
});
