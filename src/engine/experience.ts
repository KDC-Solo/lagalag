// F4.4 — earning and spending Adventure/Skill Points. Strider Mode p.21's
// "Experience Milestones" table is mechanical/procedural (a trigger →
// reward list, not narrative table content), so — like the TN formula and
// the Telling Table's chance bands — it's encoded directly; see D8/D9.
// Spending follows the core rules p.119 (now on file): Skill points buy
// Skill ranks (Training); Adventure points buy Combat Proficiency ranks,
// Valour or Wisdom (Growth), each new level costing per the Experience
// Points Costs table; at most one rank per Skill and per Proficiency in one
// Fellowship Phase, and Valour or Wisdom, not both.

import type { Hero } from './types.ts';

export interface ExperienceMilestone {
  name: string;
  adventurePoints: number;
  skillPoints: number;
}

/** Strider Mode p.21, "Experience Milestones." */
export const EXPERIENCE_MILESTONES: readonly ExperienceMilestone[] = [
  { name: 'Accept a mission from a patron', adventurePoints: 1, skillPoints: 0 },
  { name: 'Achieve a notable personal goal', adventurePoints: 1, skillPoints: 1 },
  { name: "Complete a patron's mission", adventurePoints: 1, skillPoints: 1 },
  { name: 'Complete a meaningful journey', adventurePoints: 0, skillPoints: 2 },
  { name: 'Face a Noteworthy Encounter during a journey', adventurePoints: 0, skillPoints: 1 },
  { name: 'Reveal a significant location or discovery', adventurePoints: 1, skillPoints: 0 },
  { name: 'Overcome a tricky obstacle', adventurePoints: 0, skillPoints: 1 },
  { name: 'Participate in a Council', adventurePoints: 0, skillPoints: 1 },
  { name: 'Survive a dangerous combat', adventurePoints: 1, skillPoints: 0 },
  { name: 'Face a Revelation Episode', adventurePoints: 1, skillPoints: 0 },
];

export function awardMilestone(hero: Hero, milestone: ExperienceMilestone): Hero {
  return {
    ...hero,
    adventurePoints: hero.adventurePoints + milestone.adventurePoints,
    skillPoints: hero.skillPoints + milestone.skillPoints,
  };
}

export type ExperienceCurrency = 'adventure' | 'skill';

export type ExperienceTarget =
  | { kind: 'skill'; name: string; newRank: number }
  | { kind: 'proficiency'; name: string; newRank: number }
  | { kind: 'valour'; newRank: number }
  | { kind: 'wisdom'; newRank: number };

export class InsufficientExperienceError extends Error {}

function currencyField(currency: ExperienceCurrency): 'adventurePoints' | 'skillPoints' {
  return currency === 'adventure' ? 'adventurePoints' : 'skillPoints';
}

/** F4.4 — validates cost against the hero's current pool before applying
 * the advancement. Throws rather than silently clamping: overspending
 * should never happen unnoticed. */
export function applyExperienceSpend(
  hero: Hero,
  currency: ExperienceCurrency,
  cost: number,
  target: ExperienceTarget,
): Hero {
  const field = currencyField(currency);
  if (cost > hero[field]) {
    throw new InsufficientExperienceError(
      `Not enough ${currency === 'adventure' ? 'Adventure' : 'Skill'} Points (have ${hero[field]}, need ${cost}).`,
    );
  }
  let updated: Hero = { ...hero, [field]: hero[field] - cost };
  switch (target.kind) {
    case 'skill':
      updated = { ...updated, skills: { ...updated.skills, [target.name]: target.newRank } };
      break;
    case 'proficiency':
      updated = {
        ...updated,
        combatProficiencies: { ...updated.combatProficiencies, [target.name]: target.newRank },
      };
      break;
    case 'valour':
      updated = { ...updated, valour: target.newRank };
      break;
    case 'wisdom':
      updated = { ...updated, wisdom: target.newRank };
      break;
  }
  return updated;
}

/** Core rules p.119, Experience Points Costs: the cost of reaching each
 * level (1-6) of a Skill or Combat Proficiency, or rank (2-6) of Valour or
 * Wisdom. */
export const ADVANCEMENT_COSTS: readonly number[] = [4, 8, 12, 20, 26, 30];

export function advancementCost(newRank: number): number | null {
  return ADVANCEMENT_COSTS[newRank - 1] ?? null;
}

export interface AdvancementOption {
  target: ExperienceTarget;
  currency: ExperienceCurrency;
  label: string;
  from: number;
  cost: number;
  /** Why it can't be bought now, if it can't. */
  blocked: string | null;
}

function key(t: ExperienceTarget): string {
  return t.kind === 'skill' || t.kind === 'proficiency' ? `${t.kind}:${t.name}` : t.kind;
}

/**
 * Everything the hero could raise by one rank this Fellowship Phase, with
 * its price and, where it can't be bought, the reason. `raised` is what was
 * already bought this phase (from the log).
 */
export function advancementOptions(
  hero: Hero,
  raised: ExperienceTarget[],
  skillOrder: readonly string[],
  proficiencies: readonly string[],
): AdvancementOption[] {
  const done = new Set(raised.map(key));
  const out: AdvancementOption[] = [];
  const add = (target: ExperienceTarget, currency: ExperienceCurrency, label: string, from: number, sameAs?: string) => {
    const cost = advancementCost(target.newRank);
    if (cost === null) return; // already at the top of the table
    const pool = currency === 'skill' ? hero.skillPoints : hero.adventurePoints;
    const points = currency === 'skill' ? 'Skill' : 'Adventure';
    const blocked = done.has(key(target))
      ? 'Already raised during this rest: one rank each time.'
      : sameAs && done.has(sameAs)
        ? 'Valour or Wisdom, not both, in one rest.'
        : cost > pool
          ? `Needs ${cost} ${points} points; you have ${pool}.`
          : null;
    out.push({ target, currency, label, from, cost, blocked });
  };
  const skills = [...skillOrder, ...Object.keys(hero.skills).filter((s) => !skillOrder.includes(s))];
  for (const name of skills) {
    const rank = hero.skills[name] ?? 0;
    add({ kind: 'skill', name, newRank: rank + 1 }, 'skill', name, rank);
  }
  const profs = [...proficiencies, ...Object.keys(hero.combatProficiencies).filter((p) => !proficiencies.includes(p))];
  for (const name of profs) {
    const rank = hero.combatProficiencies[name] ?? 0;
    add({ kind: 'proficiency', name, newRank: rank + 1 }, 'adventure', name, rank);
  }
  add({ kind: 'valour', newRank: hero.valour + 1 }, 'adventure', 'Valour', hero.valour, 'wisdom');
  add({ kind: 'wisdom', newRank: hero.wisdom + 1 }, 'adventure', 'Wisdom', hero.wisdom, 'valour');
  return out;
}
