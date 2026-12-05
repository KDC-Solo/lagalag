// Patrons (core rules p.52, p.212-220; Strider Mode p.5-7). One of the Wise
// and the Great takes an interest in the company and sends it adventuring.
// The company picks one main patron (p.52), and in solo play the patron is
// where quests come from: each patron has six, and the player picks one,
// rolls the Success die for it, or takes them in order (Strider Mode p.5).
// Who the patrons are and what their quests say is rulebook content, so it
// arrives in the player's own pack; the app ships none.

import { randomInt } from './random.ts';

export interface PatronPlace {
  /** Where the patron can be met, in words ("Bag End, in Hobbiton"). */
  name: string;
  /** On the world map, as fractions of its width and height. */
  x?: number;
  y?: number;
}

export interface Patron {
  id: string;
  name: string;
  /** A few plain sentences: who they are and why they would care about you. */
  about: string;
  /** What they want done in the world (p.52's Agenda). */
  agenda: string;
  /** Callings whose heroes suit this patron (p.52). */
  favouredCallings: string[];
  /** Points added to the Fellowship score (p.52; Strider Mode p.4). */
  fellowshipBonus: number;
  /** The patron's peculiar advantage, in words (p.52). */
  advantage: string;
  /** Where they can be found, for the Meet Patron undertaking (p.121). */
  foundAt: PatronPlace[];
  /** Six quests, in order: Success die 1 to 6 (Strider Mode p.5-7). */
  quests: string[];
  /** A picture in the maps store (the book's portrait), by id. */
  picture?: string;
  sourceReference: string;
}

/** The quest the company has taken on, and how it ended. */
export interface PatronQuest {
  patronId: string;
  patronName: string;
  /** 0 to 5: which of the patron's quests. */
  index: number;
  text: string;
  /** How it was chosen, for the chronicle. */
  how: 'chosen' | 'rolled' | 'next';
  acceptedAt: string;
  /** Where the player thinks it leads: a landmark, or a place in words. */
  destination?: { landmarkId?: string; name: string };
  /** What the player has imagined about it (the patron's answers, Strider Mode p.5). */
  notes?: string;
}

export interface PatronState {
  patronId: string;
  patronName: string;
  /** The quest under way, if any. */
  quest: PatronQuest | null;
  /** Quests already finished or set aside, by index, so "next" moves on. */
  done: number[];
}

export class PatronError extends Error {}

export function validatePatron(raw: unknown): Patron {
  const p = raw as Partial<Patron> | null;
  const who = `Patron ${typeof p?.name === 'string' ? `"${p.name}"` : ''}`.trim();
  if (!p || typeof p !== 'object') throw new PatronError('A patron must be an object.');
  for (const k of ['name', 'about', 'agenda', 'advantage', 'sourceReference'] as const) {
    if (typeof p[k] !== 'string' || !(p[k] as string).trim()) throw new PatronError(`${who}: ${k} is required.`);
  }
  if (!Array.isArray(p.favouredCallings) || p.favouredCallings.some((c) => typeof c !== 'string')) {
    throw new PatronError(`${who}: favouredCallings must be a list of Calling names.`);
  }
  if (!Number.isInteger(p.fellowshipBonus)) throw new PatronError(`${who}: fellowshipBonus must be a whole number.`);
  if (!Array.isArray(p.quests) || p.quests.length !== 6 || p.quests.some((q) => typeof q !== 'string' || !q.trim())) {
    throw new PatronError(`${who}: quests must be six quests, Success die 1 to 6.`);
  }
  const foundAt = (Array.isArray(p.foundAt) ? p.foundAt : []).map((f, i) => {
    const place = f as Partial<PatronPlace>;
    if (typeof place?.name !== 'string') throw new PatronError(`${who}: foundAt[${i}] needs a name.`);
    const hasPoint = typeof place.x === 'number' && typeof place.y === 'number';
    return { name: place.name, ...(hasPoint ? { x: place.x, y: place.y } : {}) };
  });
  return {
    id: typeof p.id === 'string' && p.id ? p.id : slug(p.name!),
    name: p.name!,
    about: p.about!,
    agenda: p.agenda!,
    favouredCallings: p.favouredCallings,
    fellowshipBonus: p.fellowshipBonus!,
    advantage: p.advantage!,
    foundAt,
    quests: p.quests,
    ...(typeof p.picture === 'string' ? { picture: p.picture } : {}),
    sourceReference: p.sourceReference!,
  };
}

function slug(name: string): string {
  return (
    'patron-' +
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  );
}

/** The company takes a patron. A new patron starts with none of their quests done. */
export function choosePatron(current: PatronState | null | undefined, patron: Patron): PatronState {
  if (current?.patronId === patron.id) return current;
  return { patronId: patron.id, patronName: patron.name, quest: null, done: [] };
}

/** The next quest in order that is not done yet, or null when all six are. */
export function nextQuestIndex(state: PatronState): number | null {
  for (let i = 0; i < 6; i++) if (!state.done.includes(i)) return i;
  return null;
}

/** Success die 1-6 picks the quest (Strider Mode p.5). */
export function questIndexForRoll(face: number): number {
  if (!Number.isInteger(face) || face < 1 || face > 6) throw new PatronError('A Success die shows 1 to 6.');
  return face - 1;
}

export function rollQuestIndex(): number {
  return questIndexForRoll(randomInt(6) + 1);
}

export function acceptQuest(state: PatronState, patron: Patron, index: number, how: PatronQuest['how'], now = new Date()): PatronState {
  if (state.patronId !== patron.id) throw new PatronError('That quest is from another patron.');
  if (state.quest) throw new PatronError('Finish or set aside the quest you have first.');
  if (index < 0 || index > 5) throw new PatronError('A patron has six quests.');
  return {
    ...state,
    quest: { patronId: patron.id, patronName: patron.name, index, text: patron.quests[index], how, acceptedAt: now.toISOString() },
  };
}

export function updateQuest(state: PatronState, patch: Partial<Pick<PatronQuest, 'destination' | 'notes'>>): PatronState {
  if (!state.quest) return state;
  return { ...state, quest: { ...state.quest, ...patch } };
}

/** The quest ends: done (complete) or set aside (abandoned). Either way it counts as done, so "next" moves on. */
export function endQuest(state: PatronState): PatronState {
  if (!state.quest) return state;
  const done = state.done.includes(state.quest.index) ? state.done : [...state.done, state.quest.index];
  return { ...state, quest: null, done };
}

/** Patrons whose favoured Callings match the company's, best match first; the rest after, in pack order. */
export function patronsForCompany(patrons: Patron[], callings: string[]): { patron: Patron; matches: string[] }[] {
  const norm = (s: string) => s.trim().toLowerCase();
  const ours = callings.map(norm);
  return patrons
    .map((patron, order) => ({ patron, order, matches: patron.favouredCallings.filter((c) => ours.includes(norm(c))) }))
    .sort((a, b) => b.matches.length - a.matches.length || a.order - b.order)
    .map(({ patron, matches }) => ({ patron, matches }));
}
