// The journey hex grid (core rules p.109-113): the map is cut into hexes of
// 20 miles; a journey's length is counted in them, and the land each one lies
// in (Border, Wild or Dark) colours the events met there. The grid arrives in
// the player's map pack, read off their own Loremaster map, and is laid over
// the world map: pointy-topped hexes, odd rows shifted right by half a hex.

export type Land = 'border' | 'wild' | 'dark' | 'impassable' | 'sea' | 'off';

export interface PerilousArea {
  name: string;
  /** How many events the company must face inside it (core p.111). */
  rating: number;
  hexes: Hex[];
}

export interface HexGrid {
  /** A hex's width, as a fraction of the map's width. */
  hexWidth: number;
  /** The centre of hex (0, 0), as fractions of the map. */
  originX: number;
  originY: number;
  cols: number;
  rows: number;
  /** One string per row, one letter per hex: b(order) w(ild) d(ark) x (impassable) s(ea) - (off the map). */
  land: string[];
  perilous: PerilousArea[];
  /** Miles across a hex. */
  mileage: number;
  sourceReference?: string;
}

export interface Hex {
  c: number;
  r: number;
}

export class HexGridError extends Error {}

const LAND_OF: Record<string, Land> = { b: 'border', w: 'wild', d: 'dark', x: 'impassable', s: 'sea', '-': 'off' };

export function validateHexGrid(raw: unknown, who: string): HexGrid {
  const g = raw as Partial<HexGrid> | null;
  if (!g || typeof g !== 'object') throw new HexGridError(`${who}: hexGrid must be an object.`);
  for (const k of ['hexWidth', 'originX', 'originY', 'mileage'] as const) {
    if (typeof g[k] !== 'number' || !Number.isFinite(g[k])) throw new HexGridError(`${who}: hexGrid.${k} must be a number.`);
  }
  for (const k of ['cols', 'rows'] as const) {
    if (!Number.isInteger(g[k]) || (g[k] as number) < 1) throw new HexGridError(`${who}: hexGrid.${k} must be a whole number.`);
  }
  if (!Array.isArray(g.land) || g.land.length !== g.rows || g.land.some((row) => typeof row !== 'string' || row.length !== g.cols || /[^bwdxs-]/.test(row))) {
    throw new HexGridError(`${who}: hexGrid.land must be ${g.rows} rows of ${g.cols} letters from b w d x s -.`);
  }
  const perilous = (Array.isArray(g.perilous) ? g.perilous : []).map((p, i) => {
    const a = p as Partial<PerilousArea>;
    if (typeof a?.name !== 'string' || !Number.isInteger(a.rating) || !Array.isArray(a.hexes)) {
      throw new HexGridError(`${who}: hexGrid.perilous[${i}] needs a name, a whole-number rating and hexes.`);
    }
    return { name: a.name, rating: a.rating!, hexes: a.hexes.map((h) => toHex(h, `${who}: hexGrid.perilous[${i}]`)) };
  });
  return {
    hexWidth: g.hexWidth!, originX: g.originX!, originY: g.originY!, cols: g.cols!, rows: g.rows!,
    land: g.land as string[], perilous, mileage: g.mileage!,
    ...(typeof g.sourceReference === 'string' ? { sourceReference: g.sourceReference } : {}),
  };
}

function toHex(h: unknown, who: string): Hex {
  if (Array.isArray(h) && h.length === 2 && h.every(Number.isInteger)) return { c: h[0], r: h[1] };
  const o = h as Partial<Hex>;
  if (o && Number.isInteger(o.c) && Number.isInteger(o.r)) return { c: o.c!, r: o.r! };
  throw new HexGridError(`${who}: a hex is [column, row].`);
}

export const sameHex = (a: Hex, b: Hex) => a.c === b.c && a.r === b.r;
export const hexKey = (h: Hex) => `${h.c},${h.r}`;

export function inGrid(g: HexGrid, h: Hex): boolean {
  return h.c >= 0 && h.r >= 0 && h.c < g.cols && h.r < g.rows;
}

export function landAt(g: HexGrid, h: Hex): Land {
  if (!inGrid(g, h)) return 'off';
  return LAND_OF[g.land[h.r][h.c]] ?? 'off';
}

/** Can a company walk through this hex? Not mountains, sea or off the map. */
export function passable(g: HexGrid, h: Hex): boolean {
  const l = landAt(g, h);
  return l === 'border' || l === 'wild' || l === 'dark';
}

export function perilousAt(g: HexGrid, h: Hex): PerilousArea | null {
  return g.perilous.find((p) => p.hexes.some((x) => sameHex(x, h))) ?? null;
}

/** The centre of a hex, as fractions of the map. `aspect` is the map's width / height. */
export function hexCentre(g: HexGrid, h: Hex, aspect: number): { x: number; y: number } {
  const w = g.hexWidth;
  const rowStep = (1.5 * w) / Math.sqrt(3); // in map-width units
  return { x: g.originX + h.c * w + (h.r % 2) * (w / 2), y: g.originY + h.r * rowStep * aspect };
}

/** The six corners of a hex, as fractions of the map. */
export function hexCorners(g: HexGrid, h: Hex, aspect: number): { x: number; y: number }[] {
  const { x, y } = hexCentre(g, h, aspect);
  const s = g.hexWidth / Math.sqrt(3);
  return Array.from({ length: 6 }, (_, i) => {
    const a = ((60 * i - 30) * Math.PI) / 180;
    return { x: x + s * Math.cos(a), y: y + s * Math.sin(a) * aspect };
  });
}

/** The hex under a point on the map (fractions), or null off the grid. */
export function hexAt(g: HexGrid, x: number, y: number, aspect: number): Hex | null {
  const w = g.hexWidth;
  const rowStep = ((1.5 * w) / Math.sqrt(3)) * aspect;
  const r0 = Math.round((y - g.originY) / rowStep);
  let best: Hex | null = null;
  let bestD = Infinity;
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    const c0 = Math.round((x - g.originX - (((r % 2) + 2) % 2) * (w / 2)) / w);
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      const h = { c, r };
      if (!inGrid(g, h)) continue;
      const p = hexCentre(g, h, aspect);
      const d = (p.x - x) ** 2 + ((p.y - y) / aspect) ** 2;
      if (d < bestD) [best, bestD] = [h, d];
    }
  }
  return best;
}

/** The six hexes around one (odd rows shifted right). */
export function neighbours(h: Hex): Hex[] {
  const odd = h.r % 2 === 1;
  const d = odd
    ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]]
    : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]];
  return d.map(([dc, dr]) => ({ c: h.c + dc, r: h.r + dr }));
}

/**
 * The shortest walkable path from one hex to another (excluding the start),
 * around mountains and sea, or null if there is none. The book asks the
 * player to trace a sensible route; this proposes the shortest, and `via`
 * lets them bend it through chosen hexes.
 */
export function shortestPath(g: HexGrid, from: Hex, to: Hex, via: Hex[] = []): Hex[] | null {
  const legs = [from, ...via, to];
  const out: Hex[] = [];
  for (let i = 0; i < legs.length - 1; i++) {
    const leg = bfs(g, legs[i], legs[i + 1]);
    if (!leg) return null;
    out.push(...leg);
  }
  return out;
}

function bfs(g: HexGrid, from: Hex, to: Hex): Hex[] | null {
  if (sameHex(from, to)) return [];
  if (!passable(g, to)) return null;
  const prev = new Map<string, Hex | null>([[hexKey(from), null]]);
  const queue: Hex[] = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of neighbours(cur)) {
      const k = hexKey(n);
      if (prev.has(k) || !inGrid(g, n) || !passable(g, n)) continue;
      prev.set(k, cur);
      if (sameHex(n, to)) {
        const path: Hex[] = [];
        for (let at: Hex | null = n; at && !sameHex(at, from); at = prev.get(hexKey(at)) ?? null) path.unshift(at);
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}
