// A new campaign with the same heroes: each comes back as they set out.
// What play changed is undone; what the player wrote on the sheet stays,
// since copying a sheet in is setup, not play (HeroSheet edits are not
// logged for that reason).
//
// Play changes a hero in four ways the app knows of:
// - resources (Endurance, Hope, Fatigue, Shadow, Shadow points and scars);
// - wounds;
// - Adventure and Skill points earned (Strider Mode p.21);
// - ranks bought with them in a Fellowship Phase (core p.119), each logged
//   as a spend whose payload names the target and its new rank.
// The log is read before it is cleared, so the ranks can be given back.

import { createChronicle } from './chronicle.ts';
import type { ExperienceTarget } from './experience.ts';
import type { Chronicle, Hero, LogEntry } from './types.ts';

export interface FreshHero {
  hero: Hero;
  /** What changes, in words, for the confirmation screen. Empty when the hero is already as they set out. */
  changes: string[];
}

function spendTarget(entry: LogEntry): ExperienceTarget | null {
  const t = entry.payload.target as ExperienceTarget | undefined;
  return entry.type === 'resource-change' && t && typeof t.newRank === 'number' && typeof entry.payload.cost === 'number'
    ? t
    : null;
}

/** The hero as they set out: ranks bought in play given back, every pool full, every mark of the road gone. */
export function heroAsTheySetOut(hero: Hero, log: readonly LogEntry[]): FreshHero {
  const changes: string[] = [];
  const skills = { ...hero.skills };
  const proficiencies = { ...hero.combatProficiencies };
  let { valour, wisdom } = hero;

  // A rank raised twice goes back to the rank before the first raise: the
  // lowest "new rank − 1" among its spends.
  const before = { skills: { ...skills }, proficiencies: { ...proficiencies }, valour, wisdom };
  for (const entry of log) {
    const target = entry.heroId === hero.id ? spendTarget(entry) : null;
    if (!target) continue;
    const rank = target.newRank - 1;
    if (target.kind === 'skill') skills[target.name] = Math.min(skills[target.name] ?? rank, rank);
    else if (target.kind === 'proficiency') proficiencies[target.name] = Math.min(proficiencies[target.name] ?? rank, rank);
    else if (target.kind === 'valour') valour = Math.min(valour, rank);
    else wisdom = Math.min(wisdom, rank);
  }
  for (const name of Object.keys(skills)) {
    if (skills[name] !== before.skills[name]) changes.push(`${name} ${before.skills[name]} → ${skills[name]}`);
  }
  for (const name of Object.keys(proficiencies)) {
    if (proficiencies[name] !== before.proficiencies[name]) {
      changes.push(`${name} ${before.proficiencies[name]} → ${proficiencies[name]}`);
    }
  }
  if (valour !== before.valour) changes.push(`Valour ${before.valour} → ${valour}`);
  if (wisdom !== before.wisdom) changes.push(`Wisdom ${before.wisdom} → ${wisdom}`);

  const r = hero.resources;
  if (r.endurance !== r.enduranceMax) changes.push(`Endurance back to ${r.enduranceMax}`);
  if (r.hope !== r.hopeMax) changes.push(`Hope back to ${r.hopeMax}`);
  if (r.fatigue) changes.push('Fatigue gone');
  if (r.shadow || r.shadowPoints || r.shadowScars) changes.push('Shadow gone');
  if (hero.wounded || hero.dying) changes.push('wounds healed');
  if (hero.adventurePoints || hero.skillPoints) changes.push('unspent Adventure and Skill points cleared');

  return {
    hero: {
      ...hero,
      skills,
      combatProficiencies: proficiencies,
      valour,
      wisdom,
      resources: { ...r, endurance: r.enduranceMax, hope: r.hopeMax, fatigue: 0, shadow: 0, shadowPoints: 0, shadowScars: 0 },
      adventurePoints: 0,
      skillPoints: 0,
      wounded: false,
      woundTreated: false,
      injuryDays: 0,
      dying: false,
    },
    changes,
  };
}

/**
 * A blank chronicle for the same company. The table settings carry over
 * (who rolls the dice; whether the Eye of Mordor is tracked, back at its
 * starting score); the world, the year, home and patron start afresh.
 */
export function chronicleForHeroes(old: Chronicle, heroes: Hero[]): Chronicle {
  const fresh = createChronicle();
  return {
    ...fresh,
    company: heroes,
    activeHeroId: heroes.some((h) => h.id === old.activeHeroId) ? old.activeHeroId : (heroes[0]?.id ?? null),
    diceInputMode: old.diceInputMode,
    eyeAwareness: old.eyeAwareness
      ? { ...fresh.eyeAwareness!, enabled: old.eyeAwareness.enabled, startingScore: old.eyeAwareness.startingScore, score: old.eyeAwareness.startingScore }
      : fresh.eyeAwareness,
  };
}
