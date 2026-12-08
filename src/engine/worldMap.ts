// A world map: an image of the player's own map (e.g. the Player Map of
// Eriador, rendered from their PDF) that markers are placed on. Map art is
// licensed, so the app ships none — a map arrives in a content pack, like
// cultures and landmarks, and stays on the device.
//
// Positions are fractions of the image (0 = left/top, 1 = right/bottom), so
// they survive the image being re-rendered at another resolution.

import { validateHexGrid, type HexGrid } from './hexGrid.ts';

export interface WorldMap {
  id: string;
  name: string;
  /** A data: URL (JPEG, PNG or WebP). Never a remote URL: nothing leaves or enters the device. */
  image: string;
  /** Pixel size of the image, for its aspect ratio. */
  width: number;
  height: number;
  sourceReference?: string;
  /** The journey hex grid laid over this map (core rules p.109-113), if the pack carries one. */
  hexGrid?: HexGrid;
  /** Places a company can call home and start from (core rules p.53). */
  havens?: Haven[];
}

/** A safe haven on a map: the company's base, and its refuge for the Fellowship Phase. */
export interface Haven {
  name: string;
  x: number;
  y: number;
  /** Why choose it, in a few words. */
  note?: string;
  /** The book's own suggestion for a first haven. */
  recommended?: boolean;
}

/** A point on a map, as fractions of its width and height. */
export interface MapPoint {
  map: string;
  x: number;
  y: number;
}

export class MapError extends Error {}

export const IMAGE_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function validateWorldMap(raw: unknown): WorldMap {
  const m = raw as Partial<WorldMap> | null;
  const who = `Map "${(m && typeof m.name === 'string' && m.name) || '?'}"`;
  if (!m || typeof m !== 'object') throw new MapError('A map must be an object.');
  if (typeof m.id !== 'string' || !m.id) throw new MapError(`${who} needs an id.`);
  if (typeof m.name !== 'string' || !m.name) throw new MapError('A map needs a name.');
  if (typeof m.image !== 'string' || !IMAGE_URL.test(m.image)) {
    throw new MapError(`${who}: image must be an embedded JPEG, PNG or WebP (a data: URL), not a link.`);
  }
  for (const k of ['width', 'height'] as const) {
    if (typeof m[k] !== 'number' || !(m[k] > 0)) throw new MapError(`${who} needs a positive ${k}.`);
  }
  return {
    id: m.id,
    name: m.name,
    image: m.image,
    width: m.width!,
    height: m.height!,
    sourceReference: typeof m.sourceReference === 'string' ? m.sourceReference : undefined,
    ...(m.hexGrid !== undefined ? { hexGrid: validateHexGrid(m.hexGrid, who) } : {}),
    ...(Array.isArray(m.havens)
      ? {
          havens: m.havens.map((h, i) => {
            const p = validateMapPoint({ map: m.id, x: h?.x, y: h?.y }, `${who}: havens[${i}]`);
            if (typeof h?.name !== 'string' || !h.name) throw new MapError(`${who}: havens[${i}] needs a name.`);
            return { name: h.name, x: p.x, y: p.y, ...(typeof h.note === 'string' ? { note: h.note } : {}), ...(h.recommended ? { recommended: true } : {}) };
          }),
        }
      : {}),
  };
}

export function validateMapPoint(raw: unknown, who: string): MapPoint {
  const p = raw as Partial<MapPoint> | null;
  if (!p || typeof p !== 'object' || typeof p.map !== 'string' || !p.map) {
    throw new MapError(`${who}: a map position needs the map's id.`);
  }
  for (const k of ['x', 'y'] as const) {
    const v = p[k];
    if (typeof v !== 'number' || v < 0 || v > 1) {
      throw new MapError(`${who}: map position ${k} must be between 0 and 1 (a fraction of the map).`);
    }
  }
  return { map: p.map, x: p.x!, y: p.y! };
}

export function clampPoint(map: string, x: number, y: number): MapPoint {
  const c = (v: number) => Math.min(1, Math.max(0, v));
  return { map, x: c(x), y: c(y) };
}

/**
 * Which map is the world map. Landmark sketches and pictures of foes and folk
 * share the maps store, so it is not just the first one: the map the company
 * is marked on, else the one landmarks are pinned to, else any map that is
 * not a landmark's sketch or a picture.
 */
export function chooseWorldMap<M extends { id: string }>(
  maps: M[],
  opts: { markerMap?: string; pinnedTo: string[]; notWorld: Set<string> },
): M | null {
  return (
    maps.find((m) => m.id === opts.markerMap) ??
    maps.find((m) => opts.pinnedTo.includes(m.id)) ??
    maps.find((m) => !opts.notWorld.has(m.id)) ??
    null
  );
}
