import type { Chronicle } from './types.ts';
import { hexAt, hexKey, inGrid, landAt, perilousAt, sameHex, type Hex, type HexGrid, type Land } from './hexGrid.ts';
import type { Landmark } from './landmark.ts';
import type { RoadJourney } from './road.ts';

/**
 * What the company remembers of a world map, hex by hex: where it has been,
 * and the player's own pins and notes. Kept on the chronicle per map id,
 * since it belongs to this campaign's travels, not to the map.
 */
export interface HexMemory {
  /** Hexes the company has stood in or walked through, as `hexKey`s. */
  been: string[];
  /** The player's notes, by `hexKey`. */
  notes: Record<string, string>;
  /** Hexes the player has pinned, as `hexKey`s. */
  pins: string[];
}

const EMPTY: HexMemory = { been: [], notes: {}, pins: [] };

export function hexMemory(c: Chronicle, mapId: string): HexMemory {
  return c.hexMemory?.[mapId] ?? EMPTY;
}

export function parseHexKey(key: string): Hex {
  const [c, r] = key.split(',').map(Number);
  return { c, r };
}

function withMemory(c: Chronicle, mapId: string, m: HexMemory): Chronicle {
  return { ...c, hexMemory: { ...c.hexMemory, [mapId]: m } };
}

/** Every hex a journey has taken the company through so far, its start included. */
export function walkedOnRoad(j: RoadJourney): Hex[] {
  return [j.from, ...j.path.slice(0, j.position)];
}

/** Adds hexes to those the company has been in; the same chronicle back if none is new. */
export function rememberBeen(c: Chronicle, mapId: string, hexes: Hex[]): Chronicle {
  const m = hexMemory(c, mapId);
  const seen = new Set(m.been);
  const fresh = hexes.map(hexKey).filter((k) => !seen.has(k) && (seen.add(k), true));
  return fresh.length ? withMemory(c, mapId, { ...m, been: [...m.been, ...fresh] }) : c;
}

interface MapWithGrid {
  id: string;
  width: number;
  height: number;
  hexGrid?: HexGrid;
}

/**
 * Notes where the company is, and every hex a journey on the map has taken it
 * through, as hexes it has been in. Applied to every chronicle that Places
 * and the Road save, so nothing a screen does has to remember to call it.
 * A journey read off a paper map is not on any map, so it leaves no trace.
 */
export function rememberWhereabouts(c: Chronicle, maps: MapWithGrid[]): Chronicle {
  let next = c;
  const j = c.road;
  if (j && !j.paper) {
    const map = maps.find((m) => m.id === j.map && m.hexGrid);
    if (map) next = rememberBeen(next, map.id, walkedOnRoad(j).filter((h) => inGrid(map.hexGrid!, h)));
  }
  const at = c.mapMarker;
  const map = at && maps.find((m) => m.id === at.map && m.hexGrid);
  if (at && map) {
    const h = hexAt(map.hexGrid!, at.x, at.y, map.width / map.height);
    if (h) next = rememberBeen(next, map.id, [h]);
  }
  return next;
}

/** Sets the player's note on a hex; an empty note takes it away. */
export function setHexNote(c: Chronicle, mapId: string, h: Hex, text: string): Chronicle {
  const m = hexMemory(c, mapId);
  const notes = { ...m.notes };
  const t = text.trim();
  if (t) notes[hexKey(h)] = t;
  else delete notes[hexKey(h)];
  return withMemory(c, mapId, { ...m, notes });
}

export function setHexPin(c: Chronicle, mapId: string, h: Hex, pinned: boolean): Chronicle {
  const m = hexMemory(c, mapId);
  const key = hexKey(h);
  const pins = m.pins.filter((k) => k !== key);
  return withMemory(c, mapId, { ...m, pins: pinned ? [...pins, key] : pins });
}

/** Hexes the player has marked (pinned or written on), pinned first, in the order they were made. */
export function markedHexes(m: HexMemory): Hex[] {
  const keys = [...m.pins, ...Object.keys(m.notes).filter((k) => !m.pins.includes(k))];
  return keys.map(parseHexKey);
}

export const LAND_WORDS: Record<Land, string> = {
  border: 'a Border Land', wild: 'a Wild Land', dark: 'a Dark Land', impassable: 'impassable ground', sea: 'water', off: 'off the map',
};

/** What a hex is called: the landmark in it, else the perilous area, else its land. */
export function describeHex(g: HexGrid, h: Hex, landmarks: Landmark[], mapId: string, aspect: number): string {
  const here = landmarks.find((l) => l.mapPosition?.map === mapId && sameHex(hexAt(g, l.mapPosition.x, l.mapPosition.y, aspect) ?? { c: -1, r: -1 }, h));
  if (here) return here.name;
  const area = perilousAt(g, h);
  return area ? area.name : `a place in ${LAND_WORDS[landAt(g, h)]}`;
}
