import type { RoadJourney } from './road.ts';
// Which part of the game the company is in, said in plain words on every
// page. The One Ring alternates two phases: the Adventuring Phase (the road,
// places, fights, talk) and the Fellowship Phase (rest between adventures).
// Within adventuring, what the company is doing right now decides where the
// player should look next.

import type { Combat } from './combat.ts';
import type { FellowshipPhase } from './fellowshipPhase.ts';
import type { Journey } from './journey.ts';
import type { Landmark, LandmarkVisit } from './landmark.ts';

export type PhaseName = 'adventuring' | 'fellowship';
/** The tab that holds what is happening (mirrors `TabId` without the UI import). */
export type PhaseTab = 'places' | 'combat' | 'journey' | 'fellowship';

export interface StoryPhase {
  phase: PhaseName;
  /** What the company is doing, in a few words. */
  doing: string;
  /** Where to carry on. */
  tab: PhaseTab;
  /** The Fellowship Phase can be begun (or is under way): an adventure has
   * ended since the last one, and nothing is in progress. */
  canRest: boolean;
}

export function storyPhase(args: {
  visits: LandmarkVisit[];
  landmarks: Landmark[];
  combat: Combat | null;
  journey: Journey | null;
  /** A journey under way on the Road. */
  road?: RoadJourney | null;
  fellowship: FellowshipPhase | null;
  /** When the most recent Fellowship Phase began, if there has been one. */
  lastRestAt?: string | null;
}): StoryPhase {
  const { visits, landmarks, combat, journey, road, fellowship, lastRestAt } = args;
  if (fellowship?.status === 'in-progress') {
    return { phase: 'fellowship', doing: 'Resting between adventures', tab: 'fellowship', canRest: true };
  }
  if (combat?.status === 'in-progress') {
    return { phase: 'adventuring', doing: `In a fight · ${combatStage(combat)}`, tab: 'combat', canRest: false };
  }
  const visit = visits.find((v) => v.status === 'active');
  if (visit) {
    const name = landmarks.find((l) => l.id === visit.landmarkId)?.name ?? 'a place';
    return { phase: 'adventuring', doing: `Exploring ${name}`, tab: 'places', canRest: false };
  }
  if (road) {
    return { phase: 'adventuring', doing: `On the road to ${road.destination}`, tab: 'journey', canRest: false };
  }
  if (journey?.status === 'in-progress') {
    return { phase: 'adventuring', doing: 'On the road', tab: 'journey', canRest: false };
  }
  // A Fellowship Phase closes an Adventuring Phase (core p.118): there must
  // have been some adventure since the last rest.
  const adventured = visits.some((v) => v.status === 'left' && (!lastRestAt || v.startedAt > lastRestAt));
  return { phase: 'adventuring', doing: 'Between places', tab: 'places', canRest: adventured };
}

function combatStage(c: Combat): string {
  if (c.phase === 'volleys') return 'opening volleys';
  const step = c.step === 'stances' ? 'choose stances' : c.step === 'heroes' ? 'your turn' : "the foes' turn";
  return `round ${c.round}, ${step}`;
}
