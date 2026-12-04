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
