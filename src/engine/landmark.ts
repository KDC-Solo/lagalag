// Landmarks: places from the player's own sourcebooks, turned into data the
// app can run as a Loremaster would — revealing what the heroes see, keeping
// secrets until they're earned, and springing the book's situations when
// their moment comes. When the book is silent, Strider Mode's oracles fill
// in, as ever.
//
// All of it is rulebook content, so the app ships none (C1): landmarks
// arrive in a pack the player builds from their own books (LANDMARK_PACKS.md).
// The design goal is that a solo player never has to read the landmark's
// text themselves: nothing below is shown except through a visit.

import { validateMapPoint, type MapPoint } from './worldMap.ts';
import type { AdversaryTemplate } from './gear.ts';
import { validateAdversaryTemplate } from './gear.ts';
import type { FeatDieFace } from './dice.ts';
import type { Chronicle } from './types.ts';

export type LandDanger = 'border' | 'wild' | 'dark';
export type ShadowSource = 'Dread' | 'Greed' | 'Sorcery' | 'Misdeed';

/** How many foes: a fixed count, or scaled to the company as books do. */
export type FoeCount = number | 'perHero' | 'perTwoHeroes';

/** One beat of a situation. Branching steps nest their consequences. */
export type Step =
  | { type: 'narrate'; text: string }
  /** Every hero gains Shadow from a source; Dread/Greed/Sorcery allow a
   * Shadow test (core p.137), Misdeeds don't. `onFail` runs for each hero
   * whose test fails (or who has no test). */
  | { type: 'shadow'; source: ShadowSource; points: number; onFail?: Step[] }
  /** One hero attempts one of the listed skills. */
  | { type: 'roll'; prompt: string; skills: string[]; success: Step[]; failure: Step[] }
  /** The player decides; each option is a branch. */
  | { type: 'choice'; prompt: string; options: { label: string; steps: Step[] }[] }
  /** `volleys`: the opening volleys the book's situation suggests (core p.94);
   * the player, as Loremaster, may change it. Omitted: one. */
  | { type: 'combat'; name: string; foes: { adversary: string; count: FoeCount }[]; volleys?: number }
  /** A council (core p.106-107): successes (1 + one per Success icon)
   * accumulate toward Resistance; `attempts` 0 = no time limit. */
  | {
      type: 'council';
      prompt: string;
      resistance: number;
      skills: string[];
      attempts: number;
      success: Step[];
      failure: Step[];
    }
  | { type: 'resource'; field: 'endurance' | 'hope' | 'fatigue' | 'shadow'; amount: number; cultures?: string[]; text?: string }
  | { type: 'flag'; set: string }
  | { type: 'reveal'; reveal: string }
  | { type: 'goto'; location: string }
  | { type: 'person'; person: string }
  /** The Loremaster rolls the Feat die and the face picks what happens, as
   * a book's table of chance encounters does. A face no outcome lists
   * means nothing comes of it. */
  | { type: 'chance'; prompt: string; outcomes: ChanceOutcome[] };

export interface ChanceOutcome {
  /** Feat die faces: 1-10, 'eye' or 'rune'. */
  faces: FeatDieFace[];
  /** Player-safe name for what came up, shown with the die. */
  label: string;
  steps: Step[];
}

/** The outcome a Feat die face lands on, if any. */
export function chanceOutcome(step: Extract<Step, { type: 'chance' }>, face: FeatDieFace): ChanceOutcome | null {
  return step.outcomes.find((o) => o.faces.includes(face)) ?? null;
}

export interface Conditions {
  flags?: string[];
  notFlags?: string[];
  visited?: string[];
}

export type Trigger =
  | { kind: 'arrive'; location: string }
  /** Making camp anywhere in the landmark, or only at `location`. */
  | { kind: 'rest'; location?: string }
  /** Offered as an action at a location. */
  | { kind: 'choice'; location: string; label: string }
  /** After this many failed attempts to learn something. */
  | { kind: 'failures'; atLeast: number };

export interface Situation {
  id: string;
  /** Player-safe: never names a secret. */
  title: string;
  trigger: Trigger;
  /** Runs at most once (default) or every time its trigger fires. */
  repeat: boolean;
  requires: Conditions;
  steps: Step[];
}

/** Something to learn. Shown only once earned. */
export interface Reveal {
  id: string;
  /** Where it can be sought. Omit for anywhere in the landmark. */
  location?: string;
  /** Player-safe prompt: what you might try. */
  prompt: string;
  skills: string[];
  text: string;
  setsFlag?: string;
  requires: Conditions;
}

export interface LandmarkLocation {
  id: string;
  name: string;
  /** What the heroes see on arriving — written for the player. */
  arrival: string;
  exits: { to: string; label: string; requires: Conditions }[];
  /** Where it lies on the landmark's sketch, as fractions (0-1) across and down. */
  position?: { x: number; y: number };
}

export interface Person {
  id: string;
  name: string;
  /** What the heroes see; never their secrets. */
  appearance: string;
  features: string[];
  occupation: string;
}

export interface Landmark {
  id: string;
  name: string;
  sourceReference: string;
  region: string;
  landDanger: LandDanger;
  /** What folk say — known before anyone goes there. */
  rumour: string;
  startLocation: string;
  locations: LandmarkLocation[];
  people: Person[];
  reveals: Reveal[];
  situations: Situation[];
  adversaries: AdversaryTemplate[];
  /** Where the landmark lies on a world map from a content pack. */
  mapPosition?: MapPoint;
  /**
   * A map of the landmark itself (the id of a map in a content pack, e.g. the
   * sourcebook's illustration). The sketch draws on it; places' `position`s
   * are then fractions of that picture.
   */
  sketchMap?: string;
}

// ── A visit: what the heroes have seen and done there ─────────────────

export interface QueuedStep {
  situationId: string;
  step: Step;
}

export interface LandmarkVisit {
  id: string;
  landmarkId: string;
  startedAt: string;
  status: 'active' | 'left';
  location: string;
  visited: string[];
  revealed: string[];
  flags: string[];
  peopleMet: string[];
  failures: number;
  situationsDone: string[];
  /** What happens next, in order. Branches are pushed to the front. */
  queue: QueuedStep[];
  /** Successes so far on the council at the head of the queue. */
  councilProgress: { successes: number; attempts: number } | null;
  /** The fight a situation here began, so the scene can be let go once it ends. */
  fight?: { combatId: string; situationId: string };
}

export class LandmarkError extends Error {}

export function startVisit(landmark: Landmark): LandmarkVisit {
  const visit: LandmarkVisit = {
    id: crypto.randomUUID(),
    landmarkId: landmark.id,
    startedAt: new Date().toISOString(),
    status: 'active',
    location: landmark.startLocation,
    visited: [],
    revealed: [],
    flags: [],
    peopleMet: [],
    failures: 0,
    situationsDone: [],
    queue: [],
    councilProgress: null,
  };
  return enterLocation(landmark, visit, landmark.startLocation);
}

export function meets(visit: LandmarkVisit, c: Conditions): boolean {
  return (
    (c.flags ?? []).every((f) => visit.flags.includes(f)) &&
    (c.notFlags ?? []).every((f) => !visit.flags.includes(f)) &&
    (c.visited ?? []).every((l) => visit.visited.includes(l))
  );
}

function eligible(visit: LandmarkVisit, s: Situation): boolean {
  return (s.repeat || !visit.situationsDone.includes(s.id)) && meets(visit, s.requires);
}

/** Put a situation's steps at the back of the queue and mark it begun. */
function enqueue(visit: LandmarkVisit, s: Situation): LandmarkVisit {
  return {
    ...visit,
    situationsDone: visit.situationsDone.includes(s.id) ? visit.situationsDone : [...visit.situationsDone, s.id],
    queue: [...visit.queue, ...s.steps.map((step) => ({ situationId: s.id, step }))],
  };
}

export function enterLocation(landmark: Landmark, visit: LandmarkVisit, locationId: string): LandmarkVisit {
  let next: LandmarkVisit = {
    ...visit,
    location: locationId,
    visited: visit.visited.includes(locationId) ? visit.visited : [...visit.visited, locationId],
  };
  for (const s of landmark.situations) {
    if (s.trigger.kind === 'arrive' && s.trigger.location === locationId && eligible(next, s)) next = enqueue(next, s);
  }
  // A scene may open with bookkeeping (meeting someone, learning something):
  // apply it now, or the player is shown an empty step that skips it.
  return settle(landmark, next);
}

/** Making camp: whatever stalks the night here comes now. */
export function rest(landmark: Landmark, visit: LandmarkVisit): LandmarkVisit {
  let next = visit;
  for (const s of landmark.situations) {
    if (s.trigger.kind === 'rest' && (!s.trigger.location || s.trigger.location === visit.location) && eligible(next, s)) {
      next = enqueue(next, s);
    }
  }
  return settle(landmark, next);
}

export function chooseSituation(landmark: Landmark, visit: LandmarkVisit, situationId: string): LandmarkVisit {
  const s = landmark.situations.find((x) => x.id === situationId);
  if (!s || !eligible(visit, s)) return visit;
  return settle(landmark, enqueue(visit, s));
}

/** The actions on offer where the heroes stand (none while something is
 * happening). */
export function availableChoices(landmark: Landmark, visit: LandmarkVisit): Situation[] {
  if (visit.queue.length > 0) return [];
  return landmark.situations.filter(
    (s) => s.trigger.kind === 'choice' && s.trigger.location === visit.location && eligible(visit, s),
  );
}

export function availableExits(landmark: Landmark, visit: LandmarkVisit): LandmarkLocation['exits'] {
  if (visit.queue.length > 0) return [];
  const here = landmark.locations.find((l) => l.id === visit.location);
  return (here?.exits ?? []).filter((e) => meets(visit, e.requires));
}

export function availableReveals(landmark: Landmark, visit: LandmarkVisit): Reveal[] {
  if (visit.queue.length > 0) return [];
  return landmark.reveals.filter(
    (r) =>
      !visit.revealed.includes(r.id) &&
      (!r.location || r.location === visit.location) &&
      meets(visit, r.requires),
  );
}

function applyReveal(landmark: Landmark, visit: LandmarkVisit, revealId: string): LandmarkVisit {
  const r = landmark.reveals.find((x) => x.id === revealId);
  if (!r || visit.revealed.includes(revealId)) return visit;
  return {
    ...visit,
    revealed: [...visit.revealed, revealId],
    flags: r.setsFlag && !visit.flags.includes(r.setsFlag) ? [...visit.flags, r.setsFlag] : visit.flags,
  };
}

/** The outcome of trying to learn something. A failure counts toward
 * whatever waits for heroes who keep failing. */
export function attemptReveal(landmark: Landmark, visit: LandmarkVisit, revealId: string, success: boolean): LandmarkVisit {
  if (success) return applyReveal(landmark, visit, revealId);
  let next = { ...visit, failures: visit.failures + 1 };
  for (const s of landmark.situations) {
    if (s.trigger.kind === 'failures' && next.failures >= s.trigger.atLeast && eligible(next, s)) next = enqueue(next, s);
  }
  return next;
}

export function currentStep(visit: LandmarkVisit): QueuedStep | null {
  return visit.queue[0] ?? null;
}

/**
 * Finish the step at the head of the queue. `branch` is the consequence
 * list to run next (a roll's success or failure, a chosen option); steps
 * that change the visit itself (flag, reveal, goto, person) are applied
 * here, so the UI only handles steps that touch heroes or the world.
 */
export function completeStep(landmark: Landmark, visit: LandmarkVisit, branch: Step[] = []): LandmarkVisit {
  const head = visit.queue[0];
  if (!head) return visit;
  let next: LandmarkVisit = {
    ...visit,
    queue: [...branch.map((step) => ({ situationId: head.situationId, step })), ...visit.queue.slice(1)],
    councilProgress: null,
  };
  return settle(landmark, next);
}

/** Apply bookkeeping steps at the head of the queue until one needs the
 * player. */
export function settle(landmark: Landmark, visit: LandmarkVisit): LandmarkVisit {
  let next = visit;
  for (;;) {
    const head = next.queue[0];
    if (!head) return next;
    const step = head.step;
    const rest = next.queue.slice(1);
    if (step.type === 'flag') {
      next = { ...next, queue: rest, flags: next.flags.includes(step.set) ? next.flags : [...next.flags, step.set] };
    } else if (step.type === 'reveal') {
      next = { ...applyReveal(landmark, { ...next, queue: rest }, step.reveal) };
    } else if (step.type === 'person') {
      next = { ...next, queue: rest, peopleMet: next.peopleMet.includes(step.person) ? next.peopleMet : [...next.peopleMet, step.person] };
    } else if (step.type === 'goto') {
      next = enterLocation(landmark, { ...next, queue: rest }, step.location);
    } else {
      return next;
    }
  }
}

/** A council attempt: 1 success plus one per Success icon (core p.106). */
/** The situation at the head of the queue, if any. */
export function currentSituationId(visit: LandmarkVisit): string | null {
  return visit.queue[0]?.situationId ?? null;
}

/**
 * Let the current situation go: drop the rest of its steps (a scene whose
 * moment has passed, such as words spoken during a fight that is now over).
 * Other situations already queued still come.
 */
export function setAsideSituation(landmark: Landmark, visit: LandmarkVisit): LandmarkVisit {
  const id = currentSituationId(visit);
  if (!id) return visit;
  return settle(landmark, {
    ...visit,
    queue: visit.queue.filter((q) => q.situationId !== id),
    councilProgress: null,
    fight: visit.fight?.situationId === id ? undefined : visit.fight,
  });
}

export function councilAttempt(visit: LandmarkVisit, success: boolean, icons: number): LandmarkVisit {
  const p = visit.councilProgress ?? { successes: 0, attempts: 0 };
  return {
    ...visit,
    councilProgress: { successes: p.successes + (success ? 1 + icons : 0), attempts: p.attempts + 1 },
  };
}

export type CouncilState = 'open' | 'won' | 'lost';

export function councilState(visit: LandmarkVisit): CouncilState {
  const head = visit.queue[0]?.step;
  if (!head || head.type !== 'council') return 'open';
  const p = visit.councilProgress ?? { successes: 0, attempts: 0 };
  if (p.successes >= head.resistance) return 'won';
  if (head.attempts > 0 && p.attempts >= head.attempts) return 'lost';
  return 'open';
}

export function foeCount(count: FoeCount, companySize: number): number {
  if (count === 'perHero') return Math.max(1, companySize);
  if (count === 'perTwoHeroes') return Math.max(1, Math.ceil(companySize / 2));
  return Math.max(0, count);
}

/** Shadow actually gained: never past maximum Hope (core p.137). */
export function shadowGain(points: number, reducedBy: number, current: number, max: number): number {
  const gain = Math.max(0, points - Math.max(0, reducedBy));
  return max > 0 ? Math.max(0, Math.min(gain, max - current)) : gain;
}

// ── Validation: the import boundary ────────────────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(msg: string): never {
  throw new LandmarkError(msg);
}
function str(at: string, v: unknown, required = true): string {
  if (v === undefined || v === null) return required ? fail(`${at} is missing.`) : '';
  if (typeof v !== 'string') fail(`${at} must be text.`);
  if (required && !v.trim()) fail(`${at} is empty.`);
  return v;
}
function strs(at: string, v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) fail(`${at} must be a list of text.`);
  return v as string[];
}
function list(at: string, v: unknown): unknown[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) fail(`${at} must be a list.`);
  return v;
}
function conditions(at: string, v: unknown): Conditions {
  if (v === undefined || v === null) return {};
  if (!isObj(v)) fail(`${at} must be an object.`);
  return { flags: strs(`${at}.flags`, v.flags), notFlags: strs(`${at}.notFlags`, v.notFlags), visited: strs(`${at}.visited`, v.visited) };
}

function step(at: string, v: unknown): Step {
  if (!isObj(v)) fail(`${at} must be an object.`);
  const steps = (k: string) => list(`${at}.${k}`, v[k]).map((x, i) => step(`${at}.${k}[${i}]`, x));
  const num = (k: string) => {
    if (typeof v[k] !== 'number') fail(`${at}.${k} must be a number.`);
    return v[k] as number;
  };
  switch (v.type) {
    case 'narrate':
      return { type: 'narrate', text: str(`${at}.text`, v.text) };
    case 'shadow': {
      const source = str(`${at}.source`, v.source) as ShadowSource;
      if (!['Dread', 'Greed', 'Sorcery', 'Misdeed'].includes(source)) fail(`${at}.source must be Dread, Greed, Sorcery or Misdeed.`);
      return { type: 'shadow', source, points: num('points'), onFail: steps('onFail') };
    }
    case 'roll':
      return { type: 'roll', prompt: str(`${at}.prompt`, v.prompt), skills: strs(`${at}.skills`, v.skills), success: steps('success'), failure: steps('failure') };
    case 'choice':
      return {
        type: 'choice',
        prompt: str(`${at}.prompt`, v.prompt),
        options: list(`${at}.options`, v.options).map((o, i) => {
          if (!isObj(o)) fail(`${at}.options[${i}] must be an object.`);
          return { label: str(`${at}.options[${i}].label`, o.label), steps: list(`${at}.options[${i}].steps`, o.steps).map((x, j) => step(`${at}.options[${i}].steps[${j}]`, x)) };
        }),
      };
    case 'combat':
      return {
        type: 'combat',
        name: str(`${at}.name`, v.name),
        foes: list(`${at}.foes`, v.foes).map((f, i) => {
          if (!isObj(f)) fail(`${at}.foes[${i}] must be an object.`);
          const c = f.count;
          if (!(typeof c === 'number' || c === 'perHero' || c === 'perTwoHeroes')) fail(`${at}.foes[${i}].count must be a number, "perHero" or "perTwoHeroes".`);
          return { adversary: str(`${at}.foes[${i}].adversary`, f.adversary), count: c as FoeCount };
        }),
        ...(v.volleys === undefined
          ? {}
          : Number.isInteger(v.volleys) && (v.volleys as number) >= 0 && (v.volleys as number) <= 4
            ? { volleys: v.volleys as number }
            : fail(`${at}.volleys must be a whole number from 0 to 4.`)),
      };
    case 'council':
      return {
        type: 'council',
        prompt: str(`${at}.prompt`, v.prompt),
        resistance: num('resistance'),
        skills: strs(`${at}.skills`, v.skills),
        attempts: typeof v.attempts === 'number' ? v.attempts : 0,
        success: steps('success'),
        failure: steps('failure'),
      };
    case 'resource': {
      const field = str(`${at}.field`, v.field);
      if (!['endurance', 'hope', 'fatigue', 'shadow'].includes(field)) fail(`${at}.field must be endurance, hope, fatigue or shadow.`);
      return { type: 'resource', field: field as 'endurance', amount: num('amount'), cultures: strs(`${at}.cultures`, v.cultures), text: str(`${at}.text`, v.text, false) };
    }
    case 'flag':
      return { type: 'flag', set: str(`${at}.set`, v.set) };
    case 'reveal':
      return { type: 'reveal', reveal: str(`${at}.reveal`, v.reveal) };
    case 'goto':
      return { type: 'goto', location: str(`${at}.location`, v.location) };
    case 'person':
      return { type: 'person', person: str(`${at}.person`, v.person) };
    case 'chance':
      return {
        type: 'chance',
        prompt: str(`${at}.prompt`, v.prompt),
        outcomes: list(`${at}.outcomes`, v.outcomes).map((o, i) => {
          const p = `${at}.outcomes[${i}]`;
          if (!isObj(o)) fail(`${p} must be an object.`);
          const faces = list(`${p}.faces`, o.faces).map((f) => {
            if (f === 'eye' || f === 'rune' || (typeof f === 'number' && Number.isInteger(f) && f >= 1 && f <= 10)) return f as FeatDieFace;
            return fail(`${p}.faces holds ${JSON.stringify(f)}: a face is 1-10, "eye" or "rune".`);
          });
          return { faces, label: str(`${p}.label`, o.label), steps: list(`${p}.steps`, o.steps).map((x, j) => step(`${p}.steps[${j}]`, x)) };
        }),
      };
    default:
      return fail(`${at}.type "${String(v.type)}" is not a step type.`);
  }
}

function trigger(at: string, v: unknown): Trigger {
  if (!isObj(v)) fail(`${at} must be an object.`);
  switch (v.kind) {
    case 'arrive':
      return { kind: 'arrive', location: str(`${at}.location`, v.location) };
    case 'rest':
      return { kind: 'rest', location: v.location === undefined ? undefined : str(`${at}.location`, v.location) };
    case 'choice':
      return { kind: 'choice', location: str(`${at}.location`, v.location), label: str(`${at}.label`, v.label) };
    case 'failures':
      if (typeof v.atLeast !== 'number') fail(`${at}.atLeast must be a number.`);
      return { kind: 'failures', atLeast: v.atLeast as number };
    default:
      return fail(`${at}.kind "${String(v.kind)}" is not a trigger.`);
  }
}

/** Every reference must land: a pack with a dangling id would strand the
 * player mid-visit, which is worse than refusing it at import. */
function checkReferences(l: Landmark): void {
  const locs = new Set(l.locations.map((x) => x.id));
  const reveals = new Set(l.reveals.map((x) => x.id));
  const people = new Set(l.people.map((x) => x.id));
  const foes = new Set(l.adversaries.map((x) => x.id));
  const where = `Landmark "${l.name}"`;
  if (!locs.has(l.startLocation)) fail(`${where}: startLocation "${l.startLocation}" is not a location.`);
  for (const loc of l.locations) for (const e of loc.exits) if (!locs.has(e.to)) fail(`${where}: an exit from "${loc.id}" leads to unknown "${e.to}".`);
  for (const r of l.reveals) if (r.location && !locs.has(r.location)) fail(`${where}: reveal "${r.id}" is at unknown "${r.location}".`);
  const walk = (s: Step) => {
    if (s.type === 'goto' && !locs.has(s.location)) fail(`${where}: a step goes to unknown "${s.location}".`);
    if (s.type === 'reveal' && !reveals.has(s.reveal)) fail(`${where}: a step reveals unknown "${s.reveal}".`);
    if (s.type === 'person' && !people.has(s.person)) fail(`${where}: a step introduces unknown "${s.person}".`);
    if (s.type === 'combat') for (const f of s.foes) if (!foes.has(f.adversary)) fail(`${where}: a fight names unknown adversary "${f.adversary}".`);
    const kids: Step[] =
      s.type === 'roll' || s.type === 'council'
        ? [...s.success, ...s.failure]
        : s.type === 'choice'
          ? s.options.flatMap((o) => o.steps)
          : s.type === 'shadow'
            ? (s.onFail ?? [])
            : s.type === 'chance'
              ? s.outcomes.flatMap((o) => o.steps)
              : [];
    kids.forEach(walk);
  };
  for (const s of l.situations) {
    if ((s.trigger.kind === 'arrive' || s.trigger.kind === 'choice') && !locs.has(s.trigger.location)) {
      fail(`${where}: situation "${s.id}" is triggered at unknown "${s.trigger.location}".`);
    }
    s.steps.forEach(walk);
  }
}

function sketchPosition(where: string, v: unknown): { x: number; y: number } {
  if (!isObj(v) || typeof v.x !== 'number' || typeof v.y !== 'number' || v.x < 0 || v.x > 1 || v.y < 0 || v.y > 1) {
    fail(`${where} must be {x, y}, each between 0 and 1.`);
  }
  return { x: v.x as number, y: v.y as number };
}

/** One book's landmarks, in the order the book prints them. */
export interface LandmarkShelf {
  book: string;
  landmarks: Landmark[];
}

/** The book and first page a `sourceReference` like "Ruins of the Lost Realm, p.85-89" names. */
export function landmarkSource(l: Landmark): { book: string; page: number } {
  const ref = l.sourceReference.trim();
  const m = ref.match(/^(.*?)[,;]?\s*pp?\.\s*(\d+)/i);
  if (m && m[1].trim()) return { book: m[1].trim(), page: Number(m[2]) };
  return { book: ref || 'Other places', page: Number.POSITIVE_INFINITY };
}

/**
 * Landmarks grouped by the book they come from, each in page order. The
 * core rulebook comes first, then the other books by title; places with no
 * book last.
 */
export function landmarksByBook(landmarks: Landmark[]): LandmarkShelf[] {
  const shelves = new Map<string, Landmark[]>();
  for (const l of landmarks) {
    const { book } = landmarkSource(l);
    shelves.set(book, [...(shelves.get(book) ?? []), l]);
  }
  const rank = (book: string) => (/core rules/i.test(book) ? 0 : book === 'Other places' ? 2 : 1);
  return [...shelves.entries()]
    .map(([book, ls]) => ({
      book,
      landmarks: [...ls].sort((a, b) => landmarkSource(a).page - landmarkSource(b).page || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => rank(a.book) - rank(b.book) || a.book.localeCompare(b.book));
}

export function validateLandmark(value: unknown): Landmark {
  if (!isObj(value)) fail('Landmark is not an object.');
  const name = str('Landmark name', value.name);
  const at = `Landmark "${name}"`;
  const danger = str(`${at}.landDanger`, value.landDanger) as LandDanger;
  if (!['border', 'wild', 'dark'].includes(danger)) fail(`${at}.landDanger must be border, wild or dark.`);
  const landmark: Landmark = {
    id: str(`${at}.id`, value.id),
    name,
    sourceReference: str(`${at}.sourceReference`, value.sourceReference, false),
    region: str(`${at}.region`, value.region, false),
    landDanger: danger,
    rumour: str(`${at}.rumour`, value.rumour, false),
    startLocation: str(`${at}.startLocation`, value.startLocation),
    mapPosition: value.mapPosition === undefined ? undefined : validateMapPoint(value.mapPosition, `${at}.mapPosition`),
    sketchMap: value.sketchMap === undefined ? undefined : str(`${at}.sketchMap`, value.sketchMap),
    locations: list(`${at}.locations`, value.locations).map((x, i) => {
      const p = `${at}.locations[${i}]`;
      if (!isObj(x)) fail(`${p} must be an object.`);
      return {
        id: str(`${p}.id`, x.id),
        name: str(`${p}.name`, x.name),
        arrival: str(`${p}.arrival`, x.arrival),
        position: x.position === undefined ? undefined : sketchPosition(`${p}.position`, x.position),
        exits: list(`${p}.exits`, x.exits).map((e, j) => {
          if (!isObj(e)) fail(`${p}.exits[${j}] must be an object.`);
          return { to: str(`${p}.exits[${j}].to`, e.to), label: str(`${p}.exits[${j}].label`, e.label), requires: conditions(`${p}.exits[${j}].requires`, e.requires) };
        }),
      };
    }),
    people: list(`${at}.people`, value.people).map((x, i) => {
      const p = `${at}.people[${i}]`;
      if (!isObj(x)) fail(`${p} must be an object.`);
      return { id: str(`${p}.id`, x.id), name: str(`${p}.name`, x.name), appearance: str(`${p}.appearance`, x.appearance, false), features: strs(`${p}.features`, x.features), occupation: str(`${p}.occupation`, x.occupation, false) };
    }),
    reveals: list(`${at}.reveals`, value.reveals).map((x, i) => {
      const p = `${at}.reveals[${i}]`;
      if (!isObj(x)) fail(`${p} must be an object.`);
      return {
        id: str(`${p}.id`, x.id),
        location: x.location === undefined ? undefined : str(`${p}.location`, x.location),
        prompt: str(`${p}.prompt`, x.prompt),
        skills: strs(`${p}.skills`, x.skills),
        text: str(`${p}.text`, x.text),
        setsFlag: x.setsFlag === undefined ? undefined : str(`${p}.setsFlag`, x.setsFlag),
        requires: conditions(`${p}.requires`, x.requires),
      };
    }),
    situations: list(`${at}.situations`, value.situations).map((x, i) => {
      const p = `${at}.situations[${i}]`;
      if (!isObj(x)) fail(`${p} must be an object.`);
      return {
        id: str(`${p}.id`, x.id),
        title: str(`${p}.title`, x.title),
        trigger: trigger(`${p}.trigger`, x.trigger),
        repeat: x.repeat === true,
        requires: conditions(`${p}.requires`, x.requires),
        steps: list(`${p}.steps`, x.steps).map((s, j) => step(`${p}.steps[${j}]`, s)),
      };
    }),
    adversaries: list(`${at}.adversaries`, value.adversaries).map((x) => validateAdversaryTemplate(x)),
  };
  checkReferences(landmark);
  return landmark;
}

// ── The sketch: a plan of what the company has found ──────────────────

export interface SketchNode {
  id: string;
  /** Null for a place glimpsed but not yet reached: its name is earned by going there. */
  name: string | null;
  x: number;
  y: number;
  state: 'here' | 'visited' | 'glimpsed';
}

/**
 * The part of a landmark the company knows: places they have been, and the
 * places those lead to by paths they have found (unnamed until reached).
 * Nothing else is drawn — not even a hint of how much is left — so the
 * sketch never spoils. Positions come from the pack when given; otherwise
 * from steps away from the start, laid out over the whole landmark so a
 * place never moves as more is found.
 */
export function landmarkSketch(landmark: Landmark, visit: LandmarkVisit): { nodes: SketchNode[]; paths: [string, string][] } {
  const layout = sketchLayout(landmark);
  const visited = new Set([...visit.visited, visit.location]);
  const nodes = new Map<string, SketchNode>();
  const paths: [string, string][] = [];
  const seen = new Set<string>();
  const add = (id: string, state: SketchNode['state']) => {
    const loc = landmark.locations.find((l) => l.id === id);
    if (!loc) return;
    const prev = nodes.get(id);
    if (prev && prev.state !== 'glimpsed') return;
    const at = loc.position ?? layout.get(id)!;
    nodes.set(id, { id, name: state === 'glimpsed' ? null : loc.name, x: at.x, y: at.y, state });
  };
  for (const id of visited) add(id, id === visit.location ? 'here' : 'visited');
  for (const id of visited) {
    const loc = landmark.locations.find((l) => l.id === id);
    for (const e of loc?.exits ?? []) {
      if (!meets(visit, e.requires)) continue;
      if (!nodes.has(e.to)) add(e.to, 'glimpsed');
      const key = [id, e.to].sort().join('|');
      if (!seen.has(key)) {
        seen.add(key);
        paths.push([id, e.to]);
      }
    }
  }
  return { nodes: [...nodes.values()], paths };
}

function sketchLayout(landmark: Landmark): Map<string, { x: number; y: number }> {
  const depth = new Map<string, number>([[landmark.startLocation, 0]]);
  const queue = [landmark.startLocation];
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of landmark.locations.find((l) => l.id === id)?.exits ?? []) {
      if (!depth.has(e.to)) {
        depth.set(e.to, depth.get(id)! + 1);
        queue.push(e.to);
      }
    }
  }
  let far = Math.max(0, ...depth.values());
  for (const l of landmark.locations) if (!depth.has(l.id)) depth.set(l.id, ++far);
  const columns = new Map<number, string[]>();
  for (const l of landmark.locations) {
    const d = depth.get(l.id)!;
    columns.set(d, [...(columns.get(d) ?? []), l.id]);
  }
  const out = new Map<string, { x: number; y: number }>();
  for (const [d, ids] of columns) {
    ids.forEach((id, i) => {
      out.set(id, { x: far === 0 ? 0.5 : 0.1 + (0.8 * d) / far, y: (i + 1) / (ids.length + 1) });
    });
  }
  return out;
}

/**
 * The company comes to a landmark: a new visit, or the last one taken up
 * again. Pure: the chronicle with the visit active and the company there,
 * and the line for the chronicle. Places and the end of a journey both use it.
 */
export function comeToLandmark(chronicle: Chronicle, l: Landmark): { chronicle: Chronicle; visit: LandmarkVisit; prose: string } {
  const visits = chronicle.landmarkVisits ?? [];
  const past = visits.find((v) => v.landmarkId === l.id);
  const visit: LandmarkVisit = past ? { ...past, status: 'active' } : startVisit(l);
  const here = l.locations.find((x) => x.id === visit.location);
  const prose = past ? `The company returns to ${l.name}.` : `The company comes to ${l.name}. ${here?.arrival ?? ''}`.trim();
  return {
    chronicle: {
      ...chronicle,
      currentLocation: l.name,
      mapMarker: l.mapPosition ?? chronicle.mapMarker,
      landmarkVisits: [...visits.filter((v) => v.id !== visit.id), visit],
    },
    visit,
    prose,
  };
}
