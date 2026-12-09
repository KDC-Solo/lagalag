import { describe, expect, it } from 'vitest';
import { hexAt, hexCentre, landAt, neighbours, passable, perilousAt, shortestPath, validateHexGrid, type HexGrid } from './hexGrid.ts';
import {
  eventOutcome, eventTarget, eventTypeFor, fatigueAtEnd, favourForLand, journeyDays, march, marchDistance,
  paperRoute, roleProblems, rollEvent, settleEvent, skillInDetail, startJourney, type RoadJourney,
} from './road.ts';

// An invented strip of land: border in the west, a mountain wall with one
// pass, a perilous wood (rating 2), dark land in the east.
const grid: HexGrid = validateHexGrid(
  {
    hexWidth: 0.1, originX: 0.05, originY: 0.05, cols: 8, rows: 3, mileage: 20,
    land: ['bbbxwwdd', 'bbbwwwdd', 'bbbxwwdd'],
    perilous: [{ name: 'Invented Wood', rating: 2, hexes: [[4, 1], [5, 1]] }],
  },
  'test',
);
const straight = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => ({ c: from + i + 1, r: 1 }));

function journey(over: Partial<RoadJourney> = {}): RoadJourney {
  return {
    ...startJourney({
      map: 'm', from: { c: 0, r: 1 }, path: straight(0, 7), destination: 'East', season: 'summer',
      mounted: false, forcedMarch: false, hardHexes: 0, heroIds: ['a', 'b'],
      roles: { a: ['guide', 'scout'], b: ['hunter', 'look-out'] },
    }),
    ...over,
  };
}

describe('the hex grid', () => {
  it('reads the land, and walks around mountains through the pass', () => {
    expect(landAt(grid, { c: 0, r: 0 })).toBe('border');
    expect(landAt(grid, { c: 3, r: 0 })).toBe('impassable');
    expect(passable(grid, { c: 3, r: 0 })).toBe(false);
    const path = shortestPath(grid, { c: 0, r: 0 }, { c: 7, r: 0 })!;
    expect(path.some((h) => h.c === 3 && h.r !== 1)).toBe(false);
    expect(path.at(-1)).toEqual({ c: 7, r: 0 });
  });

  it('finds the hex under a point, the inverse of its centre', () => {
    const aspect = 2;
    for (const h of [{ c: 0, r: 0 }, { c: 5, r: 1 }, { c: 7, r: 2 }]) {
      const p = hexCentre(grid, h, aspect);
      expect(hexAt(grid, p.x, p.y, aspect)).toEqual(h);
    }
  });

  it('knows six neighbours, offset on odd rows', () => {
    expect(neighbours({ c: 2, r: 1 })).toContainEqual({ c: 3, r: 0 });
    expect(neighbours({ c: 2, r: 0 })).toContainEqual({ c: 1, r: 1 });
    expect(perilousAt(grid, { c: 5, r: 1 })?.name).toBe('Invented Wood');
  });

  it('refuses a malformed grid', () => {
    expect(() => validateHexGrid({ ...grid, land: ['bb'] }, 'x')).toThrow(/rows of 8 letters/);
  });
});

describe('the journey rules', () => {
  it('marches 3 + icons on a success, 2 or 1 by season on a failure (core p.110)', () => {
    expect(marchDistance(true, 2, 'winter')).toBe(5);
    expect(marchDistance(false, 0, 'summer')).toBe(2);
    expect(marchDistance(false, 0, 'autumn')).toBe(1);
  });

  it('reads the event from the Feat die, and its target from a Success die', () => {
    expect(['eye', 1, 2, 4, 8, 10, 'rune'].map((f) => eventTypeFor(f as never))).toEqual([
      'misfortune', 'despair', 'ill-choices', 'mishap', 'short-cut', 'chance-meeting', 'joyful-sight',
    ]);
    expect(eventTarget(1)).toEqual({ role: 'scout', skill: 'Explore' });
    expect(eventTarget(4)).toEqual({ role: 'look-out', skill: 'Awareness' });
    expect(eventTarget(6)).toEqual({ role: 'hunter', skill: 'Hunting' });
    expect(favourForLand('border')).toBe('favoured');
    expect(favourForLand('dark')).toBe('ill-favoured');
    expect(skillInDetail('Lost direction EXPLORE to find your way')).toBe('Explore');
    expect(skillInDetail('Dire confrontation Noteworthy Encounter')).toBeNull();
  });

  it('needs one Guide and every role covered', () => {
    expect(roleProblems({ a: ['guide', 'scout'], b: ['hunter', 'look-out'] }, ['a', 'b'])).toEqual([]);
    expect(roleProblems({ a: ['guide'], b: ['guide', 'hunter'] }, ['a', 'b'])).toHaveLength(3);
  });

  it('stops in a perilous area and faces its rating in events, then resumes beyond it', () => {
    let j = march(grid, journey(), true, 2); // 5 hexes, but the wood starts at hex 4
    expect(j.position).toBe(4);
    expect(j.peril).toEqual({ name: 'Invented Wood', remaining: 2, resumeAt: 5 });
    j = rollEvent(grid, j, 5, 3, null);
    j = settleEvent(j, eventOutcome(j.event!.type, true, false), ['b']);
    expect(j.phase).toBe('event');
    j = settleEvent(rollEvent(grid, j, 9, 1, null), eventOutcome('short-cut', true, false), ['a']);
    expect(j).toMatchObject({ peril: null, position: 5, phase: 'march', daysDelta: -1, events: 2 });
  });

  it('ends when the march reaches the destination, with no event', () => {
    const j = march(grid, journey({ position: 5 }), true, 0);
    expect(j).toMatchObject({ phase: 'arrival', position: 7 });
  });

  it('books Fatigue for everyone and the target, and the right consequences', () => {
    const j = settleEvent(journey({ phase: 'event' }), eventOutcome('mishap', false, false), ['a']);
    expect(j.fatigue).toEqual({ a: 3, b: 2 });
    expect(j.daysDelta).toBe(1);
    expect(eventOutcome('despair', false, true)).toMatchObject({ shadowTarget: 2, shadowAll: 0 });
    expect(eventOutcome('despair', false, false)).toMatchObject({ shadowAll: 1 });
    expect(eventOutcome('chance-meeting', true, false).fatigueAll).toBe(0);
    expect(eventOutcome('misfortune', false, false).woundTarget).toBe(true);
  });

  it('counts the days and the Fatigue kept at the end (core p.111)', () => {
    const j = journey({ hardHexes: 2, daysDelta: 1, fatigue: { a: 5, b: 1 } });
    expect(journeyDays(j)).toBe(10);
    expect(journeyDays({ ...j, mounted: true })).toBe(5);
    expect(fatigueAtEnd(j, 'a', 2, { success: true, icons: 1 })).toBe(1);
    expect(fatigueAtEnd(j, 'b', 0, { success: false, icons: 0 })).toBe(1);
    expect(fatigueAtEnd({ ...j, forcedMarch: true }, 'b', 0, { success: false, icons: 0 })).toBe(6);
  });
});

describe('a journey read off a paper map', () => {
  const route = paperRoute([{ hexes: 2, land: 'border' }, { hexes: 3, land: 'dark' }]);

  it('lays the stretches end to end, the start first, each hex in its land', () => {
    expect(route.path).toHaveLength(5);
    expect(route.path.map((h) => landAt(route.grid, h))).toEqual(['border', 'border', 'dark', 'dark', 'dark']);
    expect(validateHexGrid(route.grid, 'paper')).toEqual(route.grid);
  });

  it('marches and meets events by the same rules as on the map', () => {
    const j = startJourney({
      map: '', from: route.from, path: route.path, destination: 'Somewhere', season: 'summer', mounted: false, forcedMarch: false,
      hardHexes: 1, heroIds: ['a'], roles: {}, paper: { from: 'Home', grid: route.grid },
    });
    // A failed Travel roll in summer: 2 hexes, then an event in the land there.
    const on = march(route.grid, j, false, 0);
    expect(on.position).toBe(2);
    expect(on.phase).toBe('event');
    expect(rollEvent(route.grid, on, 5, 3, null).event?.land).toBe('border');
    // Far enough, and the road ends with no event.
    expect(march(route.grid, on, true, 3).phase).toBe('arrival');
    expect(j.paper?.from).toBe('Home');
  });

  it('refuses a route of no hexes, or one too long to be a single journey', () => {
    expect(() => paperRoute([{ hexes: 0, land: 'wild' }])).toThrow();
    expect(() => paperRoute([{ hexes: 100, land: 'wild' }])).toThrow();
  });
});
