// A tale: a story told a chapter at a time, as a Loremaster would, so the
// player never reads ahead. Each chapter opens with narration, gives one
// goal, and ends when play reaches it: arriving at a landmark, learning
// something there, resting, a fight, or a roll. Then its closing is told
// and the next chapter begins (or the player chooses which).
//
// Tales written from a sourcebook are licensed content: they arrive in a
// pack (format in SCHEMAS.md, invented example in examples/). The company's
// place in the tale lives on Chronicle.tale.

import { validateAdversaryTemplate, type AdversaryTemplate } from './gear.ts';
import type { Combat } from './combat.ts';
import type { Chronicle } from './types.ts';

export type TaleTrigger =
  /** A visit to the landmark begun since the chapter began. */
  | { kind: 'arrive'; landmark: string }
  /** Lore revealed there, at any visit: every one of `all`, or any of `any`. */
  | { kind: 'lore'; landmark: string; all?: string[]; any?: string[] }
  /** A flag a landmark's scene set, at any visit. */
  | { kind: 'flag'; landmark: string; flag: string }
  /** A Fellowship Phase begun since the chapter began. */
  | { kind: 'rest' }
  /** A roll made in the tale itself; either way the tale goes on. */
  | {
      kind: 'test';
      prompt: string;
      skills: string[];
      success: string;
      failure: string;
      /** What a failure costs the hero who rolled. */
      failureCost?: { endurance?: number; shadow?: number };
    }
  /** A fight begun from the tale; it ends however the fight does. */
  | { kind: 'fight'; name: string; foes: { adversary: AdversaryTemplate; count: number }[]; volleys: number }
  /** Nothing to do but read on. */
  | { kind: 'ready' };

export interface TaleChoice {
  label: string;
  next: string;
}

export interface TaleChapter {
  id: string;
  title: string;
  /** Told as the chapter begins. */
  opening: string;
  /** What to do, in one plain sentence. */
  goal: string;
  /** How to do it in the app, if that is not obvious. */
  hint?: string;
  /** The landmark the chapter leads to: its card in Places says so. */
  landmark?: string;
  until: TaleTrigger;
  /** Told when the chapter is done. */
  closing: string;
  /** Told instead, for a fight that was not won. */
  closingIfLost?: string;
  /** Where the tale goes next; neither this nor choices means the tale ends here. */
  next?: string;
  /** Where it goes instead after a fight that was not won. */
  nextIfLost?: string;
  choices?: TaleChoice[];
}

export interface Tale {
  id: string;
  name: string;
  /** Spoiler-free: what kind of tale, and where it roams. */
  about: string;
  sourceReference: string;
  chapters: TaleChapter[];
}

export interface TaleState {
  taleId: string;
  chapterId: string;
  /** When this chapter began (ISO 8601). */
  startedAt: string;
  /** The Fellowship Phase count when it began, for `rest`. */
  phaseCountAtStart: number;
  /** A test's outcome, once rolled. */
  test?: 'success' | 'failure';
  /** The fight a `fight` chapter began. */
  combatId?: string;
  /** The player called the chapter done themselves (the app never blocks play). */
  skipped?: boolean;
  /** Chapters finished, in order. */
  done: string[];
  /** The tale has been told to its end. */
  finished: boolean;
}

export class TaleError extends Error {}

// ── Validation ─────────────────────────────────────────────────────────

function str(v: unknown, what: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new TaleError(`${what} is missing.`);
  return v;
}

function optStr(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v : undefined;
}

function strList(v: unknown, what: string): string[] {
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new TaleError(`${what} must be a list of names.`);
  return v as string[];
}

function validateTrigger(v: unknown, where: string): TaleTrigger {
  if (typeof v !== 'object' || v === null) throw new TaleError(`${where}: "until" is missing.`);
  const t = v as Record<string, unknown>;
  switch (t.kind) {
    case 'arrive':
      return { kind: 'arrive', landmark: str(t.landmark, `${where}: the landmark`) };
    case 'lore': {
      const all = t.all === undefined ? undefined : strList(t.all, `${where}: "all"`);
      const any = t.any === undefined ? undefined : strList(t.any, `${where}: "any"`);
      if (!all?.length && !any?.length) throw new TaleError(`${where}: a lore trigger needs "all" or "any".`);
      return { kind: 'lore', landmark: str(t.landmark, `${where}: the landmark`), ...(all ? { all } : {}), ...(any ? { any } : {}) };
    }
    case 'flag':
      return { kind: 'flag', landmark: str(t.landmark, `${where}: the landmark`), flag: str(t.flag, `${where}: the flag`) };
    case 'rest':
      return { kind: 'rest' };
    case 'ready':
      return { kind: 'ready' };
    case 'test': {
      const cost = t.failureCost as { endurance?: unknown; shadow?: unknown } | undefined;
      const skills = strList(t.skills, `${where}: the skills`);
      if (skills.length === 0) throw new TaleError(`${where}: a test needs at least one skill.`);
      return {
        kind: 'test',
        prompt: str(t.prompt, `${where}: the prompt`),
        skills,
        success: str(t.success, `${where}: the success`),
        failure: str(t.failure, `${where}: the failure`),
        ...(cost
          ? {
              failureCost: {
                ...(typeof cost.endurance === 'number' ? { endurance: Math.max(0, cost.endurance) } : {}),
                ...(typeof cost.shadow === 'number' ? { shadow: Math.max(0, cost.shadow) } : {}),
              },
            }
          : {}),
      };
    }
    case 'fight': {
      if (!Array.isArray(t.foes) || t.foes.length === 0) throw new TaleError(`${where}: a fight needs foes.`);
      const foes = t.foes.map((f: { adversary?: unknown; count?: unknown }) => ({
        adversary: validateAdversaryTemplate(f.adversary),
        count: typeof f.count === 'number' && f.count >= 1 ? Math.floor(f.count) : 1,
      }));
      return { kind: 'fight', name: str(t.name, `${where}: the fight's name`), foes, volleys: typeof t.volleys === 'number' ? Math.max(0, t.volleys) : 1 };
    }
    default:
      throw new TaleError(`${where}: unknown kind of goal "${String(t.kind)}".`);
  }
}

export function validateTale(value: unknown): Tale {
  if (typeof value !== 'object' || value === null) throw new TaleError('A tale is not an object.');
  const v = value as Record<string, unknown>;
  const name = str(v.name, 'The tale\'s name');
  if (!Array.isArray(v.chapters) || v.chapters.length === 0) throw new TaleError(`${name}: no chapters.`);
  const chapters: TaleChapter[] = v.chapters.map((c: Record<string, unknown>, i: number) => {
    const where = `${name}, chapter ${i + 1}`;
    const choices = Array.isArray(c.choices)
      ? c.choices.map((o: Record<string, unknown>) => ({ label: str(o.label, `${where}: a choice`), next: str(o.next, `${where}: a choice's next`) }))
      : undefined;
    return {
      id: str(c.id, `${where}: the id`),
      title: str(c.title, `${where}: the title`),
      opening: str(c.opening, `${where}: the opening`),
      goal: str(c.goal, `${where}: the goal`),
      ...(optStr(c.hint) ? { hint: c.hint as string } : {}),
      ...(optStr(c.landmark) ? { landmark: c.landmark as string } : {}),
      until: validateTrigger(c.until, where),
      closing: str(c.closing, `${where}: the closing`),
      ...(optStr(c.closingIfLost) ? { closingIfLost: c.closingIfLost as string } : {}),
      ...(optStr(c.next) ? { next: c.next as string } : {}),
      ...(optStr(c.nextIfLost) ? { nextIfLost: c.nextIfLost as string } : {}),
      ...(choices?.length ? { choices } : {}),
    };
  });
  const ids = new Set(chapters.map((c) => c.id));
  if (ids.size !== chapters.length) throw new TaleError(`${name}: two chapters share an id.`);
  for (const c of chapters) {
    for (const n of [c.next, c.nextIfLost, ...(c.choices ?? []).map((o) => o.next)]) {
      if (n && !ids.has(n)) throw new TaleError(`${name}: chapter "${c.id}" leads to "${n}", which is not in the tale.`);
    }
  }
  const slug = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return {
    id: optStr(v.id) ?? `tale-${slug}`,
    name,
    about: str(v.about, `${name}: "about"`),
    sourceReference: typeof v.sourceReference === 'string' ? v.sourceReference : '',
    chapters,
  };
}

// ── Playing it ─────────────────────────────────────────────────────────

export function beginTale(tale: Tale, chronicle: Chronicle, now = new Date()): TaleState {
  return { taleId: tale.id, chapterId: tale.chapters[0].id, startedAt: now.toISOString(), phaseCountAtStart: chronicle.phaseCount, done: [], finished: false };
}

export function currentChapter(tale: Tale, state: TaleState): TaleChapter | null {
  return state.finished ? null : (tale.chapters.find((c) => c.id === state.chapterId) ?? null);
}

/** Every landmark visit's discoveries, across visits. */
function landmarkRecord(chronicle: Chronicle, landmark: string) {
  const visits = chronicle.landmarkVisits.filter((v) => v.landmarkId === landmark);
  return {
    visits,
    revealed: new Set(visits.flatMap((v) => v.revealed)),
    flags: new Set(visits.flatMap((v) => v.flags)),
  };
}

export type ChapterProgress =
  | { done: false }
  | { done: true; lost?: boolean };

/** Whether play has reached the chapter's goal. */
export function chapterProgress(chapter: TaleChapter, state: TaleState, chronicle: Chronicle, combats: Combat[]): ChapterProgress {
  if (state.skipped) return { done: true };
  const t = chapter.until;
  switch (t.kind) {
    case 'arrive':
      // Being there already counts: the chapter needs no leaving and coming back.
      return { done: landmarkRecord(chronicle, t.landmark).visits.some((v) => v.startedAt >= state.startedAt || v.status === 'active') };
    case 'lore': {
      const { revealed } = landmarkRecord(chronicle, t.landmark);
      const all = (t.all ?? []).every((id) => revealed.has(id));
      const any = !t.any?.length || t.any.some((id) => revealed.has(id));
      return { done: all && any };
    }
    case 'flag':
      return { done: landmarkRecord(chronicle, t.landmark).flags.has(t.flag) };
    case 'rest':
      return { done: chronicle.phaseCount > state.phaseCountAtStart };
    case 'test':
      return state.test ? { done: true } : { done: false };
    case 'fight': {
      const fight = combats.find((c) => c.id === state.combatId);
      if (!fight || fight.status !== 'ended') return { done: false };
      // Battle names these two endings; an ending told in the player's own words counts as theirs to win.
      return { done: true, lost: fight.outcome === 'the Company has fallen' || fight.outcome === 'escaped' };
    }
    case 'ready':
      return { done: true };
  }
}

/** The chapter's closing, as this play-through earned it. */
export function closingText(chapter: TaleChapter, state: TaleState, progress: ChapterProgress): string {
  if (chapter.until.kind === 'test' && state.test) {
    return `${state.test === 'failure' ? chapter.until.failure : chapter.until.success}\n\n${chapter.closing}`;
  }
  if (progress.done && progress.lost && chapter.closingIfLost) return chapter.closingIfLost;
  return chapter.closing;
}

/** On to the next chapter (or the chosen one); the tale ends when there is none. */
export function advanceTale(tale: Tale, state: TaleState, chronicle: Chronicle, next?: string, now = new Date(), lost = false): TaleState {
  const chapter = currentChapter(tale, state);
  if (!chapter) return state;
  const target = next ?? (lost && chapter.nextIfLost ? chapter.nextIfLost : chapter.next);
  if (next && !(chapter.choices ?? []).some((c) => c.next === next)) throw new TaleError(`"${next}" is not a choice here.`);
  const done = [...state.done, chapter.id];
  if (!target) return { ...state, done, finished: true, test: undefined, combatId: undefined };
  return { taleId: state.taleId, chapterId: target, startedAt: now.toISOString(), phaseCountAtStart: chronicle.phaseCount, done, finished: false };
}

/** How far through: chapters done, and the longest way to the end from here. */
export function taleProgress(tale: Tale, state: TaleState): { done: number; total: number } {
  const byId = new Map(tale.chapters.map((c) => [c.id, c]));
  const longest = (id: string | undefined, seen: Set<string>): number => {
    const c = id ? byId.get(id) : undefined;
    if (!c || seen.has(c.id)) return 0;
    const next = new Set(seen).add(c.id);
    return 1 + Math.max(longest(c.next, next), longest(c.nextIfLost, next), ...(c.choices ?? []).map((o) => longest(o.next, next)));
  };
  const remaining = state.finished ? 0 : longest(state.chapterId, new Set());
  return { done: state.done.length, total: state.done.length + remaining };
}
