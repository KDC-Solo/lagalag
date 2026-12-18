import type { FirstSceneState } from './firstScene.ts';
import type { PatronState } from './patron.ts';
import type { TaleState } from './tale.ts';
import type { MapPoint } from './worldMap.ts';
import type { LandmarkVisit } from './landmark.ts';
import type { RoadJourney } from './road.ts';
import type { HexMemory } from './hexMemory.ts';
import type { VariantEffects } from './creation.ts';
// Core data model — PRD §7.

import type { EyeAwarenessState } from './eyeAwareness.ts';
import type { Armour, Weapon } from './gear.ts';

export type DiceInputMode = 'app-rolls' | 'player-rolls' | 'hybrid';

export interface Attributes {
  strength: number;
  heart: number;
  wits: number;
}

/**
 * Live per-hero resources (F1.14). Endurance doubles as the Fatigue
 * threshold — a hero is Weary once Fatigue reaches current Endurance
 * (F1.15) — so there is deliberately no separate "max Endurance" field;
 * damage lowers Endurance directly, which is what makes a hurt hero grow
 * Weary sooner. Starting values are entered by the player from their own
 * character sheet; the app does not compute them.
 */
export interface Resources {
  /** Current values. */
  endurance: number;
  hope: number;
  /** Maximum ratings, set at creation; what the bars are drawn against. */
  enduranceMax: number;
  hopeMax: number;
  fatigue: number;
  shadow: number;
  shadowScars: number;
}

/**
 * F1.1. Skill and combat-proficiency names are open string keys, not a
 * fixed union — `src/data/skills.ts` seeds the standard eighteen as a
 * starting point (NG2: the app is not a rules teacher; the player's own
 * book is authoritative, and every field here is editable per N7).
 */
/**
 * A hero's portrait (see portrait.ts). `image` is what is shown: the framed
 * square. `source` is the picture as chosen (scaled down) and `crop` the
 * square cut from it, kept so the framing can be adjusted later without
 * choosing the file again. Both images are embedded data: URLs, never links.
 */
export interface Portrait {
  image: string;
  source: string;
  crop: PortraitCrop;
}

/** A square cut from a picture: its top-left corner as fractions of the
 * picture's width (x) and height (y), its side as a fraction of the width. */
export interface PortraitCrop {
  x: number;
  y: number;
  size: number;
}

export interface Hero {
  id: string;
  name: string;
  culture: string;
  calling: string;
  attributes: Attributes;
  /** skill name -> rank */
  skills: Record<string, number>;
  /** proficiency name -> rank */
  combatProficiencies: Record<string, number>;
  valour: number;
  wisdom: number;
  virtues: string[];
  rewards: string[];
  gear: string[];
  patron: string;
  resources: Resources;
  /**
   * F4.4's spend pools (Strider Mode p.21, "Experience Milestones"): two
   * separate currencies, not one generic "experience." Adventure Points and
   * Skill Points are earned by different milestones and — per the core
   * rulebook, not on file here — likely spend differently too; the engine
   * doesn't assume which currency pays for which advancement (see
   * fellowshipPhase.ts), matching NG2.
   */
  adventurePoints: number;
  skillPoints: number;
  /**
   * F5.4 — Wounded status and whether the wound has been treated. The
   * recovery mechanics themselves (treatment rolls, days on the recovery
   * track) are core-rulebook content, so these are player-advanced flags
   * (see hero.ts). Optional so pre-Phase-5 stored heroes load unchanged —
   * absent means false.
   */
  wounded?: boolean;
  woundTreated?: boolean;
  /** Days a Severe Injury takes to mend (core p.101). */
  injuryDays?: number;
  /** Dying: needs a successful HEALING roll within about an hour (p.101). */
  dying?: boolean;
  /** F1.1 — chosen at creation. Favoured skills roll an extra Feat die
   * in the book; the app surfaces them so the player can apply that,
   * rather than asserting the rule itself. Optional for heroes made
   * before character creation existed. */
  favouredSkills?: string[];
  distinctiveFeatures?: string[];
  /** Derived from the culture at creation (WITS + culture base). */
  parry?: number;
  /** Chosen from the imported libraries. Stored whole rather than by id
   * so a hero keeps working if the library entry is later deleted or
   * re-imported with new ids. */
  weapons?: Weapon[];
  armour?: Armour[];
  /** Recorded at creation (core rules step 7). Absent for quick-start
   * and hand-entered heroes, which skip guided creation. */
  age?: number;
  /** The quick start's hero: made-up numbers to try the app with, labelled
   * as such on the sheet so nobody mistakes them for a book's hero. */
  sample?: boolean;
  /** The player's own picture of the hero, chosen on the sheet or at
   * creation and framed there. Stored on the hero so it travels in the
   * character file and in backups; shown in place of the culture's picture. */
  portrait?: Portrait;
  /** The culture's blessing and the calling's Shadow Path, copied whole
   * at creation so the sheet can say what they *do* without the culture
   * library — same reasoning as storing gear whole. */
  culturalBlessing?: { name: string; text: string; effects?: { halveArmourLoad?: boolean } };
  /** One per Calling — an Elf-lord has two. */
  shadowPaths?: { name: string; text: string }[];
  standardOfLiving?: string;
  /** A supplement's special kind of hero (e.g. "Elf-lord") and the rules
   * it brings, copied whole for the sheet. */
  variant?: { name: string; rules: { name: string; text: string }[]; effects: VariantEffects };
  /** Starting (and later) Virtues and Rewards with their text, for the
   * sheet. `virtues`/`rewards` keep just the names. */
  virtueRules?: { name: string; text: string }[];
  rewardRules?: { name: string; text: string }[];
  /** Added to an Attribute's TN (negative makes rolls easier), e.g. from
   * a Virtue that lowers one TN. */
  targetNumberModifiers?: Partial<Record<'strength' | 'heart' | 'wits', number>>;
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export interface Chronicle {
  id: string;
  schemaVersion: number;
  createdAt: string; // ISO 8601
  /** The campaign's name, the player's own: a campaign may go unnamed. */
  name?: string;
  currentYear: number;
  /** The season of the chronicle's present — tints the world band. */
  season: Season;
  currentLocation: string;
  /** Landmarks the company has gone to: what they saw and earned there. */
  landmarkVisits: LandmarkVisit[];
  /** The company's safe haven (core rules p.53): where it began, and comes home to rest. */
  safeHaven?: (MapPoint & { name: string }) | null;
  /** The company's patron and the quest it is on (core p.52; Strider Mode p.5-7). */
  patron?: PatronState | null;
  /** Where the company is in a tale it follows (tale.ts). */
  tale?: TaleState | null;
  /** The journey under way on the Road (core rules p.109-115), if any. */
  road?: RoadJourney | null;
  /** The quick-start hero's first scene and how far it has gone (firstScene.ts). */
  firstScene?: FirstSceneState | null;
  /** Where the company is on a world map, when the player has put them there. A landmark visit in progress shows there instead. */
  mapMarker?: MapPoint;
  /** What the company remembers of each world map, by map id: hexes it has been in, and the player's pins and notes (hexMemory.ts). */
  hexMemory?: Record<string, HexMemory>;
  phaseCount: number;
  company: Hero[];
  /** F1.3 — all rolls default to this hero. Null only when the company is empty. */
  activeHeroId: string | null;
  diceInputMode: DiceInputMode;
  /** Session ids, most recent last. Sessions themselves aren't modeled yet. */
  sessionList: string[];
  /** The Eye of Mordor (Strider Mode p.13-14). Optional in the book, so
   * opt-in here; absent on chronicles created before it existed. */
  eyeAwareness?: EyeAwarenessState;
}

export type LogEntryType =
  | 'roll'
  | 'resource-change'
  | 'company-change'
  | 'oracle'
  | 'prose'
  | 'journey-event'
  | 'fellowship-event'
  | 'combat-event'
  | 'eye-awareness'
  | 'system';

/**
 * Atomic record of anything that happened (PRD §7, D7). The log is
 * append-only; current state is derived from or reconciled against it, and
 * undo/audit/chronicle-view all fall out of this one mechanism rather than
 * being tracked separately.
 */
export interface LogEntry {
  id: string;
  timestamp: string; // ISO 8601
  type: LogEntryType;
  heroId: string | null;
  inputMode: DiceInputMode | null;
  /** Free-form structured payload; shape depends on `type`. */
  payload: Record<string, unknown>;
  prose: string | null;
  /** The id of whatever step-template run (Journey, FellowshipPhase, or
   * Combat) produced this entry, if any — reused across all three rather
   * than adding more id fields, so chronicle filtering (F6.1) works
   * uniformly. */
  journeyId: string | null;
  sessionId: string | null;
}

// Bumped for the Eye of Mordor tracker (F8.x). Backwards compatible with
// versions 5-8: every field added since 5 is optional, and newer
// collections simply may be absent from older exports.
export const SCHEMA_VERSION = 16;
