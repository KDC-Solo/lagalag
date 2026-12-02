// The rules for making a hero that aren't tied to one culture: Previous
// Experience, starting gear by Standard of Living, the Distinctive
// Feature descriptions, and hero variants such as the Elf-lord.
//
// All of it is rulebook content, so the app ships none (C1). It arrives
// in a culture pack (CULTURE_PACKS.md) next to the cultures; without it,
// creation simply skips the steps it would drive.

import { CultureError, type RuleText } from './culture.ts';

/** One row of the book's Standard of Living tables. */
export interface StandardOfLivingRow {
  /** Poor, Frugal, Common, Prosperous, Rich, Very Rich — poorest first. */
  tier: string;
  usefulItems: number;
  /** What the hero brings to ride or carry baggage, in the book's words. */
  mount: string;
  /** 0 when the hero can't afford one. */
  mountVigour: number;
}

export interface PreviousExperienceRules {
  points: number;
  /** Cost to reach rank 1, 2, 3… — skillCosts[0] buys rank 1. Its length
   * is the highest rank Previous Experience can buy. */
  skillCosts: number[];
  proficiencyCosts: number[];
  text: string;
}

export interface StartingGearRules {
  text: string;
  /** Weapons a starting hero may choose per Combat Proficiency they have. */
  weaponsPerProficiency: number;
  usefulItemsText: string;
  usefulItemExamples: string[];
}

export interface CreationRules {
  sourceReference: string;
  /** Weapon families Previous Experience can raise (and gear is keyed on). */
  proficiencies: string[];
  standardsOfLiving: StandardOfLivingRow[];
  previousExperience: PreviousExperienceRules;
  startingGear: StartingGearRules;
  /** Descriptions of the Distinctive Features cultures list by name. */
  distinctiveFeatures: RuleText[];
}

/** A special kind of hero a supplement allows, e.g. the Elf-lord. */
export interface HeroVariant {
  id: string;
  name: string;
  sourceReference: string;
  summary: string;
  description: string;
  /** Names of the cultures that may take it. */
  cultures: string[];
  /** Extra Favoured skills of the player's free choice. */
  extraFavouredSkills: number;
  /** How many Callings the hero takes. */
  callingCount: number;
  previousExperiencePoints: number;
  valour: number;
  wisdom: number;
  startingVirtues: number;
  startingRewards: number;
  /** Everything else the variant changes, copied onto the hero's sheet. */
  rules: RuleText[];
}

// ── Previous Experience ───────────────────────────────────────────────

/** Points to go from `from` to `to` (each rank paid individually), or
 * null when `to` is beyond what the cost table can buy. */
export function raiseCost(costs: number[], from: number, to: number): number | null {
  if (to <= from) return 0;
  if (to > costs.length) return null;
  let total = 0;
  for (let rank = from + 1; rank <= to; rank++) total += costs[rank - 1];
  return total;
}

/** Total points spent raising `final` above `base`, across every ability. */
export function pointsSpent(
  costs: number[],
  base: Record<string, number>,
  final: Record<string, number>,
): number {
  let total = 0;
  for (const [name, rank] of Object.entries(final)) {
    total += raiseCost(costs, base[name] ?? 0, rank) ?? 0;
  }
  return total;
}

// ── Standard of Living ────────────────────────────────────────────────

export function standardRow(rules: CreationRules | null, tier: string): StandardOfLivingRow | null {
  const key = tier.trim().toLowerCase();
  return rules?.standardsOfLiving.find((r) => r.tier.trim().toLowerCase() === key) ?? null;
}

/** Whether a hero of `tier` may take gear needing `minimum` (blank = anyone). */
export function meetsStandard(rules: CreationRules | null, tier: string, minimum: string): boolean {
  if (!minimum.trim() || !rules) return true;
  const order = rules.standardsOfLiving.map((r) => r.tier.trim().toLowerCase());
  const have = order.indexOf(tier.trim().toLowerCase());
  const need = order.indexOf(minimum.trim().toLowerCase());
  if (need === -1 || have === -1) return true;
  return have >= need;
}

// ── Validation ────────────────────────────────────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(msg: string): never {
  throw new CultureError(msg);
}

function text(owner: string, field: string, v: unknown, required = false): string {
  if (v === undefined || v === null) return required ? fail(`${owner}: "${field}" is missing.`) : '';
  if (typeof v !== 'string') fail(`${owner}: "${field}" must be text.`);
  return v;
}

function number(owner: string, field: string, v: unknown, fallback?: number): number {
  if (v === undefined || v === null) {
    return fallback === undefined ? fail(`${owner}: "${field}" is missing.`) : fallback;
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${owner}: "${field}" must be a number.`);
  return v;
}

function numbers(owner: string, field: string, v: unknown): number[] {
  if (!Array.isArray(v) || v.length === 0 || v.some((x) => typeof x !== 'number')) {
    fail(`${owner}: "${field}" must be a list of numbers.`);
  }
  return v as number[];
}

function texts(owner: string, field: string, v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) fail(`${owner}: "${field}" must be a list of text.`);
  return v as string[];
}

function rules(owner: string, field: string, v: unknown): RuleText[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) fail(`${owner}: "${field}" must be a list.`);
  return v.map((r, i) => {
    if (!isObj(r)) fail(`${owner}: "${field}[${i}]" needs a "name" and a "text".`);
    return { name: text(owner, `${field}[${i}].name`, r.name, true), text: text(owner, `${field}[${i}].text`, r.text) };
  });
}

export function validateCreationRules(value: unknown): CreationRules {
  const who = 'Creation rules';
  if (!isObj(value)) fail(`${who} must be an object.`);
  const pe = value.previousExperience;
  if (!isObj(pe)) fail(`${who}: "previousExperience" is missing.`);
  const gear = isObj(value.startingGear) ? value.startingGear : {};
  if (!Array.isArray(value.standardsOfLiving)) fail(`${who}: "standardsOfLiving" must be a list.`);
  return {
    sourceReference: text(who, 'sourceReference', value.sourceReference),
    proficiencies: texts(who, 'proficiencies', value.proficiencies),
    standardsOfLiving: value.standardsOfLiving.map((r, i) => {
      const at = `standardsOfLiving[${i}]`;
      if (!isObj(r)) fail(`${who}: "${at}" must be an object.`);
      return {
        tier: text(who, `${at}.tier`, r.tier, true),
        usefulItems: number(who, `${at}.usefulItems`, r.usefulItems, 0),
        mount: text(who, `${at}.mount`, r.mount),
        mountVigour: number(who, `${at}.mountVigour`, r.mountVigour, 0),
      };
    }),
    previousExperience: {
      points: number(who, 'previousExperience.points', pe.points),
      skillCosts: numbers(who, 'previousExperience.skillCosts', pe.skillCosts),
      proficiencyCosts: numbers(who, 'previousExperience.proficiencyCosts', pe.proficiencyCosts),
      text: text(who, 'previousExperience.text', pe.text),
    },
    startingGear: {
      text: text(who, 'startingGear.text', gear.text),
      weaponsPerProficiency: number(who, 'startingGear.weaponsPerProficiency', gear.weaponsPerProficiency, 1),
      usefulItemsText: text(who, 'startingGear.usefulItemsText', gear.usefulItemsText),
      usefulItemExamples: texts(who, 'startingGear.usefulItemExamples', gear.usefulItemExamples),
    },
    distinctiveFeatures: rules(who, 'distinctiveFeatures', value.distinctiveFeatures),
  };
}

export function validateHeroVariant(value: unknown): HeroVariant {
  if (!isObj(value)) fail('Hero variant is not an object.');
  const id = text('Hero variant', 'id', value.id, true);
  const name = text('Hero variant', 'name', value.name, true);
  if (!id.trim() || !name.trim()) fail('Hero variant needs an id and a name.');
  const who = `Hero variant "${name}"`;
  const cultures = texts(who, 'cultures', value.cultures);
  if (cultures.length === 0) fail(`${who}: "cultures" must name at least one culture.`);
  return {
    id,
    name,
    sourceReference: text(who, 'sourceReference', value.sourceReference),
    summary: text(who, 'summary', value.summary),
    description: text(who, 'description', value.description),
    cultures,
    extraFavouredSkills: number(who, 'extraFavouredSkills', value.extraFavouredSkills, 0),
    callingCount: number(who, 'callingCount', value.callingCount, 1),
    previousExperiencePoints: number(who, 'previousExperiencePoints', value.previousExperiencePoints),
    valour: number(who, 'valour', value.valour, 1),
    wisdom: number(who, 'wisdom', value.wisdom, 1),
    startingVirtues: number(who, 'startingVirtues', value.startingVirtues, 1),
    startingRewards: number(who, 'startingRewards', value.startingRewards, 1),
    rules: rules(who, 'rules', value.rules),
  };
}

export function variantAllows(variant: HeroVariant, cultureName: string): boolean {
  const key = cultureName.trim().toLowerCase();
  return variant.cultures.some((c) => c.trim().toLowerCase() === key);
}
