import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Landmark, LandmarkVisit } from '../engine/landmark.ts';
import { clampPoint, type MapPoint, type WorldMap } from '../engine/worldMap.ts';

interface Props {
  map: WorldMap;
  landmarks: Landmark[];
  visits: LandmarkVisit[];
  /** Where the company is, if known. */
  here: MapPoint | null;
  /** What the "you are here" marker is called (the landmark's name, or nothing). */
  hereLabel?: string;
  /** Lets the player move the company's marker; absent while the place decides it (a visit). */
  onMove?: (point: MapPoint) => void;
  /** Drawn over the map in its own coordinates (0-1 on both axes), e.g. a journey's hexes. */
  overlay?: React.ReactNode;
  /** A tap on the map itself (not a pin), as fractions of the map. */
  onTap?: (point: { x: number; y: number }) => void;
  /** A tap on a landmark's pin. */
  onPin?: (landmarkId: string) => void;
  /** Opens centred here, if given, instead of on the company. */
  focusOn?: { x: number; y: number } | null;
}

const MAX_ZOOM = 8;

/**
 * The player's own map, to pan (drag) and zoom (pinch, wheel or the buttons),
 * with a pin for each landmark placed on it and a marker for the company.
 * Pins and marker keep their size at any zoom.
 */
export function WorldMapView({ map, landmarks, visits, here, hereLabel, onMove, overlay, onTap, onPin, focusOn }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const [moving, setMoving] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startX: number; startY: number; at: number; moved: boolean; pinch: number | null }>({
    startX: 0,
    startY: 0,
    at: 0,
    moved: false,
    pinch: null,
  });
  const src = useObjectUrl(map.image);
  const aspect = map.width / map.height;
  const baseH = width / aspect;
  const frameH = Math.min(baseH, typeof window === 'undefined' ? baseH : window.innerHeight * 0.7);

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Open on the company, close enough to see the land around them.
  const centred = useRef(false);
  useEffect(() => {
    if (!width || centred.current) return;
    centred.current = true;
    if (focusOn) setView(focus(focusOn, 2));
    else if (here) setView(focus(here, 3));
    else setView(fit({ s: 1, x: 0, y: 0 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  function fit(v: { s: number; x: number; y: number }) {
    const minS = Math.max(1, frameH / baseH);
    const s = Math.min(MAX_ZOOM, Math.max(minS, v.s));
    const x = Math.min(0, Math.max(width - width * s, v.x));
    const y = Math.min(0, Math.max(frameH - baseH * s, v.y));
    return { s, x, y };
  }
  function focus(p: { x: number; y: number }, s: number) {
    return fit({ s, x: width / 2 - p.x * width * s, y: frameH / 2 - p.y * baseH * s });
  }
  function zoomAt(cx: number, cy: number, factor: number) {
    setView((v) => {
      const s = Math.min(MAX_ZOOM, Math.max(1, v.s * factor));
      const k = s / v.s;
      return fit({ s, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k });
    });
  }
  function local(e: { clientX: number; clientY: number }) {
    const r = frame.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  const pins = useMemo(
    () =>
      landmarks
        .filter((l) => l.mapPosition?.map === map.id)
        .map((l) => ({ l, been: visits.some((v) => v.landmarkId === l.id) })),
    [landmarks, visits, map.id],
  );

  return (
    <div className="world-map-wrap">
      <div
        ref={frame}
        className={`world-map${moving ? ' moving' : ''}`}
        style={{ height: frameH || undefined }}
        onWheel={(e) => {
          const p = local(e);
          zoomAt(p.x, p.y, e.deltaY < 0 ? 1.2 : 1 / 1.2);
        }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, local(e));
          const g = gesture.current;
          if (pointers.current.size === 1) {
            Object.assign(g, { startX: e.clientX, startY: e.clientY, at: Date.now(), moved: false, pinch: null });
          } else if (pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            g.pinch = Math.hypot(a.x - b.x, a.y - b.y);
            g.moved = true;
          }
        }}
        onPointerMove={(e) => {
          const prev = pointers.current.get(e.pointerId);
          if (!prev) return;
          const now = local(e);
          pointers.current.set(e.pointerId, now);
          const g = gesture.current;
          if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 6) g.moved = true;
          if (pointers.current.size >= 2 && g.pinch) {
            const [a, b] = [...pointers.current.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / g.pinch);
            g.pinch = d;
          } else if (pointers.current.size === 1) {
            setView((v) => fit({ ...v, x: v.x + now.x - prev.x, y: v.y + now.y - prev.y }));
          }
        }}
        onPointerUp={(e) => {
          const g = gesture.current;
          const wasTap = pointers.current.size === 1 && !g.moved && Date.now() - g.at < 500;
          pointers.current.delete(e.pointerId);
          if (!wasTap) return;
          // The frame holds the pointer, so a pin tap is found by position.
          const pin = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.map-pin');
          if (pin && !moving) {
            setPicked((cur) => (cur === pin.dataset.id ? null : (pin.dataset.id ?? null)));
            if (onPin && pin.dataset.id) onPin(pin.dataset.id);
            return;
          }
          setPicked(null);
          if (!moving && onTap) {
            const p = local(e);
            onTap({ x: (p.x - view.x) / (width * view.s), y: (p.y - view.y) / (baseH * view.s) });
            return;
          }
          if (moving && onMove) {
            const p = local(e);
            onMove(clampPoint(map.id, (p.x - view.x) / (width * view.s), (p.y - view.y) / (baseH * view.s)));
            setMoving(false);
          }
        }}
        onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      >
        <div
          className="world-map-canvas"
          style={{
            width,
            height: baseH,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
            ['--unzoom' as string]: 1 / view.s,
          }}
        >
          {src && <img src={src} alt={map.name} draggable={false} />}
          {overlay && (
            <svg className="world-map-overlay" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
              {overlay}
            </svg>
          )}
          {pins.map(({ l, been }) => (
            <button
              key={l.id}
              type="button"
              className={`map-pin${been ? ' been' : ''}`}
              style={{ left: `${l.mapPosition!.x * 100}%`, top: `${l.mapPosition!.y * 100}%` }}
              aria-label={l.name}
              data-id={l.id}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setPicked(picked === l.id ? null : l.id);
              }}
            >
              <span className="map-pin-dot" />
              {picked === l.id && <span className="map-pin-label">{l.name}</span>}
            </button>
          ))}
          {here && here.map === map.id && (
            <div className="map-here" style={{ left: `${here.x * 100}%`, top: `${here.y * 100}%` }} aria-label="You are here">
              <span className="map-here-mark" />
              <span className="map-here-label">{hereLabel ? `You · ${hereLabel}` : 'You'}</span>
            </div>
          )}
        </div>
      </div>
      <div className="world-map-tools">
        <button type="button" className="ghost" aria-label="Zoom in" onClick={() => zoomAt(width / 2, frameH / 2, 1.5)}>
          +
        </button>
        <button type="button" className="ghost" aria-label="Zoom out" onClick={() => zoomAt(width / 2, frameH / 2, 1 / 1.5)}>
          −
        </button>
        {here && here.map === map.id && (
          <button type="button" className="ghost" onClick={() => setView(focus(here, Math.max(view.s, 3)))}>
            Find us
          </button>
        )}
        {onMove && (
          <button type="button" className={moving ? 'primary' : ''} onClick={() => setMoving(!moving)}>
            {moving ? 'Tap the map where you are… (cancel)' : here ? 'Move us' : 'Mark where we are'}
          </button>
        )}
      </div>
    </div>
  );
}

/** A big data: URL is slow to hand to <img> on every render; a blob URL is cheap. */
export function useObjectUrl(dataUrl: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    // Only ever an embedded picture: nothing else is fetched.
    if (!dataUrl.startsWith('data:')) {
      setUrl(null);
      return;
    }
    let live = true;
    let made: string | null = null;
    void fetch(dataUrl)
      .then((r) => r.blob())
      .then((b) => {
        if (!live) return;
        made = URL.createObjectURL(b);
        setUrl(made);
      })
      .catch(() => live && setUrl(dataUrl));
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [dataUrl]);
  return url;
}
