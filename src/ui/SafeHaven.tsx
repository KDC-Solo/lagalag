import { useState } from 'react';
import { hexAt, shortestPath } from '../engine/hexGrid.ts';
import type { Chronicle } from '../engine/types.ts';
import type { WorldMap } from '../engine/worldMap.ts';

/**
 * Where the company begins (core rules p.53): its safe haven, the base it
 * sets out from and comes back to for the Fellowship Phase. Asked whenever
 * the company has no home yet. A company that has never been anywhere starts
 * there; one already on the map stays where it is and only learns where home is.
 */
export function SafeHavenPrompt({ chronicle, map, onApply }: {
  chronicle: Chronicle;
  map: WorldMap;
  onApply: (next: Chronicle) => void;
}) {
  const havens = map.havens ?? [];
  if (chronicle.safeHaven || havens.length === 0) return null;
  const solo = chronicle.company.length === 1;
  const placed = !!chronicle.mapMarker;
  return (
    <div className="road-panel safe-haven">
      <h3>{placed ? 'Where is home?' : 'Where does your story begin?'}</h3>
      <p className="make-teach">
        Every company has a <b>safe haven</b>: the place {solo ? 'your hero sets out from and comes home to' : 'the heroes first met, their base,'} and
        where {solo ? 'you' : 'they'} rest between adventures. In Eriador the book's first choice is <b>Bree</b>: it stands where the
        great roads cross, and everyone on the road stops at its inn. {solo ? 'For a lone hero, the haven is home: think about why it is yours.' : ''}
        {placed && ' Choosing one does not move you: you stay where you are, and the way home is shown from here.'}
      </p>
      <HavenChoices chronicle={chronicle} map={map} onApply={onApply} />
      {!placed && <p className="make-hint">Somewhere else? Use <b>Move us</b> on the map to mark where you are.</p>}
    </div>
  );
}

/** The map's havens as choices. Sets home; moves the company there only if it is nowhere yet. */
function HavenChoices({ chronicle, map, onApply }: { chronicle: Chronicle; map: WorldMap; onApply: (next: Chronicle) => void }) {
  return (
    <div className="visit-actions">
      {(map.havens ?? []).map((h) => (
        <button
          key={h.name}
          className={`choice${h.recommended ? ' primary-choice' : ''}${chronicle.safeHaven?.name === h.name ? ' is-chosen' : ''}`}
          onClick={() =>
            onApply({
              ...chronicle,
              safeHaven: { map: map.id, x: h.x, y: h.y, name: h.name },
              ...(chronicle.mapMarker ? {} : { mapMarker: { map: map.id, x: h.x, y: h.y }, currentLocation: h.name }),
            })
          }
        >
          <span className="choice-name">{h.name}{h.recommended ? ' (the book’s choice)' : ''}</span>
          {h.note && <span className="choice-blurb">{h.note}</span>}
        </button>
      ))}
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
  const [changing, setChanging] = useState(false);
  const home = chronicle.safeHaven;
  if (!home) return null;
  const hexes = hexesHome(chronicle, map);
  const atHome = hexes === 0 || chronicle.currentLocation === home.name;
  const canChange = (map.havens ?? []).length > 1;
  const go = () => onApply({ ...chronicle, mapMarker: { map: home.map, x: home.x, y: home.y }, currentLocation: home.name });
  // One slim line: where home is, and the ways back as words, not a panel.
  return (
    <div className="home-line">
      <p>
        <b>Home:</b> {home.name}
        {atHome ? <> · you are here</> : hexes !== null && <> · {hexes} {hexes === 1 ? 'hex' : 'hexes'} away</>}
        {!atHome && (
          <>
            {' · '}
            <button className="home-link" onClick={go} title="The way home needs no rolls">
              Just go home
            </button>{' '}
            <span className="home-aside">(no rolls)</span>
          </>
        )}
        {!atHome && onJourneyHome && hexes !== null && (
          <>
            {' · '}
            <button className="home-link" onClick={onJourneyHome}>
              Journey home
            </button>
          </>
        )}
        {canChange && (
          <>
            {' · '}
            <button className="home-link" aria-expanded={changing} onClick={() => setChanging((c) => !c)}>
              {changing ? 'Keep this home' : 'Change home…'}
            </button>
          </>
        )}
      </p>
      {changing && (
        <div className="home-change">
          <p className="make-hint">A company can move its base. Choosing a new home does not move you; it changes where you rest and where the way home leads.</p>
          <HavenChoices chronicle={chronicle} map={map} onApply={(next) => { setChanging(false); onApply(next); }} />
        </div>
      )}
    </div>
  );
}
