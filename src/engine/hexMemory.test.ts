import { describe, expect, it } from 'vitest';
import { createChronicle } from './chronicle.ts';
import { hexCentre, validateHexGrid, type HexGrid } from './hexGrid.ts';
import { describeHex, hexMemory, markedHexes, rememberBeen, rememberWhereabouts, setHexNote, setHexPin, walkedOnRoad } from './hexMemory.ts';
import { paperRoute, startJourney } from './road.ts';

// An invented strip of land, as in road.test.ts.
const grid: HexGrid = validateHexGrid(
  {
    hexWidth: 0.1, originX: 0.05, originY: 0.05, cols: 8, rows: 3, mileage: 20,
    land: ['bbbxwwdd', 'bbbwwwdd', 'bbbxwwdd'],
    perilous: [{ name: 'Invented Wood', rating: 2, hexes: [[4, 1], [5, 1]] }],
  },
  'test',
);
const map = { id: 'm', width: 1000, height: 1000, hexGrid: grid };
const straight = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => ({ c: from + i + 1, r: 1 }));

function onTheRoad() {
  return startJourney({
    map: 'm', from: { c: 0, r: 1 }, path: straight(0, 3), destination: 'East', season: 'summer',
    mounted: false, forcedMarch: false, hardHexes: 0, heroIds: ['a'], roles: {},
  });
}

describe('what the company remembers of a map', () => {
  it('starts empty', () => {
    expect(hexMemory(createChronicle(), 'm')).toEqual({ been: [], notes: {}, pins: [] });
  });

  it('remembers every hex a journey has walked, its start included, once each', () => {
    const j = { ...onTheRoad(), position: 2 };
    expect(walkedOnRoad(j)).toEqual([{ c: 0, r: 1 }, { c: 1, r: 1 }, { c: 2, r: 1 }]);
    let c = rememberWhereabouts({ ...createChronicle(), road: j }, [map]);
    expect(hexMemory(c, 'm').been).toEqual(['0,1', '1,1', '2,1']);
    c = rememberWhereabouts({ ...c, road: { ...j, position: 3 } }, [map]);
    expect(hexMemory(c, 'm').been).toEqual(['0,1', '1,1', '2,1', '3,1']);
  });

  it("remembers the hex under the company's marker, wherever it was put", () => {
    const at = hexCentre(grid, { c: 6, r: 2 }, 1);
    const c = rememberWhereabouts({ ...createChronicle(), mapMarker: { map: 'm', ...at } }, [map]);
    expect(hexMemory(c, 'm').been).toEqual(['6,2']);
  });

  it('gives the same chronicle back when nothing is new, so nothing needs saving', () => {
    const c = rememberBeen(createChronicle(), 'm', [{ c: 1, r: 1 }]);
    expect(rememberBeen(c, 'm', [{ c: 1, r: 1 }])).toBe(c);
  });

  it('leaves no trace for a journey read off a paper map', () => {
    const paper = paperRoute([{ hexes: 3, land: 'wild' }]);
    const j = { ...onTheRoad(), map: 'm', from: paper.from, path: paper.path, paper: { from: 'Bree', grid: paper.grid }, position: 2 };
    expect(hexMemory(rememberWhereabouts({ ...createChronicle(), road: j }, [map]), 'm').been).toEqual([]);
  });

  it('keeps pins and notes, and lists the marked hexes pinned first', () => {
    let c = setHexNote(createChronicle(), 'm', { c: 2, r: 0 }, '  Come back with rope  ');
    c = setHexPin(c, 'm', { c: 5, r: 1 }, true);
    expect(hexMemory(c, 'm').notes).toEqual({ '2,0': 'Come back with rope' });
    expect(markedHexes(hexMemory(c, 'm'))).toEqual([{ c: 5, r: 1 }, { c: 2, r: 0 }]);
    c = setHexNote(setHexPin(c, 'm', { c: 5, r: 1 }, false), 'm', { c: 2, r: 0 }, ' ');
    expect(hexMemory(c, 'm')).toEqual({ been: [], notes: {}, pins: [] });
  });

  it('keeps each map to itself', () => {
    const c = setHexPin(createChronicle(), 'other', { c: 1, r: 1 }, true);
    expect(hexMemory(c, 'm').pins).toEqual([]);
  });

  it('names a hex by its landmark, its perilous area, or its land', () => {
    const landmark = { id: 'l', name: 'Invented Tower', mapPosition: { map: 'm', ...hexCentre(grid, { c: 7, r: 0 }, 1) } };
    const ls = [landmark] as unknown as Parameters<typeof describeHex>[2];
    expect(describeHex(grid, { c: 7, r: 0 }, ls, 'm', 1)).toBe('Invented Tower');
    expect(describeHex(grid, { c: 4, r: 1 }, ls, 'm', 1)).toBe('Invented Wood');
    expect(describeHex(grid, { c: 0, r: 0 }, ls, 'm', 1)).toBe('a place in a Border Land');
  });
});
