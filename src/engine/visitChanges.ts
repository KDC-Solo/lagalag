// What one action at a landmark changed, so the page can say it and point
// at it: the player shouldn't have to compare the screen before and after.
// Pure: two snapshots in, a list of plain-words changes and the ids of new
// things out.

import { availableChoices, availableExits, availableReveals, landmarkSketch, type Landmark, type LandmarkVisit } from './landmark.ts';
import type { Hero } from './types.ts';

export interface Change {
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}

export interface VisitChanges {
  changes: Change[];
  /** Lore just learned (reveal ids). */
  learned: Set<string>;
  /** People just met. */
  met: Set<string>;
  /** Places newly drawn on the sketch (visited or glimpsed). */
  places: Set<string>;
}

const RESOURCES = [
  { key: 'endurance', label: 'Endurance', upIsGood: true },
  { key: 'hope', label: 'Hope', upIsGood: true },
  { key: 'shadow', label: 'Shadow', upIsGood: false },
  { key: 'fatigue', label: 'Fatigue', upIsGood: false },
] as const;

export function visitChanges(
  landmark: Landmark,
  before: { visit: LandmarkVisit; heroes: Hero[] },
  after: { visit: LandmarkVisit; heroes: Hero[] },
): VisitChanges {
  const changes: Change[] = [];
  const b = before.visit;
  const a = after.visit;

  if (a.location !== b.location) {
    const name = landmark.locations.find((l) => l.id === a.location)?.name ?? 'somewhere new';
    changes.push({ text: `You are now at ${name}.`, tone: 'neutral' });
  }

  for (const hero of after.heroes) {
    const was = before.heroes.find((h) => h.id === hero.id);
    if (!was) continue;
    const who = after.heroes.length > 1 ? `${hero.name}: ` : '';
    for (const r of RESOURCES) {
      const from = was.resources[r.key];
      const to = hero.resources[r.key];
      if (from === to) continue;
      const up = to > from;
      changes.push({
        text: `${who}${r.label} ${up ? '+' : '−'}${Math.abs(to - from)} (now ${to})`,
        tone: up === r.upIsGood ? 'good' : 'bad',
      });
    }
    if (hero.wounded !== was.wounded) {
      changes.push({ text: `${who}${hero.wounded ? 'Wounded' : 'no longer Wounded'}`, tone: hero.wounded ? 'bad' : 'good' });
    }
  }

  const learned = new Set(a.revealed.filter((id) => !b.revealed.includes(id)));
  if (learned.size) changes.push({ text: 'You learned something: see What you have learned.', tone: 'good' });

  const met = new Set(a.peopleMet.filter((id) => !b.peopleMet.includes(id)));
  for (const id of met) {
    const name = landmark.people.find((p) => p.id === id)?.name;
    if (name) changes.push({ text: `You met ${name}.`, tone: 'neutral' });
  }

  const known = new Set(landmarkSketch(landmark, b).nodes.map((n) => n.id));
  const places = new Set(landmarkSketch(landmark, a).nodes.filter((n) => !known.has(n.id)).map((n) => n.id));
  const glimpsed = [...places].filter((id) => id !== a.location && !a.visited.includes(id)).length;
  if (glimpsed) changes.push({ text: glimpsed === 1 ? 'A new path: see the ? on the map.' : `${glimpsed} new paths: see the ? marks on the map.`, tone: 'good' });

  if (a.failures > b.failures) changes.push({ text: 'That failure counts against you here.', tone: 'bad' });
  if (a.status === 'left' && b.status !== 'left') changes.push({ text: `You left ${landmark.name}.`, tone: 'neutral' });

  return { changes, learned, met, places };
}

/** The things a player can do here, by a stable key, to spot new ones. */
export function actionKeys(landmark: Landmark, visit: LandmarkVisit): Set<string> {
  return new Set([
    ...availableReveals(landmark, visit).map((r) => `reveal:${r.id}`),
    ...availableChoices(landmark, visit).map((s) => `choice:${s.id}`),
    ...availableExits(landmark, visit).map((e) => `exit:${e.to}`),
  ]);
}
