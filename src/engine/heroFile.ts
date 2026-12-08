import { SCHEMA_VERSION, type Hero } from './types.ts';
import { IMAGE_URL } from './worldMap.ts';

/**
 * One character in a file of its own: to keep a hero between campaigns, or
 * to bring them into another browser. The file carries the hero whole, as
 * the sheet stores them (gear and rule texts included).
 */
export interface HeroFile {
  format: 'lagalag';
  schemaVersion: number;
  hero: Hero;
}

export class HeroFileError extends Error {}

export function heroFileName(hero: Hero): string {
  // Accents fold to their letter (Frár → frar) rather than breaking the name.
  const slug = hero.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'hero';
  return `lagalag-hero-${slug}.json`;
}

export function serializeHero(hero: Hero): string {
  const file: HeroFile = { format: 'lagalag', schemaVersion: SCHEMA_VERSION, hero };
  return JSON.stringify(file, null, 2);
}

/** Is this parsed file a single character (rather than a pack or a full save)? */
export function isHeroFile(parsed: unknown): boolean {
  return typeof parsed === 'object' && parsed !== null && 'hero' in parsed && !('chronicle' in parsed);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Read a character file. The hero gets a fresh id, so the same file can be
 * brought into a company twice, or into a campaign that already has them.
 */
export function parseHeroFile(text: string): Hero {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HeroFileError('That file is not JSON.');
  }
  if (!isObj(parsed) || parsed.format !== 'lagalag') throw new HeroFileError('Not a Lagalag file.');
  if (isNum(parsed.schemaVersion) && parsed.schemaVersion > SCHEMA_VERSION) {
    throw new HeroFileError('This character was saved by a newer Lagalag: update the app first.');
  }
  const h = parsed.hero;
  if (!isObj(h)) throw new HeroFileError('The file has no character in it.');
  const who = typeof h.name === 'string' && h.name.trim() ? h.name : null;
  if (!who) throw new HeroFileError('The character has no name.');
  const a = h.attributes;
  if (!isObj(a) || !isNum(a.strength) || !isNum(a.heart) || !isNum(a.wits)) {
    throw new HeroFileError(`${who}: Strength, Heart and Wits must be numbers.`);
  }
  const r = h.resources;
  if (!isObj(r) || !isNum(r.endurance) || !isNum(r.hope)) throw new HeroFileError(`${who}: Endurance and Hope must be numbers.`);
  for (const k of ['skills', 'combatProficiencies'] as const) {
    if (!isObj(h[k]) || !Object.values(h[k] as object).every(isNum)) throw new HeroFileError(`${who}: "${k}" must map names to ranks.`);
  }
  for (const k of ['virtues', 'rewards', 'gear'] as const) {
    if (!Array.isArray(h[k])) throw new HeroFileError(`${who}: "${k}" must be a list.`);
  }
  // A portrait is only ever an embedded picture: a link would be fetched.
  if (h.portrait !== undefined && (typeof h.portrait !== 'string' || !IMAGE_URL.test(h.portrait))) {
    throw new HeroFileError(`${who}: the portrait must be an embedded JPEG, PNG or WebP picture, not a link.`);
  }
  return { ...(h as unknown as Hero), id: crypto.randomUUID() };
}
