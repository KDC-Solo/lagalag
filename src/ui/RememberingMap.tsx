import { useEffect, useMemo, useState } from 'react';
import { hexAt, hexCorners, hexKey, landAt, perilousAt, sameHex, shortestPath, type Hex, type HexGrid, type Land } from '../engine/hexGrid.ts';
import { describeHex, hexMemory, LAND_WORDS, markedHexes, parseHexKey, setHexNote, setHexPin } from '../engine/hexMemory.ts';
import type { Landmark, LandmarkVisit } from '../engine/landmark.ts';
import type { Chronicle } from '../engine/types.ts';
import type { MapPoint, WorldMap } from '../engine/worldMap.ts';
import { WorldMapView } from './WorldMapView.tsx';

interface Props {
  map: WorldMap;
  chronicle: Chronicle;
  landmarks: Landmark[];
  visits: LandmarkVisit[];
  onMove: (point: MapPoint) => void;
  /** Saves a chronicle whose only change is the player's pins and notes. */
  onSave: (chronicle: Chronicle) => void;
}

/** What each land means on a journey, in a line (core p.110-111). */
const LAND_TEACH: Record<Land, string> = {
  border: 'Country with folk near and some watch kept. On a journey, events here go easier: the Feat die is rolled twice and the better kept.',
  wild: 'Empty country, far from help. On a journey, events here take one Feat die.',
  dark: 'Land where the Shadow holds sway. On a journey, events here go harder: two Feat dice, and the worse is kept.',
  impassable: 'Mountains or ground no company can walk. A journey goes around it.',
  sea: 'Water. A journey goes around it.',
  off: 'Beyond the edge of the map.',
};

function pts(g: HexGrid, h: Hex, aspect: number): string {
  return hexCorners(g, h, aspect).map((p) => `${p.x},${p.y}`).join(' ');
}

/**
 * The world map on Places, remembering the company's travels: hexes it has
 * been in are shaded, and a tap on any hex says what land it is and how far,
 * and lets the player pin it or write a note there.
 */
export function RememberingMap({ map, chronicle, landmarks, visits, onMove, onSave }: Props) {
  const grid = map.hexGrid;
  const aspect = map.width / map.height;
  const memory = hexMemory(chronicle, map.id);
  const [picked, setPicked] = useState<Hex | null>(null);
  const marker = chronicle.mapMarker?.map === map.id ? chronicle.mapMarker : null;
  const here = grid && marker ? hexAt(grid, marker.x, marker.y, aspect) : null;
  const marked = markedHexes(memory);

  const overlay = grid ? (
    <>
      {memory.been.map((k) => (
        <polygon key={`b${k}`} className="hex been" points={pts(grid, parseHexKey(k), aspect)} />
      ))}
      {marked.map((h) => (
        <polygon
          key={`m${hexKey(h)}`}
          className={`hex ${memory.pins.includes(hexKey(h)) ? 'pinned' : 'noted'}`}
          points={pts(grid, h, aspect)}
        />
      ))}
      {picked && <polygon className="hex picked" points={pts(grid, picked, aspect)} />}
    </>
  ) : null;

  return (
    <>
      <WorldMapView
        map={map}
        landmarks={landmarks}
        visits={visits}
        here={marker}
        onMove={onMove}
        overlay={overlay}
        onTap={grid ? (p) => setPicked((cur) => {
          const h = hexAt(grid, p.x, p.y, aspect);
          return h && cur && sameHex(h, cur) ? null : h;
        }) : undefined}
      />
      {grid && picked && (
        <HexCard
          key={hexKey(picked)}
          grid={grid}
          hex={picked}
          here={here}
          map={map}
          chronicle={chronicle}
          landmarks={landmarks}
          onSave={onSave}
          onClose={() => setPicked(null)}
        />
      )}
      {grid && marked.length > 0 && (
        <div className="hex-marks">
          <span className="hex-marks-label">Your marks</span>
          {marked.map((h) => {
            const note = memory.notes[hexKey(h)];
            const pinned = memory.pins.includes(hexKey(h));
            return (
              <button
                key={hexKey(h)}
                type="button"
                className={`hex-mark${picked && sameHex(picked, h) ? ' active' : ''}`}
                onClick={() => setPicked(h)}
              >
                {pinned && <span aria-label="Pinned">⚑ </span>}
                {describeHex(grid, h, landmarks, map.id, aspect)}
                {note && <span className="hex-mark-note"> · {note.split('\n')[0]}</span>}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

interface CardProps {
  grid: HexGrid;
  hex: Hex;
  here: Hex | null;
  map: WorldMap;
  chronicle: Chronicle;
  landmarks: Landmark[];
  onSave: (chronicle: Chronicle) => void;
  onClose: () => void;
}

function HexCard({ grid, hex, here, map, chronicle, landmarks, onSave, onClose }: CardProps) {
  const aspect = map.width / map.height;
  const key = hexKey(hex);
  const memory = hexMemory(chronicle, map.id);
  const saved = memory.notes[key] ?? '';
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(saved), [saved]);
  const pinned = memory.pins.includes(key);
  const been = memory.been.includes(key);
  const land = landAt(grid, hex);
  const area = perilousAt(grid, hex);
  const name = describeHex(grid, hex, landmarks, map.id, aspect);
  const distance = useMemo(() => {
    if (!here) return undefined;
    if (sameHex(here, hex)) return 0;
    return shortestPath(grid, here, hex)?.length ?? null;
  }, [grid, here, hex]);
  const changed = draft.trim() !== saved;

  return (
    <section className="hex-card" aria-label={`About ${name}`}>
      <header>
        <h4>{name.charAt(0).toUpperCase() + name.slice(1)}</h4>
        <button type="button" className="ghost" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </header>
      <p>
        <b>{LAND_WORDS[land].replace(/^a /, '').replace(/^./, (c) => c.toUpperCase())}.</b> {LAND_TEACH[land]}
      </p>
      {area && (
        <p>
          <b>{area.name}</b> is a perilous area: a journey that enters it stops there to face {area.rating} event
          {area.rating === 1 ? '' : 's'} before going on.
        </p>
      )}
      <p className="hex-card-facts">
        {distance === 0
          ? 'The company is here.'
          : distance === null
            ? 'There is no way there on foot.'
            : distance !== undefined
              ? `${distance} hex${distance === 1 ? '' : 'es'} from the company by the shortest way on foot, some ${distance * grid.mileage} miles.`
              : null}{' '}
        {distance !== 0 && (been ? 'The company has been here.' : 'The company has not been here.')}
      </p>
      <div className="hex-card-actions">
        <button type="button" className={pinned ? '' : 'primary'} onClick={() => onSave(setHexPin(chronicle, map.id, hex, !pinned))}>
          {pinned ? 'Take the pin out' : '⚑ Pin this hex'}
        </button>
      </div>
      <label className="hex-card-note">
        <span>Your note</span>
        <textarea
          rows={3}
          value={draft}
          placeholder="What you found, who you met, what to come back for…"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => changed && onSave(setHexNote(chronicle, map.id, hex, draft))}
        />
      </label>
      {changed && (
        <button type="button" onClick={() => onSave(setHexNote(chronicle, map.id, hex, draft))}>
          Keep this note
        </button>
      )}
    </section>
  );
}
