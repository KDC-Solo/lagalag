import { describe, expect, it } from 'vitest';
import { storyPhase } from './storyPhase.ts';
import type { Combat } from './combat.ts';
import type { FellowshipPhase } from './fellowshipPhase.ts';
import type { Journey } from './journey.ts';
import type { Landmark, LandmarkVisit } from './landmark.ts';

const landmark = { id: 'mill', name: 'The Drowned Mill' } as Landmark;
const visit = { landmarkId: 'mill', status: 'active' } as LandmarkVisit;
const none = { visits: [], landmarks: [landmark], combat: null, journey: null, fellowship: null };

describe('storyPhase', () => {
  it('is the Adventuring Phase between places when nothing is under way', () => {
    expect(storyPhase(none)).toEqual({ phase: 'adventuring', doing: 'Between places', tab: 'places', canRest: false });
  });

  it('names the landmark being explored', () => {
    expect(storyPhase({ ...none, visits: [visit] })).toMatchObject({ doing: 'Exploring The Drowned Mill', tab: 'places' });
  });

  it('ignores a landmark the company has left', () => {
    expect(storyPhase({ ...none, visits: [{ ...visit, status: 'left' }] }).doing).toBe('Between places');
  });

  it('puts a fight ahead of the place it happens in, and says where in the fight', () => {
    const combat = { status: 'in-progress', phase: 'close', round: 2, step: 'heroes' } as Combat;
    expect(storyPhase({ ...none, visits: [visit], combat })).toMatchObject({ doing: 'In a fight · round 2, your turn', tab: 'combat' });
    expect(storyPhase({ ...none, combat: { ...combat, phase: 'volleys' } }).doing).toBe('In a fight · opening volleys');
    expect(storyPhase({ ...none, visits: [visit], combat: { ...combat, status: 'ended' } }).tab).toBe('places');
  });

  it('opens the Fellowship Phase once an adventure has ended since the last rest', () => {
    const left = { ...visit, status: 'left', startedAt: '2026-12-02T10:00:00Z' } as LandmarkVisit;
    expect(storyPhase({ ...none, visits: [left] }).canRest).toBe(true);
    expect(storyPhase({ ...none, visits: [left], lastRestAt: '2026-12-01T00:00:00Z' }).canRest).toBe(true);
    expect(storyPhase({ ...none, visits: [left], lastRestAt: '2026-12-03T00:00:00Z' }).canRest).toBe(false);
    // Not while anything is under way.
    expect(storyPhase({ ...none, visits: [left, visit] }).canRest).toBe(false);
    expect(storyPhase({ ...none, visits: [left], journey: { status: 'in-progress' } as Journey }).canRest).toBe(false);
  });

  it('is on the road during a journey', () => {
    expect(storyPhase({ ...none, journey: { status: 'in-progress' } as Journey })).toMatchObject({ doing: 'On the road', tab: 'journey' });
  });

  it('is the Fellowship Phase while one runs', () => {
    expect(storyPhase({ ...none, visits: [visit], fellowship: { status: 'in-progress' } as FellowshipPhase })).toEqual({
      phase: 'fellowship',
      doing: 'Resting between adventures',
      tab: 'fellowship',
      canRest: true,
    });
  });
});
