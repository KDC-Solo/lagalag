import { landmarkSketch, type Landmark, type LandmarkVisit } from '../engine/landmark.ts';

interface Props {
  landmark: Landmark;
  visit: LandmarkVisit;
  /** Paths the company can take from here right now (to make glimpsed places tappable). */
  canGoTo: (id: string) => boolean;
  onGo: (id: string) => void;
}

const W = 320;
const H = 200;
const PAD = 26;

/**
 * A hand-drawn plan of the landmark as far as the company knows it: places
 * they have been (named), places a found path leads to (a question mark until
 * reached), and where they stand now. Unfound places are simply not there.
 */
export function LandmarkSketch({ landmark, visit, canGoTo, onGo }: Props) {
  const { nodes, paths } = landmarkSketch(landmark, visit);
  const at = (n: { x: number; y: number }) => ({ x: PAD + n.x * (W - 2 * PAD), y: PAD + n.y * (H - 2 * PAD) });
  const byId = new Map(nodes.map((n) => [n.id, n]));

  return (
    <figure className="landmark-sketch">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sketch of ${landmark.name}: the places you have found`}>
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
