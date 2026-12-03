import { describe, expect, it } from 'vitest';
import examplePackRaw from '../../examples/landmark-pack.example.json?raw';
import { enterLocation, startVisit, validateLandmark } from './landmark.ts';
import { createHero } from './hero.ts';
import { actionKeys, visitChanges } from './visitChanges.ts';

const landmark = validateLandmark(JSON.parse(examplePackRaw).landmarks[0]);
const hero = createHero({ name: 'Idis' });

describe('visitChanges', () => {
  it('says nothing when nothing changed', () => {
    const visit = enterLocation(landmark, startVisit(landmark), 'yard');
    expect(visitChanges(landmark, { visit, heroes: [hero] }, { visit, heroes: [hero] }).changes).toEqual([]);
  });

  it('names resource changes, good or bad', () => {
    const visit = startVisit(landmark);
    const hurt = { ...hero, wounded: true, resources: { ...hero.resources, endurance: hero.resources.endurance - 4, shadow: 1 } };
    const { changes } = visitChanges(landmark, { visit, heroes: [hero] }, { visit, heroes: [hurt] });
    expect(changes).toContainEqual({ text: `Endurance −4 (now ${hurt.resources.endurance})`, tone: 'bad' });
    expect(changes).toContainEqual({ text: 'Shadow +1 (now 1)', tone: 'bad' });
    expect(changes).toContainEqual({ text: 'Wounded', tone: 'bad' });
  });

  it('points at what is new: lore, people, places', () => {
    const before = enterLocation(landmark, startVisit(landmark), 'yard');
    const after = { ...before, queue: [], revealed: ['maud-story'], peopleMet: ['maud'], flags: ['knows-cellar'] };
    const c = visitChanges(landmark, { visit: before, heroes: [hero] }, { visit: after, heroes: [hero] });
    expect([...c.learned]).toEqual(['maud-story']);
    expect([...c.met]).toEqual(['maud']);
    expect(c.changes.map((x) => x.text)).toContain('You met Maud.');
    // The flag opened the way to the cellar: a new ? on the sketch.
    expect([...c.places]).toEqual(['cellar']);
    expect(c.changes.map((x) => x.text)).toContain('A new path: see the ? on the map.');
    expect(actionKeys(landmark, after).has('exit:cellar')).toBe(true);
    expect(actionKeys(landmark, { ...before, queue: [] }).has('exit:cellar')).toBe(false);
  });

  it('says where the company moved', () => {
    const before = { ...enterLocation(landmark, startVisit(landmark), 'yard'), flags: ['knows-cellar'] };
    const after = enterLocation(landmark, before, 'cellar');
    const c = visitChanges(landmark, { visit: before, heroes: [hero] }, { visit: after, heroes: [hero] });
    expect(c.changes[0]).toEqual({ text: 'You are now at The Flooded Cellar.', tone: 'neutral' });
  });
});
