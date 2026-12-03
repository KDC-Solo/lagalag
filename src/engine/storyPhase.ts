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
}

export function storyPhase(args: {
  visits: LandmarkVisit[];
  landmarks: Landmark[];
  combat: Combat | null;
  journey: Journey | null;
  fellowship: FellowshipPhase | null;
}): StoryPhase {
  const { visits, landmarks, combat, journey, fellowship } = args;
  if (fellowship?.status === 'in-progress') {
    return { phase: 'fellowship', doing: 'Resting between adventures', tab: 'fellowship' };
  }
  if (combat?.status === 'in-progress') {
    return { phase: 'adventuring', doing: `In a fight · ${combatStage(combat)}`, tab: 'combat' };
  }
  const visit = visits.find((v) => v.status === 'active');
  if (visit) {
    const name = landmarks.find((l) => l.id === visit.landmarkId)?.name ?? 'a place';
    return { phase: 'adventuring', doing: `Exploring ${name}`, tab: 'places' };
  }
  if (journey?.status === 'in-progress') {
    return { phase: 'adventuring', doing: 'On the road', tab: 'journey' };
  }
  return { phase: 'adventuring', doing: 'Between places', tab: 'places' };
}

function combatStage(c: Combat): string {
  if (c.phase === 'volleys') return 'opening volleys';
  const step = c.step === 'stances' ? 'choose stances' : c.step === 'heroes' ? 'your turn' : "the foes' turn";
  return `round ${c.round}, ${step}`;
}
