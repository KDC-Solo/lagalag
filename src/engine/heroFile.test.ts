import { describe, expect, it } from 'vitest';
import { createQuickStartHero } from './hero.ts';
import { heroPicture, heroPortrait } from './portrait.ts';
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

  it('carries a portrait only as embedded pictures, never links', () => {
    const portrait = { image: 'data:image/jpeg;base64,/9j/AAAA', source: 'data:image/jpeg;base64,/9j/BBBB', crop: { x: 0.1, y: 0, size: 0.8 } };
    expect(parseHeroFile(serializeHero({ ...hero, portrait })).portrait).toEqual(portrait);
    const bad = (p: unknown) => () => parseHeroFile(JSON.stringify({ format: 'lagalag', hero: { ...hero, portrait: p } }));
    expect(bad({ ...portrait, image: 'https://example.com/me.jpg' })).toThrow(/never links/);
    expect(bad({ ...portrait, source: 'https://example.com/me.jpg' })).toThrow(/portrait/);
    expect(bad({ ...portrait, crop: { x: 0, y: 0, size: 2 } })).toThrow(/portrait/);
    expect(bad('data:image/jpeg;base64,AAAA')).toThrow(/portrait/);
  });

  it("shows the player's portrait in place of the folk's picture", () => {
    const folk = { name: 'Folk of the vale', image: 'data:image/png;base64,AAAA' };
    const portrait = { image: 'data:image/jpeg;base64,BBBB', source: 'data:image/jpeg;base64,CCCC', crop: { x: 0, y: 0, size: 1 } };
    expect(heroPicture(hero, folk)).toBe(folk);
    expect(heroPicture({ ...hero, portrait }, folk)).toEqual({ name: 'portrait', image: portrait.image });
    expect(heroPicture(hero)).toBeUndefined();
    // A portrait of the wrong shape (the first ones were a bare picture) counts as none.
    const bare = { ...hero, portrait: 'data:image/jpeg;base64,BBBB' } as unknown as typeof hero;
    expect(heroPortrait(bare)).toBeUndefined();
    expect(heroPicture(bare, folk)).toBe(folk);
  });
});
