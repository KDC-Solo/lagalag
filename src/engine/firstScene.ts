import type { Chronicle } from './types.ts';

/**
 * A first scene for the quick-start hero (audit of 85668c8, P0-02): one
 * short situation of Lagalag's own, a choice of what to do, a roll, and
 * what came of it, so a newcomer meets play itself rather than a sheet.
 * Invented throughout: no book text, no official characters or places.
 *
 * Its place lives on `Chronicle.firstScene`, so a reload resumes it; the
 * player can leave it at any moment.
 */
export type FirstSceneStage = 'choose' | 'roll' | 'after' | 'done' | 'closed';

export interface FirstSceneState {
  heroId: string;
  stage: FirstSceneStage;
  /** The approach chosen (an id from APPROACHES, or 'other'). */
  approach?: string;
  skill?: string;
  /** For 'other': what the player said their hero does. */
  deed?: string;
  success?: boolean;
}

export const FIRST_SCENE_TITLE = 'A Cart in the Ford';

export const FIRST_SCENE_OPENING =
  'Late in the afternoon you come down to a ford on a quiet road. A wagon is stuck in the middle of the stream, ' +
  'one wheel sunk deep in the mud, and the water is rising with rain from the hills. The carter, an old man with ' +
  'a grey beard, is up to his knees, tugging at his pony and getting nowhere. He sees you and calls out: ' +
  '"You there! Lend a hand, or I lose the lot!"';

export interface Approach {
  id: string;
  label: string;
  skill: string;
  /** Why this skill, in plain words. */
  why: string;
  success: string;
  failure: string;
}

export const APPROACHES: Approach[] = [
  {
    id: 'heave',
    label: 'Wade in and heave the wheel free',
    skill: 'Athletics',
    why: 'Strength and effort are Athletics.',
    success:
      'You set your back against the wheel and heave. With a sucking sound it comes free, and the pony drags the ' +
      'wagon up the far bank. The carter laughs and slaps you on the shoulder.',
    failure:
      'You heave until your boots slip, and you go down in the cold water with the wheel against your shin. ' +
      'Between you, you get it out in the end, but you are soaked and bruised.',
  },
  {
    id: 'persuade',
    label: 'Talk the carter into unloading first',
    skill: 'Persuade',
    why: 'Bringing someone round to your way of thinking is Persuade.',
    success:
      'You get him to see sense: the sacks come off, the wagon rises out of the mud, and it rolls free with barely ' +
      'a push. "A sensible head on you," he says.',
    failure:
      'He will not hear of it: his sacks will get wet! By the time he gives in the water is at your waist, and you ' +
      'are the one carrying sacks through it.',
  },
];

const OTHER_SUCCESS = 'What you try works, and the wagon comes up out of the ford. The carter thanks you warmly.';
const OTHER_FAILURE = 'What you try does not work, and getting the wagon out the hard way costs you.';

/** Endurance lost on a failure: a soaking and bruises, nothing worse. */
export const FAILURE_ENDURANCE = 2;

export const FIRST_SCENE_QUESTION = 'Is the village over the hill safe tonight?';

export const FIRST_SCENE_CLOSING =
  'The carter goes on his way, and the road goes on before you. That was a scene: something to face, a choice, ' +
  'a roll, and what came of it.';

export function startFirstScene(chronicle: Chronicle, heroId: string): Chronicle {
  return { ...chronicle, firstScene: { heroId, stage: 'choose' } };
}

/** The player has chosen how to act: the roll comes next. */
export function chooseApproach(scene: FirstSceneState, approach: string, skill: string, deed?: string): FirstSceneState {
  return { ...scene, stage: 'roll', approach, skill, deed: deed?.trim() || undefined };
}

export function outcomeText(scene: FirstSceneState): string {
  const known = APPROACHES.find((a) => a.id === scene.approach);
  if (scene.success === undefined) return '';
  if (known) return scene.success ? known.success : known.failure;
  return scene.success ? OTHER_SUCCESS : OTHER_FAILURE;
}

/** The roll is in: what came of it, and whether it costs Endurance. */
export function settleRoll(scene: FirstSceneState, success: boolean): { scene: FirstSceneState; enduranceLost: number } {
  return { scene: { ...scene, stage: 'after', success }, enduranceLost: success ? 0 : FAILURE_ENDURANCE };
}

export function finishFirstScene(scene: FirstSceneState): FirstSceneState {
  return { ...scene, stage: 'done' };
}

export function closeFirstScene(scene: FirstSceneState): FirstSceneState {
  return { ...scene, stage: 'closed' };
}

/** Whether the scene panel shows: begun, not closed, and its hero still in the company. */
export function firstSceneShowing(chronicle: Chronicle): FirstSceneState | null {
  const scene = chronicle.firstScene;
  if (!scene || scene.stage === 'closed') return null;
  return chronicle.company.some((h) => h.id === scene.heroId) ? scene : null;
}
