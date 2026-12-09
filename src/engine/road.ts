// Journeys as the core rules run them (p.109-115), with Strider Mode's solo
// changes (p.16-19). Pure functions over a journey record; dice are rolled by
// callers so every rule is tested with fixed faces, as in combat.ts.
//
// The procedure is encoded because it is mechanics, like combat and the Eye
// of Mordor: marching distances, event targets, event types and their Fatigue,
// the end-of-journey sums. The Event Detail tables (Strider Mode p.17-19) are
// table content and come from the player's tables pack, never from here.

import type { FavourMode, FeatDieFace, SuccessDieFace } from './dice.ts';
import { hexKey, landAt, perilousAt, type Hex, type HexGrid, type Land } from './hexGrid.ts';
import type { Season } from './types.ts';

export type JourneyRole = 'guide' | 'hunter' | 'look-out' | 'scout';

export const ROLE_LABEL: Record<JourneyRole, string> = { guide: 'Guide', hunter: 'Hunter', 'look-out': 'Look-out', scout: 'Scout' };
export const ROLE_TEACH: Record<JourneyRole, string> = {
  guide: 'Decides the route, the rests and the supplies, and rolls Travel to see how far you get between events.',
  hunter: 'Finds food in the wild. Faces events that test Hunting.',
  'look-out': 'Keeps watch. Faces events that test Awareness.',
  scout: 'Makes camp and opens new trails. Faces events that test Explore.',
};

export type JourneyEventType = 'misfortune' | 'despair' | 'ill-choices' | 'mishap' | 'short-cut' | 'chance-meeting' | 'joyful-sight';

export interface JourneyEventRule {
  label: string;
  /** Fatigue everyone gains from the event (core p.112). */
  fatigue: number;
  /** What the roll decides, in plain words, for a company and for a lone hero. */
  company: string;
  solo: string;
  /** The Event Detail table that expands it (Strider Mode p.17-19), by name. */
  detailTable: string;
}

export const JOURNEY_EVENTS: Record<JourneyEventType, JourneyEventRule> = {
  misfortune: { label: 'Terrible Misfortune', fatigue: 3, company: 'If the roll fails, the hero is Wounded.', solo: 'If the roll fails, you are Wounded.', detailTable: 'Event Detail: Terrible Misfortune' },
  despair: { label: 'Despair', fatigue: 2, company: 'If the roll fails, everyone gains 1 Shadow (Dread).', solo: 'If the roll fails, you gain 2 Shadow (Dread).', detailTable: 'Event Detail: Despair' },
  'ill-choices': { label: 'Ill Choices', fatigue: 2, company: 'If the roll fails, the hero gains 1 Shadow (Dread).', solo: 'If the roll fails, you gain 1 Shadow (Dread).', detailTable: 'Event Detail: Ill Choices' },
  mishap: { label: 'Mishap', fatigue: 2, company: 'If the roll fails, the journey takes a day longer and the hero gains 1 more Fatigue.', solo: 'If the roll fails, the journey takes a day longer and you gain 1 more Fatigue.', detailTable: 'Event Detail: Mishap' },
  'short-cut': { label: 'Short Cut', fatigue: 1, company: 'If the roll succeeds, the journey takes a day less.', solo: 'If the roll succeeds, the journey takes a day less.', detailTable: 'Event Detail: Short Cut' },
  'chance-meeting': { label: 'Chance-meeting', fatigue: 1, company: 'If the roll succeeds, no Fatigue is gained, and someone useful is met.', solo: 'If the roll succeeds, no Fatigue is gained, and someone useful is met.', detailTable: 'Event Detail: Chance Meeting' },
  'joyful-sight': { label: 'Joyful Sight', fatigue: 0, company: 'If the roll succeeds, everyone regains 1 Hope.', solo: 'If the roll succeeds, you regain 1 Hope.', detailTable: 'Event Detail: Joyful Sight' },
};

/** The Feat die decides the event (core p.112): Eye worst, rune best. */
export function eventTypeFor(face: FeatDieFace): JourneyEventType {
  if (face === 'eye') return 'misfortune';
  if (face === 'rune') return 'joyful-sight';
  if (face === 1) return 'despair';
  if (face <= 3) return 'ill-choices';
  if (face <= 7) return 'mishap';
  if (face <= 9) return 'short-cut';
  return 'chance-meeting';
}

/** Border Lands are kinder, Dark Lands crueller (core p.113, Strider p.17). */
export function favourForLand(land: Land): FavourMode {
  if (land === 'border') return 'favoured';
  if (land === 'dark') return 'ill-favoured';
  return 'normal';
}

export type EventSkill = 'Explore' | 'Awareness' | 'Hunting';

/** Who faces an event in a company: a Success die picks the role (core p.112). */
export function eventTarget(die: SuccessDieFace): { role: JourneyRole; skill: EventSkill } {
  const n = typeof die === 'number' ? die : 6;
  if (n <= 2) return { role: 'scout', skill: 'Explore' };
  if (n <= 4) return { role: 'look-out', skill: 'Awareness' };
  return { role: 'hunter', skill: 'Hunting' };
}

/** An Event Detail entry names its skill in capitals ("HUNTING to …"); none means a Noteworthy Encounter. */
export function skillInDetail(text: string): EventSkill | null {
  const m = text.match(/\b(EXPLORE|AWARENESS|HUNTING)\b/i);
  if (!m) return null;
  const s = m[1].toLowerCase();
  return s === 'explore' ? 'Explore' : s === 'awareness' ? 'Awareness' : 'Hunting';
}

/** How far the company goes before the next event (core p.110). */
export function marchDistance(success: boolean, icons: number, season: Season): number {
  if (!success) return season === 'spring' || season === 'summer' ? 2 : 1;
  return 3 + icons;
}

export interface RoadEvent {
  type: JourneyEventType;
  /** The hex it happens in. */
  at: Hex;
  land: Land;
  featDie: FeatDieFace;
  /** The Success die rolled with it: the target role in a company, the detail row alone. */
  successDie: SuccessDieFace;
  role: JourneyRole | null;
  skill: EventSkill | null;
  detail: string | null;
  /** A perilous area's event, not a marching one. */
  peril: string | null;
}

export interface RoadJourney {
  id: string;
  startedAt: string;
  map: string;
  from: Hex;
  destination: string;
  /** The landmark at the end of the road, if any. */
  landmarkId?: string;
  /** Every hex walked through, not counting the start. */
  path: Hex[];
  /** A journey read off the player's paper map, with no map pack: the route
   * they described, laid out as a row of hexes so every rule above applies. */
  paper?: { from: string; grid: HexGrid };
  /** Hexes travelled so far: 0 at the start, path.length on arrival. */
  position: number;
  season: Season;
  mounted: boolean;
  forcedMarch: boolean;
  /** Hexes of hills, woods or marshes along the path (each adds a day, core p.111). */
  hardHexes: number;
  /** A lone hero uses Strider Mode's rules: no roles. */
  solo: boolean;
  roles: Record<string, JourneyRole[]>;
  /** Fatigue gained on the road, laid on the heroes only when it ends. */
  fatigue: Record<string, number>;
  /** Days added by Mishaps, taken off by Short Cuts. */
  daysDelta: number;
  /** Inside a perilous area: events still to face, and where marching resumes. */
  peril: { name: string; remaining: number; resumeAt: number } | null;
  phase: 'march' | 'event' | 'arrival';
  event: RoadEvent | null;
  /** Events met so far, for the tally at the end. */
  events: number;
  /** Shadow (Dread) an event dealt, each hero's Shadow test still to make (core p.137). */
  shadowTests: { heroId: string; points: number }[];
}

export function heroesInRole(j: RoadJourney, role: JourneyRole): string[] {
  return Object.entries(j.roles).filter(([, rs]) => rs.includes(role)).map(([id]) => id);
}

/** Problems with role assignments, in words (core p.109): one Guide, every role covered. */
export function roleProblems(roles: Record<string, JourneyRole[]>, heroIds: string[]): string[] {
  const out: string[] = [];
  const guides = heroIds.filter((id) => roles[id]?.includes('guide'));
  if (guides.length !== 1) out.push('Choose exactly one Guide.');
  for (const r of ['hunter', 'look-out', 'scout'] as const) {
    if (!heroIds.some((id) => roles[id]?.includes(r))) out.push(`Someone must be ${r === 'look-out' ? 'a Look-out' : `the ${ROLE_LABEL[r]}`}.`);
  }
  return out;
}

export function startJourney(input: {
  map: string;
  from: Hex;
  path: Hex[];
  destination: string;
  landmarkId?: string;
  season: Season;
  mounted: boolean;
  forcedMarch: boolean;
  hardHexes: number;
  heroIds: string[];
  roles: Record<string, JourneyRole[]>;
  paper?: { from: string; grid: HexGrid };
}): RoadJourney {
  const solo = input.heroIds.length === 1;
  return {
    id: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    map: input.map,
    ...(input.paper ? { paper: input.paper } : {}),
    from: input.from,
    destination: input.destination,
    ...(input.landmarkId ? { landmarkId: input.landmarkId } : {}),
    path: input.path,
    position: 0,
    season: input.season,
    mounted: input.mounted,
    forcedMarch: input.forcedMarch,
    hardHexes: Math.max(0, Math.min(input.hardHexes, input.path.length)),
    solo,
    roles: solo ? {} : input.roles,
    fatigue: Object.fromEntries(input.heroIds.map((id) => [id, 0])),
    daysDelta: 0,
    peril: null,
    phase: input.path.length === 0 ? 'arrival' : 'march',
    event: null,
    events: 0,
    shadowTests: [],
  };
}

export function currentHex(j: RoadJourney): Hex {
  return j.position === 0 ? j.from : j.path[j.position - 1];
}

export function hexesLeft(j: RoadJourney): number {
  return j.path.length - j.position;
}

/**
 * The Guide's marching test (core p.110-111). Reaching or passing the
 * destination ends the journey with no event; otherwise an event waits where
 * the count stops, unless a perilous area is entered first: the company stops
 * there and faces its rating in events.
 */
export function march(g: HexGrid, j: RoadJourney, success: boolean, icons: number): RoadJourney {
  const step = marchDistance(success, icons, j.season);
  if (step >= hexesLeft(j)) return { ...j, position: j.path.length, phase: 'arrival', event: null };
  for (let i = j.position; i < j.position + step; i++) {
    const area = perilousAt(g, j.path[i]);
    if (!area) continue;
    // Resume from the first hex along the path beyond the area.
    let last = i;
    while (last + 1 < j.path.length && perilousAt(g, j.path[last + 1])?.name === area.name) last++;
    return { ...j, position: i + 1, phase: 'event', event: null, peril: { name: area.name, remaining: area.rating, resumeAt: last + 1 } };
  }
  return { ...j, position: j.position + step, phase: 'event', event: null };
}

/** The event at the company's hex, from the dice the Loremaster rolled. */
export function rollEvent(g: HexGrid, j: RoadJourney, featDie: FeatDieFace, successDie: SuccessDieFace, detail: string | null): RoadJourney {
  const at = currentHex(j);
  const type = eventTypeFor(featDie);
  const target = j.solo ? null : eventTarget(successDie);
  const skill = j.solo ? (detail ? skillInDetail(detail) : null) : target!.skill;
  return {
    ...j,
    event: { type, at, land: landAt(g, at), featDie, successDie, role: target?.role ?? null, skill, detail, peril: j.peril?.name ?? null },
  };
}

export interface EventOutcome {
  /** Fatigue for everyone. */
  fatigueAll: number;
  /** Extra Fatigue for the heroes who faced it. */
  fatigueTarget: number;
  daysDelta: number;
  woundTarget: boolean;
  /** Shadow (Dread) for everyone, and for the heroes who faced it. */
  shadowAll: number;
  shadowTarget: number;
  hopeAll: number;
  /** In words, for the log. */
  text: string;
}

/** What an event does once its roll is made (core p.112; Strider Mode p.17 for a lone hero). */
export function eventOutcome(type: JourneyEventType, success: boolean, solo: boolean): EventOutcome {
  const rule = JOURNEY_EVENTS[type];
  const o: EventOutcome = { fatigueAll: rule.fatigue, fatigueTarget: 0, daysDelta: 0, woundTarget: false, shadowAll: 0, shadowTarget: 0, hopeAll: 0, text: '' };
  switch (type) {
    case 'misfortune':
      if (!success) { o.woundTarget = true; o.text = 'Wounded.'; }
      break;
    case 'despair':
      if (!success) {
        if (solo) o.shadowTarget = 2;
        else o.shadowAll = 1;
        o.text = solo ? '2 Shadow (Dread).' : 'Everyone gains 1 Shadow (Dread).';
      }
      break;
    case 'ill-choices':
      if (!success) { o.shadowTarget = 1; o.text = '1 Shadow (Dread).'; }
      break;
    case 'mishap':
      if (!success) { o.daysDelta = 1; o.fatigueTarget = 1; o.text = 'A day lost, and 1 more Fatigue.'; }
      break;
    case 'short-cut':
      if (success) { o.daysDelta = -1; o.text = 'A day saved.'; }
      break;
    case 'chance-meeting':
      if (success) { o.fatigueAll = 0; o.text = 'No Fatigue, and a useful meeting.'; }
      break;
    case 'joyful-sight':
      if (success) { o.hopeAll = 1; o.text = solo ? '1 Hope regained.' : 'Everyone regains 1 Hope.'; }
      break;
  }
  if (!o.text) o.text = success ? 'Well met.' : 'No harm done.';
  return o;
}

/** Book the event's Fatigue and days, and move on: another perilous event, or the next march. */
export function settleEvent(j: RoadJourney, outcome: EventOutcome, targets: string[]): RoadJourney {
  const fatigue = { ...j.fatigue };
  for (const id of Object.keys(fatigue)) fatigue[id] += outcome.fatigueAll + (targets.includes(id) ? outcome.fatigueTarget : 0);
  let next: RoadJourney = { ...j, fatigue, daysDelta: j.daysDelta + outcome.daysDelta, event: null, events: j.events + 1 };
  if (j.peril) {
    const remaining = j.peril.remaining - 1;
    if (remaining > 0) return { ...next, peril: { ...j.peril, remaining }, phase: 'event' };
    const resumeAt = Math.min(j.peril.resumeAt, j.path.length);
    next = { ...next, peril: null, position: resumeAt };
    return { ...next, phase: resumeAt >= j.path.length ? 'arrival' : 'march' };
  }
  return { ...next, phase: 'march' };
}

/**
 * How long the journey took (core p.111): a day a hex, a day more for each
 * hex of hard terrain, plus Mishaps and minus Short Cuts; halved (rounding up)
 * on horseback or on a forced march (which costs 1 Fatigue a day).
 */
export function journeyDays(j: RoadJourney): number {
  const base = j.path.length + j.hardHexes + j.daysDelta;
  const days = j.mounted || j.forcedMarch ? Math.ceil(base / 2) : base;
  return Math.max(1, days);
}

/**
 * Fatigue a hero keeps at the end (core p.111): what the road gave (plus a
 * day's Fatigue for each day of forced march), less the mount's Vigour, less
 * 1 + Success icons for a successful Travel roll.
 */
export function fatigueAtEnd(j: RoadJourney, heroId: string, mountVigour: number, travel: { success: boolean; icons: number }): number {
  const gained = (j.fatigue[heroId] ?? 0) + (j.forcedMarch ? journeyDays(j) : 0);
  const shed = Math.max(0, mountVigour) + (travel.success ? 1 + travel.icons : 0);
  return Math.max(0, gained - shed);
}

/** Lands along a path, for the plan. */
export function pathSummary(g: HexGrid, path: Hex[]): { border: number; wild: number; dark: number; perilous: { name: string; rating: number }[] } {
  const out = { border: 0, wild: 0, dark: 0, perilous: [] as { name: string; rating: number }[] };
  const seen = new Set<string>();
  for (const h of path) {
    const l = landAt(g, h);
    if (l === 'border' || l === 'wild' || l === 'dark') out[l]++;
    const p = perilousAt(g, h);
    if (p && !seen.has(p.name)) {
      seen.add(p.name);
      out.perilous.push({ name: p.name, rating: p.rating });
    }
  }
  return out;
}

export { hexKey };

/** A stretch of a route read off a paper map: so many hexes, in one kind of land. */
export interface PaperStretch {
  hexes: number;
  land: 'border' | 'wild' | 'dark';
}

/** The most hexes a paper route may run to: far beyond any single journey. */
export const PAPER_MAX_HEXES = 99;

/**
 * A route the player read off their own map (audit of 85668c8, P1-06): the
 * stretches laid end to end as one row of hexes, the start first. The Road's
 * rules then run on it unchanged: marching counts hexes, and each event
 * takes its land from the stretch it falls in. Nothing is guessed: the
 * hexes and the lands are the player's, from the book's map.
 */
export function paperRoute(stretches: PaperStretch[]): { grid: HexGrid; from: Hex; path: Hex[] } {
  const letter = { border: 'b', wild: 'w', dark: 'd' } as const;
  const lands = stretches.flatMap((s) => Array.from({ length: Math.max(0, Math.floor(s.hexes)) }, () => letter[s.land]));
  if (lands.length === 0) throw new Error('A journey needs at least one hex.');
  if (lands.length > PAPER_MAX_HEXES) throw new Error(`A journey of more than ${PAPER_MAX_HEXES} hexes is several journeys.`);
  const row = lands[0] + lands.join('');
  const grid: HexGrid = { hexWidth: 1 / (row.length + 1), originX: 0.5 / (row.length + 1), originY: 0.5, cols: row.length, rows: 1, land: [row], perilous: [], mileage: 20 };
  return { grid, from: { c: 0, r: 0 }, path: lands.map((_, i) => ({ c: i + 1, r: 0 })) };
}
