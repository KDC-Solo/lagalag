import { DEFAULT_SKILL_NAMES } from '../data/skills.ts';
import {
  deriveEndurance,
  deriveHope,
  deriveParry,
  type AttributeSet,
  type Calling,
  type Culture,
} from './culture.ts';
import type { Hero } from './types.ts';
import type { HeroVariant, RewardRule, VirtueRule } from './creation.ts';
import { totalLoad, type Armour, type Weapon } from './gear.ts';

export interface NewHeroInput {
  name: string;
  culture?: string;
  calling?: string;
  patron?: string;
}

export function createHero(input: NewHeroInput): Hero {
  const skills: Record<string, number> = {};
  for (const name of DEFAULT_SKILL_NAMES) skills[name] = 0;

  return {
    id: crypto.randomUUID(),
    name: input.name,
    culture: input.culture ?? '',
    calling: input.calling ?? '',
    attributes: { strength: 0, heart: 0, wits: 0 },
    skills,
    combatProficiencies: {},
    valour: 0,
    wisdom: 0,
    virtues: [],
    rewards: [],
    gear: [],
    patron: input.patron ?? '',
    resources: { endurance: 0, hope: 0, enduranceMax: 0, hopeMax: 0, fatigue: 0, shadow: 0, shadowScars: 0 },
    adventurePoints: 0,
    skillPoints: 0,
    wounded: false,
    woundTreated: false,
    favouredSkills: [],
    distinctiveFeatures: [],
  };
}

/** F5.4 — a failed Protection roll leaves the hero Wounded. Treatment and
 * the recovery track are core-rulebook mechanics not on file, so the app
 * tracks the two states (wounded, treated) and the player advances them
 * per their book; `recoverFromWound` clears both when recovery completes. */
export function applyWound(hero: Hero): Hero {
  return { ...hero, wounded: true, woundTreated: false };
}

export function treatWound(hero: Hero): Hero {
  return { ...hero, wounded: true, woundTreated: true };
}

export function recoverFromWound(hero: Hero): Hero {
  return { ...hero, wounded: false, woundTreated: false };
}

/**
 * A hero you can actually roll with, from just a name.
 *
 * `createHero` zeroes everything, which is correct for "I'm copying my
 * character sheet in" but lethal as a first-run default: with attributes
 * at 0 the Target Number is 18, and with every skill at rank 0 there are
 * no Success dice, so the Feat die alone can never reach it. A new player
 * following the obvious path would watch their first roll fail and have
 * no idea why. These are ordinary mid-range starting values — a playable
 * placeholder the player overwrites from their own sheet, exactly like
 * the table skeletons elsewhere in the app.
 */
export function createQuickStartHero(name: string): Hero {
  const hero = createHero({ name });
  const skills = { ...hero.skills };
  for (const skillName of Object.keys(skills)) skills[skillName] = 1;
  for (const skillName of QUICK_START_FOCUS_SKILLS) {
    if (skillName in skills) skills[skillName] = 2;
  }
  return {
    ...hero,
    sample: true,
    attributes: { strength: 4, heart: 4, wits: 4 },
    skills,
    // Wits + 12, the commonest culture base: enough that foes can miss.
    parry: 16,
    resources: { ...hero.resources, endurance: 24, hope: 12, enduranceMax: 24, hopeMax: 12 },
  };
}

/** Arbitrary spread so a quick-start hero isn't uniformly flat — not a
 * claim about any culture or calling. */
const QUICK_START_FOCUS_SKILLS = ['Awe', 'Athletics', 'Travel', 'Insight'];

/**
 * Character creation proper (F1.1): a culture and calling from the
 * player's own imported data, an attribute set chosen from that
 * culture's table, and the picks the book asks for. Everything the
 * culture supplies — skill ranks, derived Endurance/Hope/Parry — is
 * applied here rather than left for the player to copy by hand.
 */
export type AttributeKey = 'strength' | 'heart' | 'wits';

export interface ChosenVirtue {
  rule: VirtueRule;
  /** For a Virtue that makes more skills Favoured. */
  favouredSkills?: string[];
  /** For a Virtue that lowers one Attribute's TN. */
  tnAttribute?: AttributeKey;
}

export interface CharacterCreationChoices {
  name: string;
  culture: Culture;
  /** Usually one; a variant may call for more (an Elf-lord takes two). */
  callings: Calling[];
  attributeSet: AttributeSet;
  /** Where the culture's bonusAttributePoints go (e.g. Kings of Men).
   * Ignored when the culture grants none. */
  bonusAttribute?: AttributeKey | null;
  /** Every favoured skill: the culture's, the callings', any extras. */
  favouredSkills: string[];
  distinctiveFeatures: string[];
  /** proficiency name → rank, as picked from the culture's choices. */
  combatProficiencies?: Record<string, number>;
  /** Final ranks after Previous Experience, overriding the culture's
   * (skills) and the picks above (proficiencies). */
  skillRanks?: Record<string, number>;
  proficiencyRanks?: Record<string, number>;
  /** Calling id → the further pick its feature needs (which enemy an
   * Enemy-lore covers); folded into the feature's name. */
  additionalFeatureChoices?: Record<string, string>;
  age?: number;
  variant?: HeroVariant | null;
  weapons?: Weapon[];
  armour?: Armour[];
  /** Useful items, mount and other carried things, as written. */
  gear?: string[];
  /** Chosen Virtues, with the picks their effects need. */
  virtues?: ChosenVirtue[];
  /** Chosen Rewards — already applied to `weapons`/`armour` by the caller
   * (see applyRewardTo*); recorded here for the sheet. */
  rewards?: RewardRule[];
  patron?: string;
}

/** The attribute set after any blessing bonus — what derived stats and
 * TNs are worked out from. */
export function finalAttributes(
  culture: Culture,
  set: AttributeSet,
  bonusAttribute?: AttributeKey | null,
): { strength: number; heart: number; wits: number } {
  const attrs = { strength: set.strength, heart: set.heart, wits: set.wits };
  const bonus = culture.bonusAttributePoints ?? 0;
  if (bonus > 0 && bonusAttribute) attrs[bonusAttribute] += bonus;
  return attrs;
}

export function createHeroFromChoices(choices: CharacterCreationChoices): Hero {
  const { culture, callings, attributeSet, variant } = choices;
  const base = createHero({
    name: choices.name,
    culture: culture.name,
    calling: callings.map((c) => c.name).join(' & '),
    patron: choices.patron,
  });

  // The culture's ranks replace the blank defaults, but any skill the
  // app knows and the culture doesn't mention stays at 0 rather than
  // vanishing — house-ruled skill lists must survive creation.
  const skills = { ...base.skills };
  for (const [name, rank] of Object.entries(culture.skills)) skills[name] = rank;
  for (const [name, rank] of Object.entries(choices.skillRanks ?? {})) skills[name] = rank;

  const combatProficiencies = { ...(choices.combatProficiencies ?? {}) };
  for (const [name, rank] of Object.entries(choices.proficiencyRanks ?? {})) {
    if (rank > 0) combatProficiencies[name] = rank;
  }

  const features = [...choices.distinctiveFeatures];
  for (const calling of callings) {
    const pick = choices.additionalFeatureChoices?.[calling.id];
    const feature = pick ? `${calling.additionalFeature.name} (${pick})` : calling.additionalFeature.name;
    if (feature && !features.includes(feature)) features.push(feature);
  }

  const attributes = finalAttributes(culture, attributeSet, choices.bonusAttribute);
  const armour = choices.armour ?? [];
  const wisdom = variant?.wisdom ?? 1;

  // Virtues whose effect is a plain number are applied, not just noted.
  let endurance = deriveEndurance(culture, attributes.strength);
  let hope = deriveHope(culture, attributes.heart);
  let parry = deriveParry(culture, attributes.wits);
  const favoured = [...choices.favouredSkills];
  const tnModifiers: Partial<Record<AttributeKey, number>> = {};
  for (const v of choices.virtues ?? []) {
    const e = v.rule.effects;
    if (e.endurance) endurance += e.enduranceAtLeastWisdom ? Math.max(e.endurance, wisdom) : e.endurance;
    if (e.hope) hope += e.hope;
    if (e.parry) parry += e.parry;
    if (e.favouredSkills) favoured.push(...(v.favouredSkills ?? []));
    if (e.lowerAttributeTn && v.tnAttribute) {
      tnModifiers[v.tnAttribute] = (tnModifiers[v.tnAttribute] ?? 0) - e.lowerAttributeTn;
    }
  }

  return {
    ...base,
    attributes,
    skills,
    combatProficiencies,
    // Every new hero starts at 1 in both (core rules); a variant may say
    // otherwise.
    valour: variant?.valour ?? 1,
    wisdom,
    favouredSkills: Array.from(new Set(favoured)),
    distinctiveFeatures: features,
    parry,
    virtues: (choices.virtues ?? []).map((v) => v.rule.name),
    rewards: (choices.rewards ?? []).map((r) => r.name),
    virtueRules: (choices.virtues ?? []).map((v) => ({ name: v.rule.name, text: v.rule.text })),
    rewardRules: (choices.rewards ?? []).map((r) => ({ name: r.name, text: r.text })),
    targetNumberModifiers: tnModifiers,
    age: choices.age,
    culturalBlessing: { ...culture.blessing },
    shadowPaths: callings.map((c) => ({ ...c.shadowPath })),
    standardOfLiving: culture.standardOfLiving.tier,
    variant: variant
      ? { name: variant.name, rules: variant.rules.map((r) => ({ ...r })), effects: { ...variant.effects } }
      : undefined,
    weapons: choices.weapons ?? [],
    armour,
    gear: choices.gear ?? [],
    resources: { ...base.resources, endurance, hope, enduranceMax: endurance, hopeMax: hope },
  };
}

export interface DerivedStates {
  /** Current Endurance at or below total Load — gear plus Fatigue (core
   * rules p.70). */
  weary: boolean;
  /** Shadow at or above current Hope (core rules p.70); Scars count as
   * Shadow for all purposes (p.137). */
  miserable: boolean;
  /** Shadow at or above maximum Hope: every roll Ill-favoured until a
   * bout of madness (core p.137). */
  illFavoured: boolean;
  /** Shadow points and Scars together. */
  shadow: number;
  /** The Load that Weary is measured against. */
  load: number;
}

export function heroLoad(hero: Hero): number {
  return totalLoad(hero.weapons ?? [], hero.armour ?? [], hero.culturalBlessing?.effects?.halveArmourLoad) + hero.resources.fatigue;
}

export function deriveHeroStates(hero: Hero): DerivedStates {
  const load = heroLoad(hero);
  const shadow = hero.resources.shadow + hero.resources.shadowScars;
  return {
    weary: hero.resources.endurance <= load,
    miserable: shadow >= hero.resources.hope,
    illFavoured: hero.resources.hopeMax > 0 && shadow >= hero.resources.hopeMax,
    load,
    shadow,
  };
}
