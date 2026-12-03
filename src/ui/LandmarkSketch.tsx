import { landmarkSketch, type Landmark, type LandmarkVisit } from '../engine/landmark.ts';
import type { WorldMap } from '../engine/worldMap.ts';
import { useObjectUrl } from './WorldMapView.tsx';

interface Props {
  landmark: Landmark;
  visit: LandmarkVisit;
  /** Paths the company can take from here right now (to make glimpsed places tappable). */
  canGoTo: (id: string) => boolean;
  onGo: (id: string) => void;
  /** The landmark's own map (its `sketchMap`), drawn under the sketch when loaded. */
  background?: WorldMap | null;
  /** Places just drawn, to make them glow for a moment. */
  fresh?: Set<string>;
}

const W = 320;
const PLAIN_H = 200;
const PAD = 26;

/**
 * A hand-drawn plan of the landmark as far as the company knows it: places
 * they have been (named), places a found path leads to (a question mark until
 * reached), and where they stand now. Unfound places are simply not there.
 */
export function LandmarkSketch({ landmark, visit, canGoTo, onGo, background, fresh }: Props) {
  const { nodes, paths } = landmarkSketch(landmark, visit);
  const src = useObjectUrl(background?.image ?? '');
  const onMap = !!background;
  const H = onMap ? (W * background!.height) / background!.width : PLAIN_H;
  // On the book's map, positions are exact points on the picture; on plain
  // paper, a margin keeps places and labels off the edge.
  const pad = onMap ? 0 : PAD;
  const at = (n: { x: number; y: number }) => ({ x: pad + n.x * (W - 2 * pad), y: pad + n.y * (H - 2 * pad) });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const fogId = `fog-${landmark.id}`;
  const labels = placeLabels(
    nodes.filter((n) => n.name).map((n) => ({ id: n.id, text: n.name!, here: n.state === 'here', ...at(n) })),
    nodes.map((n) => at(n)),
    W,
    H,
    onMap ? 10 : 12,
  );

  return (
    <figure className={`landmark-sketch${onMap ? ' on-map' : ''}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sketch of ${landmark.name}: the places you have found`}>
        {onMap && (
          <>
            <defs>
              <filter id={`${fogId}-soft`} x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="9" />
              </filter>
              {/* The haze lifts where the company has been, and thins where a
                  found path leads; the rest of the land stays veiled. */}
              <mask id={fogId}>
                <rect width={W} height={H} fill="white" />
                <g filter={`url(#${fogId}-soft)`}>
                  {nodes.map((n) => {
                    const p = at(n);
                    return <circle key={n.id} cx={p.x} cy={p.y} r={n.state === 'glimpsed' ? 22 : 42} fill={n.state === 'glimpsed' ? '#777' : 'black'} />;
                  })}
                </g>
              </mask>
            </defs>
            {src && <image href={src} width={W} height={H} preserveAspectRatio="none" />}
            <rect width={W} height={H} className="sketch-fog" mask={`url(#${fogId})`} />
          </>
        )}
        {paths.map(([a, b]) => {
          const p = at(byId.get(a)!);
          const q = at(byId.get(b)!);
          const unknown = byId.get(a)!.state === 'glimpsed' || byId.get(b)!.state === 'glimpsed';
          return <line key={`${a}-${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className={unknown ? 'path unknown' : 'path'} />;
        })}
        {nodes.map((n) => {
          const p = at(n);
          const go = n.state === 'glimpsed' && canGoTo(n.id);
          const label = n.name ?? '?';
          const spot = labels.get(n.id) ?? { dx: 0, dy: -13, anchor: 'middle' as const };
          return (
            <g
              key={n.id}
              className={`place ${n.state}${go ? ' go' : ''}${fresh?.has(n.id) ? ' fresh' : ''}`}
              transform={`translate(${p.x} ${p.y})`}
              onClick={go ? () => onGo(n.id) : undefined}
              role={go ? 'button' : undefined}
              aria-label={go ? 'Go to the unexplored place' : n.name ? `${n.name}${n.state === 'here' ? ' (you are here)' : ''}` : 'An unexplored place'}
            >
              {n.state === 'here' && <circle r={11} className="here-ring" />}
              <circle r={n.state === 'glimpsed' ? 7 : 6} />
              {n.state === 'glimpsed' ? (
                <text y={3.5} textAnchor="middle" className="q">
                  ?
                </text>
              ) : (
                <text x={spot.dx} y={spot.dy} textAnchor={spot.anchor}>
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption>
        What you have found of {landmark.name}. A <b>?</b> is somewhere a path leads that you haven't reached yet.
      </figcaption>
    </figure>
  );
}

type Spot = { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' };
type Box = { x1: number; y1: number; x2: number; y2: number };

/**
 * Where each place's name goes: above it if that's clear, otherwise below,
 * right or left — whichever first misses the other names and markers. The
 * company's own place is placed first, so its name never gives way.
 */
function placeLabels(
  items: { id: string; text: string; here: boolean; x: number; y: number }[],
  markers: { x: number; y: number }[],
  w: number,
  h: number,
  size: number,
): Map<string, Spot> {
  const taken: Box[] = markers.map((m) => ({ x1: m.x - 9, y1: m.y - 9, x2: m.x + 9, y2: m.y + 9 }));
  const out = new Map<string, Spot>();
  const overlap = (a: Box, b: Box) =>
    Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  const candidates: Spot[] = [
    { dx: 0, dy: -13, anchor: 'middle' },
    { dx: 0, dy: 13 + size, anchor: 'middle' },
    { dx: 12, dy: size / 3, anchor: 'start' },
    { dx: -12, dy: size / 3, anchor: 'end' },
  ];
  for (const it of [...items].sort((a, b) => Number(b.here) - Number(a.here))) {
    const width = it.text.length * size * 0.55;
    const boxOf = (c: Spot): Box => {
      const x = it.x + c.dx;
      const x1 = c.anchor === 'middle' ? x - width / 2 : c.anchor === 'end' ? x - width : x;
      const y2 = it.y + c.dy + size * 0.25;
      return { x1, y1: y2 - size * 1.1, x2: x1 + width, y2 };
    };
    let best = candidates[0];
    let bestCost = Infinity;
    for (const c of candidates) {
      const b = boxOf(c);
      const outside = (b.x1 < 0 ? -b.x1 : 0) + (b.x2 > w ? b.x2 - w : 0) + (b.y1 < 0 ? -b.y1 : 0) + (b.y2 > h ? b.y2 - h : 0);
      const cost = taken.reduce((sum, t) => sum + overlap(b, t), 0) + outside * size * 4;
      if (cost < bestCost) {
        best = c;
        bestCost = cost;
        if (cost === 0) break;
      }
    }
    taken.push(boxOf(best));
    out.set(it.id, best);
  }
  return out;
}
