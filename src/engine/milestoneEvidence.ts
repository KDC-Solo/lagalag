// What the chronicle itself shows happened since the last rest, to keep the
// Strider Mode p.21 milestones honest: a milestone the record can see is
// counted for the player and can't be claimed more often than it happened;
// one only the player can judge (a personal goal, a tricky obstacle) is
// theirs to claim, at most once a rest.

import type { Combat } from './combat.ts';
import { EXPERIENCE_MILESTONES } from './experience.ts';
import type { Landmark, LandmarkVisit } from './landmark.ts';
import type { LogEntry } from './types.ts';

export interface MilestoneLimit {
  /** How many times the record shows it, or null when only the player can tell. */
  recorded: number | null;
  /** The most that can be claimed this rest. */
  max: number;
  /** Where the number comes from, in plain words. */
  why: string;
}

/** A milestone only the player can judge may be claimed once per rest. */
export const JUDGED_MAX = 1;

export function milestoneLimits(args: {
  /** When the previous rest began; null if there hasn't been one. */
  since: string | null;
  combats: Combat[];
  visits: LandmarkVisit[];
  landmarks: Landmark[];
  log: LogEntry[];
}): Record<string, MilestoneLimit> {
  const after = (t: string) => !args.since || t > args.since;

  const fights = args.combats.filter((c) => c.status === 'ended' && after(c.createdAt) && !/fallen/i.test(c.outcome ?? '')).length;
  const councils = args.log.filter((e) => typeof e.payload?.council === 'string' && after(e.timestamp)).length;
  const quests = (what: string) => args.log.filter((e) => e.payload?.patronQuest === what && after(e.timestamp)).length;
  const accepted = quests('accepted');
  const completed = quests('completed');
  const visits = args.visits.filter((v) => after(v.startedAt));
  const places = new Set(visits.map((v) => v.landmarkId)).size;
  const lore = visits.reduce((n, v) => n + v.revealed.length, 0);

  const recorded: Record<string, MilestoneLimit> = {
    'Survive a dangerous combat': { recorded: fights, max: fights, why: `${fights} fight${fights === 1 ? '' : 's'} survived since your last rest` },
    'Participate in a Council': { recorded: councils, max: councils, why: `${councils} council${councils === 1 ? '' : 's'} since your last rest` },
    'Accept a mission from a patron': { recorded: accepted, max: accepted, why: `${accepted} quest${accepted === 1 ? '' : 's'} taken from your patron since your last rest` },
    "Complete a patron's mission": { recorded: completed, max: completed, why: `${completed} quest${completed === 1 ? '' : 's'} for your patron finished since your last rest` },
    'Reveal a significant location or discovery': {
      recorded: places + lore,
      max: places + lore,
      why: `${places} place${places === 1 ? '' : 's'} explored and ${lore} thing${lore === 1 ? '' : 's'} learned since your last rest`,
    },
  };
  const out: Record<string, MilestoneLimit> = {};
  for (const m of EXPERIENCE_MILESTONES) {
    out[m.name] = recorded[m.name] ?? { recorded: null, max: JUDGED_MAX, why: 'only you can judge this: once a rest, if it happened' };
  }
  return out;
}
