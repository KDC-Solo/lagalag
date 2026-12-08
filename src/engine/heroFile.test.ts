import { describe, expect, it } from 'vitest';
import { createQuickStartHero } from './hero.ts';
import { heroPicture } from './portrait.ts';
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

  it('carries a portrait only as an embedded picture, never a link', () => {
    const portrait = 'data:image/jpeg;base64,/9j/AAAA';
    expect(parseHeroFile(serializeHero({ ...hero, portrait })).portrait).toBe(portrait);
    expect(() => parseHeroFile(serializeHero({ ...hero, portrait: 'https://example.com/me.jpg' }))).toThrow(/embedded/);
    expect(() => parseHeroFile(JSON.stringify({ format: 'lagalag', hero: { ...hero, portrait: 7 } }))).toThrow(/portrait/);
  });

  it("shows the player's portrait in place of the folk's picture", () => {
    const folk = { name: 'Folk of the vale', image: 'data:image/png;base64,AAAA' };
    expect(heroPicture(hero, folk)).toBe(folk);
    expect(heroPicture({ ...hero, portrait: 'data:image/jpeg;base64,BBBB' }, folk)).toEqual({ name: 'portrait', image: 'data:image/jpeg;base64,BBBB' });
    expect(heroPicture(hero)).toBeUndefined();
  });
});
