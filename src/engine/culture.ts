// Cultures and Callings — the data character creation is built from.
//
// Every field here is licensed content from the core rulebook, so the app
// ships NONE of it (C1/C2): these are empty collections until the player
// imports their own, exactly like the oracle tables. Character creation
// degrades to the manual sheet when nothing is loaded, so the app is
// never broken by their absence — it just can't offer the guided path.
//
// The shapes mirror how the book lays a culture out, so a player reading
// their book can see what goes where.

// creation.ts imports CultureError from here; the cycle is safe because
// neither module uses the other's exports while loading.
import { validateVirtueRules, type VirtueRule } from './creation.ts';

export interface AttributeSet {
  /** The Success-die roll that selects this row (1-6), kept so a player
   * can roll for it exactly as the book allows. */
  roll: number;
  strength: number;
  heart: number;
  wits: number;
}

/**
 * The book gives derived stats as "STRENGTH + n" style formulas, and the
 * constants differ per culture — so they're stored as the addend, not as
 * a finished number.
 */
export interface DerivedStatBases {
  endurance: number;
  hope: number;
  parry: number;
}

/** A named rule as the book prints it: a heading and the text under it.
 * Paragraphs are separated by a blank line ("\n\n"). */
export interface RuleText {
  name: string;
  text: string;
}

/** What a blessing does that the app applies for the player. */
export interface BlessingEffects {
  /** Worn armour and helms weigh half, rounded up; shields don't (the Dwarves' blessing in the core rules). */
  halveArmourLoad?: boolean;
}

export interface Blessing extends RuleText {
  effects?: BlessingEffects;
}

/**
 * One line of the book's "Combat Proficiencies" box, e.g. "Bows OR
 * Swords — 2" or "Choose one Combat Proficiency — 1". The player picks
 * one of `choices` and gets it at `rank`; a pick can't repeat one made
 * on another line. Empty `choices` means "any" (typed by the player).
 */
export interface ProficiencyChoice {
  rank: number;
  choices: string[];
}

/** A labelled list of names: "Male names", "Family names", … A label
 * containing "family" or "surname" is treated as a second name part. */
export interface NameList {
  label: string;
  names: string[];
}

/** When a hero of this culture usually takes to the road, in years. */
export interface AgeRange {
  min?: number;
  max?: number;
  note?: string;
}

export interface StandardOfLiving {
  /** Poor, Frugal, Common, Prosperous, Rich or Very Rich. */
  tier: string;
  text: string;
}

export interface Culture {
  id: string;
  name: string;
  sourceReference: string;
  /** One sentence a newcomer can choose on — the pitch, not the lore. */
  summary: string;
  /** The book's introduction to the folk. */
  description: string;
  /** The id of a picture of the folk in the maps store (the player's own
   * book art); a hero of this culture shows it on the sheet and in battle. */
  picture?: string;
  /** Appearance, temperament, how they fight. */
  characteristics: string;
  adventuringAge: AgeRange;
  blessing: Blessing;
  /** Points the player adds to one Attribute of their choice (some
   * blessings grant this). Applied before Endurance/Hope/Parry. */
  bonusAttributePoints: number;
  /** Other culture-wide rules printed alongside the blessing:
   * limitations, gear restrictions, burdens. */
  traits: RuleText[];
  standardOfLiving: StandardOfLiving;
  /** Gear this folk can't use, as structured data so the gear step can
   * filter (the matching rule text belongs in `traits`). Names compare
   * case-insensitively against the weapon/armour libraries. */
  gearRestrictions: {
    /** When non-empty, the only weapons allowed. */
    allowedWeapons: string[];
    /** Weapons, armour or shields never allowed. */
    forbiddenGear: string[];
  };
  /** Useful items on top of the Standard of Living's count (a blessing
   * may grant one). */
  extraUsefulItems: number;
  /** The book's six rows; roll a Success die or choose. */
  attributeSets: AttributeSet[];
  derived: DerivedStatBases;
  /** skill name → starting rank. */
  skills: Record<string, number>;
  /** The two the book marks; the player makes one Favoured. */
  favouredSkillChoices: string[];
  combatProficiencies: ProficiencyChoice[];
  /** The list to choose from; pick `distinctiveFeatureCount`. */
  distinctiveFeatures: string[];
  distinctiveFeatureCount: number;
  /** The "Languages and typical names" paragraph. */
  languages: string;
  names: NameList[];
  /** Chosen later in play (on gaining WISDOM), not at creation — kept so
   * the hero's whole culture lives in one place. */
  culturalVirtues: VirtueRule[];
}

export interface Calling {
  id: string;
  name: string;
  sourceReference: string;
  description: string;
  /** The pool; pick `favouredSkillCount` of them. */
  favouredSkillChoices: string[];
  favouredSkillCount: number;
  /** The Distinctive Feature the calling grants outright. */
  additionalFeature: RuleText & {
    /** When the feature needs a further pick (which enemy a lore
     * covers), the options; empty means no pick. */
    choices: string[];
  };
  shadowPath: RuleText;
}

export function deriveEndurance(culture: Culture, strength: number): number {
  return strength + culture.derived.endurance;
}

export function deriveHope(culture: Culture, heart: number): number {
  return heart + culture.derived.hope;
}

export function deriveParry(culture: Culture, wits: number): number {
  return wits + culture.derived.parry;
}

export class CultureError extends Error {}

// ── Validation: the import boundary, like validateDicePack. Required
// fields must be present; optional ones may be absent but never
// malformed. A pack author should hear about a typo rather than wonder
// why a section is missing.

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(owner: string, field: string, v: unknown, required = false): string {
  if (v === undefined || v === null) {
    if (required) throw new CultureError(`${owner}: "${field}" is missing.`);
    return '';
  }
  if (typeof v !== 'string') throw new CultureError(`${owner}: "${field}" must be text.`);
  if (required && !v.trim()) throw new CultureError(`${owner}: "${field}" is empty.`);
  return v;
}

function num(owner: string, field: string, v: unknown, fallback?: number): number {
  if (v === undefined || v === null) {
    if (fallback === undefined) throw new CultureError(`${owner}: "${field}" is missing.`);
    return fallback;
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new CultureError(`${owner}: "${field}" must be a number.`);
  return v;
}

function optNum(owner: string, field: string, v: unknown): number | undefined {
  return v === undefined || v === null ? undefined : num(owner, field, v);
}

function strList(owner: string, field: string, v: unknown, required = false): string[] {
  if (v === undefined || v === null) {
    if (required) throw new CultureError(`${owner}: "${field}" is missing.`);
    return [];
  }
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) {
    throw new CultureError(`${owner}: "${field}" must be a list of text.`);
  }
  return v as string[];
}

function list<T>(owner: string, field: string, v: unknown, each: (x: unknown, at: string) => T): T[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new CultureError(`${owner}: "${field}" must be a list.`);
  return v.map((x, i) => each(x, `${field}[${i}]`));
}

function rule(owner: string, field: string, v: unknown): RuleText {
  if (!isObj(v)) throw new CultureError(`${owner}: "${field}" needs a "name" and a "text".`);
  return { name: str(owner, `${field}.name`, v.name, true), text: str(owner, `${field}.text`, v.text) };
}

export function validateCulture(value: unknown): Culture {
  if (!isObj(value)) throw new CultureError('Culture is not an object.');
  const c = value;
  const id = str('Culture', 'id', c.id, true);
  const name = str('Culture', 'name', c.name, true);
  const who = `Culture "${name}"`;

  if (!Array.isArray(c.attributeSets) || c.attributeSets.length === 0) {
    throw new CultureError(`${who} has no attribute sets.`);
  }
  const attributeSets = c.attributeSets.map((s, i) => {
    if (!isObj(s)) throw new CultureError(`${who} has a malformed attribute set.`);
    return {
      roll: num(who, `attributeSets[${i}].roll`, s.roll, i + 1),
      strength: num(who, `attributeSets[${i}].strength`, s.strength),
      heart: num(who, `attributeSets[${i}].heart`, s.heart),
      wits: num(who, `attributeSets[${i}].wits`, s.wits),
    };
  });

  if (!isObj(c.derived)) throw new CultureError(`${who}: "derived" is missing.`);
  const derived = {
    endurance: num(who, 'derived.endurance', c.derived.endurance),
    hope: num(who, 'derived.hope', c.derived.hope),
    parry: num(who, 'derived.parry', c.derived.parry),
  };

  if (!isObj(c.skills)) throw new CultureError(`${who} has no skills.`);
  const skills: Record<string, number> = {};
  for (const [skill, rank] of Object.entries(c.skills)) skills[skill] = num(who, `skills.${skill}`, rank);

  const sol = c.standardOfLiving;
  if (!isObj(sol)) throw new CultureError(`${who}: "standardOfLiving" needs a "tier" and a "text".`);

  if (c.gearRestrictions !== undefined && c.gearRestrictions !== null && !isObj(c.gearRestrictions)) {
    throw new CultureError(`${who}: "gearRestrictions" must be an object.`);
  }
  const age = c.adventuringAge;
  if (age !== undefined && age !== null && !isObj(age)) {
    throw new CultureError(`${who}: "adventuringAge" must be an object.`);
  }

  return {
    id,
    name,
    sourceReference: str(who, 'sourceReference', c.sourceReference),
    summary: str(who, 'summary', c.summary),
    description: str(who, 'description', c.description),
    ...(typeof c.picture === 'string' && c.picture.trim() ? { picture: c.picture } : {}),
    characteristics: str(who, 'characteristics', c.characteristics),
    adventuringAge: isObj(age)
      ? {
          min: optNum(who, 'adventuringAge.min', age.min),
          max: optNum(who, 'adventuringAge.max', age.max),
          note: str(who, 'adventuringAge.note', age.note) || undefined,
        }
      : {},
    blessing: {
      ...rule(who, 'blessing', c.blessing),
      ...(isObj(c.blessing) && isObj(c.blessing.effects) && c.blessing.effects.halveArmourLoad === true
        ? { effects: { halveArmourLoad: true } }
        : {}),
    },
    bonusAttributePoints: num(who, 'bonusAttributePoints', c.bonusAttributePoints, 0),
    traits: list(who, 'traits', c.traits, (x, at) => rule(who, at, x)),
    standardOfLiving: {
      tier: str(who, 'standardOfLiving.tier', sol.tier, true),
      text: str(who, 'standardOfLiving.text', sol.text),
    },
    gearRestrictions: {
      allowedWeapons: strList(who, 'gearRestrictions.allowedWeapons', isObj(c.gearRestrictions) ? c.gearRestrictions.allowedWeapons : undefined),
      forbiddenGear: strList(who, 'gearRestrictions.forbiddenGear', isObj(c.gearRestrictions) ? c.gearRestrictions.forbiddenGear : undefined),
    },
    extraUsefulItems: num(who, 'extraUsefulItems', c.extraUsefulItems, 0),
    attributeSets,
    derived,
    skills,
    favouredSkillChoices: strList(who, 'favouredSkillChoices', c.favouredSkillChoices),
    combatProficiencies: list(who, 'combatProficiencies', c.combatProficiencies, (x, at) => {
      if (!isObj(x)) throw new CultureError(`${who}: "${at}" needs a "rank" and "choices".`);
      return { rank: num(who, `${at}.rank`, x.rank), choices: strList(who, `${at}.choices`, x.choices) };
    }),
    distinctiveFeatures: strList(who, 'distinctiveFeatures', c.distinctiveFeatures, true),
    distinctiveFeatureCount: num(who, 'distinctiveFeatureCount', c.distinctiveFeatureCount, 2),
    languages: str(who, 'languages', c.languages),
    names: list(who, 'names', c.names, (x, at) => {
      if (!isObj(x)) throw new CultureError(`${who}: "${at}" needs a "label" and "names".`);
      return { label: str(who, `${at}.label`, x.label, true), names: strList(who, `${at}.names`, x.names, true) };
    }),
    culturalVirtues: validateVirtueRules(who, 'culturalVirtues', c.culturalVirtues),
  };
}

/** The picture of a hero's folk: their culture's, matched by name, when that picture is loaded. */
export function culturePicture<P extends { id: string }>(cultureName: string, cultures: Culture[], pictures: P[]): P | undefined {
  const name = cultureName.trim().toLowerCase();
  const id = cultures.find((c) => c.name.toLowerCase() === name)?.picture;
  return id ? pictures.find((p) => p.id === id) : undefined;
}

export function validateCalling(value: unknown): Calling {
  if (!isObj(value)) throw new CultureError('Calling is not an object.');
  const c = value;
  const id = str('Calling', 'id', c.id, true);
  const name = str('Calling', 'name', c.name, true);
  const who = `Calling "${name}"`;
  const feature = c.additionalFeature;
  if (!isObj(feature)) throw new CultureError(`${who}: "additionalFeature" needs a "name" and a "text".`);
  return {
    id,
    name,
    sourceReference: str(who, 'sourceReference', c.sourceReference),
    description: str(who, 'description', c.description),
    favouredSkillChoices: strList(who, 'favouredSkillChoices', c.favouredSkillChoices, true),
    favouredSkillCount: num(who, 'favouredSkillCount', c.favouredSkillCount, 2),
    additionalFeature: {
      ...rule(who, 'additionalFeature', feature),
      choices: strList(who, 'additionalFeature.choices', feature.choices),
    },
    shadowPath: rule(who, 'shadowPath', c.shadowPath),
  };
}

/** Whether this culture may use a piece of gear, by name. */
export function cultureAllowsGear(culture: Culture, gearName: string, isWeapon: boolean): boolean {
  const key = gearName.trim().toLowerCase();
  const { allowedWeapons, forbiddenGear } = culture.gearRestrictions;
  if (forbiddenGear.some((g) => g.trim().toLowerCase() === key)) return false;
  if (isWeapon && allowedWeapons.length > 0) {
    return allowedWeapons.some((g) => g.trim().toLowerCase() === key);
  }
  return true;
}
