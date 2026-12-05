// How the foes fight when nobody plays the Loremaster: the choices the
// core rules leave to them (spending Hate or Resolve, core p.143; Success
// icons on special damage, p.144; Fell Abilities, p.144) made by the app,
// at the difficulty the player picks. "By the book" is Strider Mode p.15:
// a foe uses whatever gives it a clear advantage, spending what it needs.
//
// Fell Abilities arrive as text in a pack's stat block. The ones the app
// can play are recognised by name ("Snake-like Speed: …"); the rest stay
// on the foe's card for the player to apply. The rules below are written
// in Lagalag's own words.

import type { FeatDieFace } from './dice.ts';
import { damageFoe, type Combat, type Foe, type FoeAttack } from './combat.ts';
import type { Hero } from './types.ts';

export type FoeTactics = 'gentle' | 'book' | 'merciless';

export const FOE_TACTICS: Record<FoeTactics, { label: string; teach: string; logLine: string }> = {
  gentle: {
    label: 'Gentle',
    logLine: 'The foes now hold back (Gentle).',
    teach: 'Foes fight but hold back: they never spend Hate on extra dice or abilities, and every six goes on a Heavy Blow. For learning, or a hero not ready for the worst.',
  },
  book: {
    label: 'By the book',
    logLine: 'The foes now fight by the book.',
    teach: 'Foes do what clearly helps them (Strider Mode p.15): extra dice and abilities while they have Hate to spare, sixes where they hurt most. They keep their last point, since a foe without Hate is Weary, unless spending it saves their life.',
  },
  merciless: {
    label: 'Merciless',
    logLine: 'The foes now fight without mercy (Merciless).',
    teach: 'Foes spend every point of Hate they may, whenever it helps, down to the last.',
  },
};

/** What the fight is like where it matters to a Fell Ability. */
export interface BattleConditions {
  dark: boolean;
  sunlight: boolean;
  /** A hero fighting up close bears a torch or other fire. */
  fire: boolean;
}

export const NO_CONDITIONS: BattleConditions = { dark: false, sunlight: false, fire: false };

// ── Fell Abilities ─────────────────────────────────────────────────────

export type FellKey =
  | 'fierce'
  | 'snake-like-speed'
  | 'horrible-strength'
  | 'thick-hide'
  | 'deathless'
  | 'hideous-toughness'
  | 'hatred'
  | 'deadly-wound'
  | 'denizen-of-the-dark'
  | 'hate-sunlight'
  | 'fear-of-fire'
  | 'craven';

/** What the app does for each one it plays, in a line for the foe's card. */
export const FELL_PLAYED: Record<FellKey, string> = {
  fierce: 'It spends 1 Hate on an attack for an extra die and a Favoured roll.',
  'snake-like-speed': 'It spends 1 Hate to make your attack on it Ill-favoured.',
  'horrible-strength': 'After a Piercing Blow, it spends 1 Hate to make your Protection roll Ill-favoured.',
  'thick-hide': 'It spends 1 Hate for two extra dice on its Protection roll.',
  deathless: 'It spends 1 Hate to shrug off a Wound, or to rise again at full Endurance when it would fall.',
  'hideous-toughness': 'A blow that would bring it to 0 Endurance makes it roll Protection instead.',
  hatred: 'Its rolls are Favoured against the folk it hates.',
  'deadly-wound': 'A Wound it deals is rolled for on an Ill-favoured Feat die.',
  'denizen-of-the-dark': 'Its attacks are Favoured in the dark.',
  'hate-sunlight': 'It loses 1 Hate each round in full sunlight.',
  'fear-of-fire': 'It loses 1 Hate each round it fights someone bearing fire.',
  craven: 'It loses 1 Hate when Intimidate Foe shakes it.',
};

export interface FellAbility {
  name: string;
  text: string;
  key: FellKey | null;
  /** For Hatred: whom it hates, as written ("Dwarves"). */
  target?: string;
}

const KEYS: [RegExp, FellKey][] = [
  [/^fierce$/i, 'fierce'],
  [/^snake-like speed$/i, 'snake-like-speed'],
  // Some stat blocks give the same rule another name (Thick Bark on a tree).
  [/^(horrible|great) strength$/i, 'horrible-strength'],
  [/^thick (hide|armour|bark)$/i, 'thick-hide'],
  [/^deathless$/i, 'deathless'],
  [/^(hideous|mighty) toughness$/i, 'hideous-toughness'],
  [/^hatred\b/i, 'hatred'],
  [/^deadly wound$/i, 'deadly-wound'],
  [/^denizen of the dark$/i, 'denizen-of-the-dark'],
  [/^hates? sunlight$/i, 'hate-sunlight'],
  [/^fear of fire$/i, 'fear-of-fire'],
  [/^craven$/i, 'craven'],
];

/**
 * A stat block's Fell Abilities, one per "Name: what it does." Whatever
 * comes before the first named one (its Distinctive Features) is skipped.
 */
export function parseFellAbilities(text: string): FellAbility[] {
  const head = /(?:^|(?<=[.!?])\s+)([A-Z][A-Za-z'’-]*(?:[ -][A-Za-z'’-]+){0,4}(?: \([^)]*\))?):\s/g;
  const found: { name: string; at: number; end: number }[] = [];
  for (const m of text.matchAll(head)) found.push({ name: m[1], at: m.index!, end: m.index! + m[0].length });
  return found.map((f, i) => {
    const body = text.slice(f.end, i + 1 < found.length ? found[i + 1].at : undefined).trim();
    const key = KEYS.find(([re]) => re.test(f.name))?.[1] ?? null;
    const target = key === 'hatred' ? /\(([^)]+)\)/.exec(f.name)?.[1] : undefined;
    return { name: f.name, text: body, key, ...(target ? { target } : {}) };
  });
}

export function hasFell(foe: Foe, key: FellKey): FellAbility | null {
  return parseFellAbilities(foe.fellAbilities).find((a) => a.key === key) ?? null;
}

/** "Dwarves" and "Dwarf of Durin's Folk" are the same folk: compare word stems. */
export function hates(foe: Foe, hero: Hero): boolean {
  const a = hasFell(foe, 'hatred');
  if (!a?.target) return false;
  const stem = a.target.trim().toLowerCase().slice(0, 4);
  return stem.length >= 3 && hero.culture.toLowerCase().split(/[^a-z]+/).some((w) => w.startsWith(stem));
}

// ── Spending Hate ──────────────────────────────────────────────────────

export function canSpendHate(foe: Foe): boolean {
  return foe.hate > 0 && foe.hateSpent < foe.might;
}

/**
 * Whether the foe spends a point of Hate now. `saves` marks a spend that
 * keeps it alive or whole (Deathless), which a foe by the book makes even
 * with its last point.
 */
export function willSpendHate(tactics: FoeTactics, foe: Foe, saves = false): boolean {
  if (!canSpendHate(foe) || tactics === 'gentle') return false;
  if (tactics === 'merciless') return true;
  return foe.hate > 1 || saves;
}

export function spendHate(c: Combat, foeId: string): Combat {
  return {
    ...c,
    foes: c.foes.map((f) => (f.id === foeId ? { ...f, hate: f.hate - 1, hateSpent: f.hateSpent + 1 } : f)),
  };
}

// ── The foe's attack ───────────────────────────────────────────────────

export interface FoeAttackPlan {
  /** Hate spent before the roll: 0 or 1. */
  hate: number;
  extraDice: number;
  favoured: boolean;
  /** Why, in words, for the dice notes. */
  notes: { dice: number; why: string }[];
  favouredWhy: string[];
}

/** What the foe adds to an attack on this hero, and the Hate it spends. */
export function planFoeAttack(c: Combat, foe: Foe, hero: Hero): FoeAttackPlan {
  const plan: FoeAttackPlan = { hate: 0, extraDice: 0, favoured: false, notes: [], favouredWhy: [] };
  const conditions = c.conditions ?? NO_CONDITIONS;
  if (hates(foe, hero)) plan.favouredWhy.push(`its hatred of ${hasFell(foe, 'hatred')?.target}`);
  if (conditions.dark && hasFell(foe, 'denizen-of-the-dark')) plan.favouredWhy.push('the dark is its home');
  if (willSpendHate(c.foeTactics, foe)) {
    plan.hate = 1;
    plan.extraDice = 1;
    if (hasFell(foe, 'fierce')) {
      plan.notes.push({ dice: 1, why: `${foe.name} spends 1 Hate (Fierce: a die, and the roll is Favoured)` });
      plan.favouredWhy.push('Fierce');
    } else {
      plan.notes.push({ dice: 1, why: `${foe.name} spends 1 Hate` });
    }
  }
  plan.favoured = plan.favouredWhy.length > 0;
  return plan;
}

/**
 * Where the foe's Success icons go (core p.144; Strider Mode p.15): by the
 * book, onto its own special damage where it does something now (Pierce
 * when it turns the blow into a Piercing Blow, Break Shield against a
 * shield, Seize once), the rest on Heavy Blow, which any foe may always
 * choose. Gentle foes take only Heavy Blows.
 */
export function chooseFoeSpecials(
  tactics: FoeTactics,
  attack: FoeAttack,
  icons: number,
  ctx: { face: FeatDieFace; heroHasShield: boolean },
): string[] {
  if (icons <= 0) return [];
  const out: string[] = [];
  const own = tactics === 'gentle' ? [] : attack.specials.map((s) => s.toLowerCase());
  if (own.includes('pierce') && typeof ctx.face === 'number' && ctx.face < 10 && ctx.face + 2 >= 10) out.push('Pierce');
  if (out.length < icons && own.includes('break shield') && ctx.heroHasShield) out.push('Break Shield');
  if (out.length < icons && own.includes('seize')) out.push('Seize');
  while (out.length < icons) out.push('Heavy Blow');
  return out;
}

// ── The hero's attack on the foe ───────────────────────────────────────

/** Snake-like Speed: whether the foe makes this attack on it Ill-favoured. */
export function dodgesAttack(c: Combat, foe: Foe): boolean {
  return !!hasFell(foe, 'snake-like-speed') && willSpendHate(c.foeTactics, foe);
}

export interface FoeHitOutcome {
  combat: Combat;
  /** The blow forces a Piercing Blow even if it was not one (Hideous Toughness). */
  forcePiercing: boolean;
  notes: string[];
}

/**
 * A hero's blow lands on a foe: Endurance lost, with the foe's toughness
 * playing its part. Hideous Toughness turns a felling blow into a Piercing
 * Blow (its Endurance is set afterwards, by `afterToughness`); Deathless
 * may spend a point to rise again at full Endurance.
 */
export function landBlowOnFoe(c: Combat, foeId: string, damage: number, unarmed: boolean): FoeHitOutcome {
  const foe = c.foes.find((f) => f.id === foeId)!;
  const notes: string[] = [];
  const tough = hasFell(foe, 'hideous-toughness');
  if (tough && unarmed && /unarmed/i.test(tough.text)) {
    return { combat: c, forcePiercing: false, notes: [`Bare hands do nothing to ${foe.name} (${tough.name}).`] };
  }
  const left = foe.endurance - damage;
  if (left <= 0 && foe.wounds < foe.might) {
    if (tough) {
      notes.push(`The blow would fell ${foe.name}, but its ${tough.name} turns it into a Piercing Blow.`);
      return { combat: setEndurance(c, foeId, Math.max(1, foe.endurance)), forcePiercing: true, notes };
    }
    if (hasFell(foe, 'deathless') && willSpendHate(c.foeTactics, foe, true)) {
      notes.push(`${foe.name} should fall, but it is Deathless: it spends 1 Hate and rises at full Endurance.`);
      return { combat: setEndurance(spendHate(c, foeId), foeId, foe.enduranceMax), forcePiercing: false, notes };
    }
  }
  return { combat: damageFoe(c, foeId, damage, false), forcePiercing: false, notes };
}

/** After Hideous Toughness forced a Piercing Blow and the foe still stands. */
export function afterToughness(c: Combat, foeId: string): Combat {
  const foe = c.foes.find((f) => f.id === foeId)!;
  if (foe.status !== 'active') return c;
  const full = /full/i.test(hasFell(foe, 'hideous-toughness')?.text ?? '');
  return setEndurance(c, foeId, full ? foe.enduranceMax : Math.ceil(foe.enduranceMax / 2));
}

export interface FoeProtectionPlan {
  hate: number;
  extraDice: number;
  favoured: boolean;
  why: string | null;
}

/** The foe's Protection roll against a Piercing Blow: Thick Hide, or a plain Hate die. */
export function planFoeProtection(c: Combat, foe: Foe, hero: Hero): FoeProtectionPlan {
  const favoured = hates(foe, hero);
  if (!willSpendHate(c.foeTactics, foe)) return { hate: 0, extraDice: 0, favoured, why: null };
  const hide = hasFell(foe, 'thick-hide');
  return hide
    ? { hate: 1, extraDice: 2, favoured, why: `spending 1 Hate: ${hide.name}, two dice` }
    : { hate: 1, extraDice: 1, favoured, why: 'spending 1 Hate for a die' };
}

/** Deathless against a Wound the foe has just taken. */
export function shrugsOffWound(c: Combat, foe: Foe): boolean {
  return !!hasFell(foe, 'deathless') && willSpendHate(c.foeTactics, foe, true);
}

// ── Round by round ─────────────────────────────────────────────────────

/** Hate lost as a new round begins: sunlight, fire. */
export function roundStartLosses(c: Combat): { combat: Combat; notes: string[] } {
  const conditions = c.conditions ?? NO_CONDITIONS;
  const notes: string[] = [];
  let next = c;
  for (const f of c.foes) {
    if (f.status !== 'active' || f.hate <= 0) continue;
    let lose = 0;
    if (conditions.sunlight && hasFell(f, 'hate-sunlight')) {
      lose++;
      notes.push(`${f.name} cringes in the sunlight and loses 1 Hate.`);
    }
    if (conditions.fire && f.engaged && hasFell(f, 'fear-of-fire')) {
      lose++;
      notes.push(`${f.name} shrinks from the fire and loses 1 Hate.`);
    }
    if (lose) next = { ...next, foes: next.foes.map((x) => (x.id === f.id ? { ...x, hate: Math.max(0, x.hate - lose) } : x)) };
  }
  return { combat: next, notes };
}

/** Which conditions matter in this fight: only those some foe cares about. */
export function relevantConditions(c: Combat): (keyof BattleConditions)[] {
  const out: (keyof BattleConditions)[] = [];
  const any = (k: FellKey) => c.foes.some((f) => f.status === 'active' && hasFell(f, k));
  if (any('denizen-of-the-dark')) out.push('dark');
  if (any('hate-sunlight')) out.push('sunlight');
  if (any('fear-of-fire')) out.push('fire');
  return out;
}

export const CONDITION_LABEL: Record<keyof BattleConditions, string> = {
  dark: 'It is dark',
  sunlight: 'Under the full sun',
  fire: 'You bear a torch or fire',
};

// ── Wounds the foe deals ───────────────────────────────────────────────

/** Ill-favoured for a wound's severity: the worse of two faces for the hero (Eye, then more days, then a rune). */
export function worseWoundFace(a: FeatDieFace, b: FeatDieFace): FeatDieFace {
  const badness = (f: FeatDieFace) => (f === 'eye' ? 99 : f === 'rune' ? -1 : f);
  return badness(a) >= badness(b) ? a : b;
}

// ── Small helpers ──────────────────────────────────────────────────────

function setEndurance(c: Combat, foeId: string, endurance: number): Combat {
  return { ...c, foes: c.foes.map((f) => (f.id === foeId ? { ...f, endurance } : f)) };
}
