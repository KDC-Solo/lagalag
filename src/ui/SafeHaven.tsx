import { hexAt, shortestPath } from '../engine/hexGrid.ts';
import type { Chronicle } from '../engine/types.ts';
import type { WorldMap } from '../engine/worldMap.ts';

/**
 * Where the company begins (core rules p.53): its safe haven, the base it
 * sets out from and comes back to for the Fellowship Phase. Asked once, when
 * the company has no place on the map yet.
 */
export function SafeHavenPrompt({ chronicle, map, onApply }: {
  chronicle: Chronicle;
  map: WorldMap;
  onApply: (next: Chronicle) => void;
}) {
  const havens = map.havens ?? [];
  if (chronicle.safeHaven || chronicle.mapMarker || havens.length === 0) return null;
  const solo = chronicle.company.length === 1;
  return (
    <div className="road-panel safe-haven">
      <h3>Where does your story begin?</h3>
      <p className="make-teach">
        Every company has a <b>safe haven</b>: the place {solo ? 'your hero sets out from and comes home to' : 'the heroes first met, their base,'} and
        where {solo ? 'you' : 'they'} rest between adventures. In Eriador the book's first choice is <b>Bree</b>: it stands where the
        great roads cross, and everyone on the road stops at its inn. {solo ? 'For a lone hero, the haven is home: think about why it is yours.' : ''}
      </p>
      <div className="visit-actions">
        {havens.map((h) => (
          <button
            key={h.name}
            className={`choice${h.recommended ? ' primary-choice' : ''}`}
            onClick={() =>
              onApply({ ...chronicle, safeHaven: { map: map.id, x: h.x, y: h.y, name: h.name }, mapMarker: { map: map.id, x: h.x, y: h.y }, currentLocation: h.name })
            }
          >
            <span className="choice-name">{h.name}{h.recommended ? ' (the book’s choice)' : ''}</span>
            {h.note && <span className="choice-blurb">{h.note}</span>}
          </button>
        ))}
      </div>
      <p className="make-hint">Somewhere else? Use <b>Move us</b> on the map to mark where you are.</p>
    </div>
  );
}

/** Hexes home along a walkable path, 0 when already there, null when there is no way (or no grid). */
export function hexesHome(chronicle: Chronicle, map: WorldMap): number | null {
  const home = chronicle.safeHaven;
  const here = chronicle.mapMarker;
  const g = map.hexGrid;
  if (!home || !here || !g || home.map !== map.id || here.map !== map.id) return null;
  const aspect = map.width / map.height;
  const a = hexAt(g, here.x, here.y, aspect);
  const b = hexAt(g, home.x, home.y, aspect);
  if (!a || !b) return null;
  return shortestPath(g, a, b)?.length ?? null;
}

/** The company's home, and the way back to it (Strider Mode p.16: the way home needs no rolls). */
export function HomeLine({ chronicle, map, onApply, onJourneyHome }: {
  chronicle: Chronicle;
  map: WorldMap;
  onApply: (next: Chronicle) => void;
  onJourneyHome?: () => void;
}) {
  const home = chronicle.safeHaven;
  if (!home) return null;
  const hexes = hexesHome(chronicle, map);
  if (hexes === 0 || chronicle.currentLocation === home.name) return null;
  return (
    <div className="home-line">
      <span>
        <b>Home:</b> {home.name}
        {hexes !== null && <> · {hexes} {hexes === 1 ? 'hex' : 'hexes'} away</>}
      </span>
      <span className="make-hint">The way home needs no rolls, unless you want the road to matter.</span>
      <div className="toolbar subtle">
        <button
          onClick={() => onApply({ ...chronicle, mapMarker: { map: home.map, x: home.x, y: home.y }, currentLocation: home.name })}
        >
          Just go home
        </button>
        {onJourneyHome && hexes !== null && <button className="ghost" onClick={onJourneyHome}>Journey home</button>}
      </div>
    </div>
  );
}
