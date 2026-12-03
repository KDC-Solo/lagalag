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
}

const W = 320;
const PLAIN_H = 200;
const PAD = 26;

/**
 * A hand-drawn plan of the landmark as far as the company knows it: places
 * they have been (named), places a found path leads to (a question mark until
 * reached), and where they stand now. Unfound places are simply not there.
 */
export function LandmarkSketch({ landmark, visit, canGoTo, onGo, background }: Props) {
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
          const anchor = n.x > 0.75 ? 'end' : n.x < 0.25 ? 'start' : 'middle';
          return (
            <g
              key={n.id}
              className={`place ${n.state}${go ? ' go' : ''}`}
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
                // Labels sit above their place (below only at the very top), so they
                // stay clear of the paths and places drawn beneath.
                <text y={n.y < 0.06 ? 22 : -13} textAnchor={anchor} x={anchor === 'start' ? -8 : anchor === 'end' ? 8 : 0}>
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
