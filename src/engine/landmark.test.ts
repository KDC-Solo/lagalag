import { describe, expect, it } from 'vitest';
import examplePackRaw from '../../examples/landmark-pack.example.json?raw';
import { createChronicle } from './chronicle.ts';
import {
  attemptReveal,
  comeToLandmark,
  chanceOutcome,
  availableChoices,
  availableExits,
  availableReveals,
  chooseSituation,
  completeStep,
  councilAttempt,
  councilState,
  currentStep,
  enterLocation,
  foeCount,
  LandmarkError,
  rest,
  shadowGain,
  setAsideSituation,
  startVisit,
  validateLandmark,
  landmarkSource,
  landmarksByBook,
  type Step,
} from './landmark.ts';

const landmark = validateLandmark(JSON.parse(examplePackRaw).landmarks[0]);

/** Run the queue through, taking each roll's/choice's first branch given. */
function drain(visit: ReturnType<typeof startVisit>, pick: (s: Step) => Step[] = () => []) {
  let v = visit;
  for (let i = 0; i < 50 && currentStep(v); i++) v = completeStep(landmark, v, pick(currentStep(v)!.step));
  return v;
}

describe('a visit reveals only what is earned', () => {
  it('starts at the start location and springs its arrival situation', () => {
    const v = startVisit(landmark);
    expect(v.location).toBe('yard');
    expect(currentStep(v)?.step).toMatchObject({ type: 'narrate' });
    // While something is happening, nothing else is on offer.
    expect(availableReveals(landmark, v)).toEqual([]);
    expect(availableExits(landmark, v)).toEqual([]);
  });

  it('applies bookkeeping steps by itself and leaves the player only the beats', () => {
    const v = drain(startVisit(landmark));
    expect(v.peopleMet).toEqual(['maud']);
    expect(v.flags).toContain('met-maud');
    expect(v.situationsDone).toContain('meet-maud');
  });

  it('gates secrets behind rolls, and exits behind what was learned', () => {
    let v = drain(startVisit(landmark));
    expect(availableReveals(landmark, v).map((r) => r.id)).toEqual(['maud-story', 'old-tale']);
    expect(availableExits(landmark, v)).toEqual([]);
    v = attemptReveal(landmark, v, 'maud-story', true);
    expect(v.revealed).toContain('maud-story');
    expect(availableExits(landmark, v).map((e) => e.to)).toEqual(['cellar']);
  });

  it('springs a situation when the heroes keep failing', () => {
    let v = drain(startVisit(landmark));
    v = attemptReveal(landmark, v, 'maud-story', false);
    expect(currentStep(v)).toBeNull();
    v = attemptReveal(landmark, v, 'old-tale', false);
    expect(currentStep(v)?.situationId).toBe('maud-flees');
  });

  it('runs a branch in place of the step that chose it', () => {
    let v = drain(startVisit(landmark));
    v = attemptReveal(landmark, v, 'maud-story', true);
    v = enterLocation(landmark, v, 'cellar');
    expect(availableChoices(landmark, v).map((s) => s.id)).toEqual(['rest-the-miller']);
    v = chooseSituation(landmark, v, 'rest-the-miller');
    const council = currentStep(v)!.step;
    expect(council.type).toBe('council');
    v = councilAttempt(v, true, 0);
    expect(councilState(v)).toBe('open');
    v = councilAttempt(v, true, 2); // 1 + two Success icons
    expect(councilState(v)).toBe('won');
    v = completeStep(landmark, v, council.type === 'council' ? council.failure : []);
    // The failure branch's goto is applied without the player.
    expect(v.location).toBe('yard');
    // The scene played once; only the yard's repeatable rummaging remains.
    expect(availableChoices(landmark, v).map((s) => s.id)).toEqual(['rummage']);
  });

  it('loses a council when its attempts run out', () => {
    let v = drain(startVisit(landmark));
    v = attemptReveal(landmark, v, 'maud-story', true);
    v = chooseSituation(landmark, enterLocation(landmark, v, 'cellar'), 'rest-the-miller');
    for (let i = 0; i < 4; i++) v = councilAttempt(v, false, 0);
    expect(councilState(v)).toBe('lost');
  });

  it('repeats a repeatable rest situation every night', () => {
    let v = drain(startVisit(landmark));
    v = drain(rest(landmark, v));
    v = rest(landmark, v);
    expect(currentStep(v)?.situationId).toBe('night-wheel');
  });
});

describe('numbers', () => {
  it('scales foes to the company as books do', () => {
    expect(foeCount('perHero', 3)).toBe(3);
    expect(foeCount('perTwoHeroes', 3)).toBe(2);
    expect(foeCount('perTwoHeroes', 1)).toBe(1);
    expect(foeCount(2, 4)).toBe(2);
  });

  it('caps Shadow at maximum Hope and lets a test reduce it (core p.137)', () => {
    expect(shadowGain(2, 0, 0, 12)).toBe(2);
    expect(shadowGain(2, 1, 0, 12)).toBe(1);
    expect(shadowGain(2, 3, 0, 12)).toBe(0);
    expect(shadowGain(3, 0, 11, 12)).toBe(1);
  });
});

describe('validation', () => {
  it('refuses a pack whose references dangle', () => {
    const raw = JSON.parse(examplePackRaw).landmarks[0];
    raw.locations[0].exits[0].to = 'nowhere';
    expect(() => validateLandmark(raw)).toThrow(LandmarkError);
    const raw2 = JSON.parse(examplePackRaw).landmarks[0];
    raw2.situations[2].steps[1].foes[0].adversary = 'nobody';
    expect(() => validateLandmark(raw2)).toThrow(/unknown adversary/);
  });

  it('names the bad step type', () => {
    const raw = JSON.parse(examplePackRaw).landmarks[0];
    raw.situations[0].steps[0] = { type: 'dance' };
    expect(() => validateLandmark(raw)).toThrow(/not a step type/);
  });

  it('keeps a fight\'s opening volleys, from 0 to 4', () => {
    const raw = JSON.parse(examplePackRaw).landmarks[0];
    raw.situations[2].steps[1].volleys = 0;
    const step = validateLandmark(raw).situations[2].steps[1];
    expect(step.type === 'combat' && step.volleys).toBe(0);
    raw.situations[2].steps[1].volleys = 9;
    expect(() => validateLandmark(raw)).toThrow(/volleys must be a whole number/);
  });
});

describe('setting a situation aside', () => {
  it('drops only the current situation, and nothing else that was queued', () => {
    const v = startVisit(landmark);
    const queued = {
      ...v,
      queue: [
        { situationId: 'a', step: { type: 'narrate', text: 'one' } as Step },
        { situationId: 'a', step: { type: 'narrate', text: 'two' } as Step },
        { situationId: 'b', step: { type: 'narrate', text: 'three' } as Step },
      ],
      fight: { combatId: 'c', situationId: 'a' },
    };
    const next = setAsideSituation(landmark, queued);
    expect(next.queue.map((q) => q.situationId)).toEqual(['b']);
    expect(next.fight).toBeUndefined();
  });
});

describe('a scene that opens with bookkeeping', () => {
  it('applies it at once, rather than showing an empty step that would skip it', () => {
    const opensQuietly = {
      ...landmark,
      situations: [
        {
          id: 'quiet',
          title: 'Quiet',
          trigger: { kind: 'arrive' as const, location: 'yard' },
          repeat: false,
          requires: {},
          steps: [
            { type: 'person' as const, person: 'maud' },
            { type: 'reveal' as const, reveal: 'old-tale' },
            { type: 'narrate' as const, text: 'Then the wind drops.' },
          ],
        },
      ],
    };
    const v = enterLocation(opensQuietly, startVisit(opensQuietly), 'yard');
    expect(v.peopleMet).toEqual(['maud']);
    expect(v.revealed).toEqual(['old-tale']);
    expect(v.queue.map((q) => q.step.type)).toEqual(['narrate']);
  });
});

describe('a chance step', () => {
  const chance = {
    type: 'chance',
    prompt: 'You wander the dark halls.',
    outcomes: [
      { faces: ['eye'], label: 'Something has noticed you', steps: [{ type: 'flag', set: 'noticed' }] },
      { faces: [1, 2, 3], label: 'A quiet passage', steps: [{ type: 'narrate', text: 'Nothing stirs.' }] },
    ],
  };

  it('picks the outcome the Feat die lands on, or none', () => {
    const raw = JSON.parse(examplePackRaw).landmarks[0];
    raw.situations[0].steps.unshift(chance);
    const l = validateLandmark(raw);
    const step = l.situations[0].steps[0] as Extract<Step, { type: 'chance' }>;
    expect(chanceOutcome(step, 'eye')?.label).toBe('Something has noticed you');
    expect(chanceOutcome(step, 2)?.label).toBe('A quiet passage');
    expect(chanceOutcome(step, 7)).toBeNull();
    expect(chanceOutcome(step, 'rune')).toBeNull();
  });

  it('refuses a face the Feat die does not have, and checks references inside outcomes', () => {
    const raw = JSON.parse(examplePackRaw).landmarks[0];
    raw.situations[0].steps.unshift({ ...chance, outcomes: [{ faces: [11], label: 'x', steps: [] }] });
    expect(() => validateLandmark(raw)).toThrow(/1-10, "eye" or "rune"/);
    const raw2 = JSON.parse(examplePackRaw).landmarks[0];
    raw2.situations[0].steps.unshift({ ...chance, outcomes: [{ faces: ['eye'], label: 'x', steps: [{ type: 'goto', location: 'nowhere' }] }] });
    expect(() => validateLandmark(raw2)).toThrow(/unknown "nowhere"/);
  });
});

describe('the Places shelves', () => {
  const at = (name: string, sourceReference: string) => ({ ...landmark, id: name, name, sourceReference });

  it('reads the book and first page from the source', () => {
    expect(landmarkSource(at('a', 'Ruins of the Lost Realm, p.85-89'))).toEqual({ book: 'Ruins of the Lost Realm', page: 85 });
    expect(landmarkSource(at('b', 'The One Ring core rules, p.223-230'))).toEqual({ book: 'The One Ring core rules', page: 223 });
    expect(landmarkSource(at('c', '')).book).toBe('Other places');
  });

  it('groups by book in page order, the core book first', () => {
    const shelves = landmarksByBook([
      at('Mount', 'Ruins of the Lost Realm, p.101-108'),
      at('Isle', 'Realms of the Three Rings, p.115-118'),
      at('Fields', 'Ruins of the Lost Realm, p.85-89'),
      at('Star', 'The One Ring core rules, p.223-230'),
      at('Homebrew', ''),
    ]);
    expect(shelves.map((s) => s.book)).toEqual(['The One Ring core rules', 'Realms of the Three Rings', 'Ruins of the Lost Realm', 'Other places']);
    expect(shelves[2].landmarks.map((l) => l.name)).toEqual(['Fields', 'Mount']);
  });
});

describe('coming to a landmark', () => {
  it('begins a visit there the first time, and takes the old one up again after', () => {
    const first = comeToLandmark(createChronicle(), landmark);
    expect(first.chronicle.currentLocation).toBe(landmark.name);
    expect(first.chronicle.landmarkVisits).toEqual([first.visit]);
    expect(first.visit.status).toBe('active');
    expect(first.prose).toMatch(new RegExp(`^The company comes to ${landmark.name}\\.`));

    const left = { ...first.chronicle, landmarkVisits: [{ ...first.visit, status: 'left' as const }] };
    const again = comeToLandmark(left, landmark);
    expect(again.visit.id).toBe(first.visit.id);
    expect(again.visit.status).toBe('active');
    expect(again.chronicle.landmarkVisits).toHaveLength(1);
    expect(again.prose).toBe(`The company returns to ${landmark.name}.`);
  });
});
