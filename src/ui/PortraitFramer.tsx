import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Portrait, PortraitCrop } from '../engine/types.ts';
import { MAX_ZOOM, clampCrop, cropPlacement, cropZoom, defaultCrop, dragCrop, zoomCrop } from '../engine/portrait.ts';
import { PortraitError, loadImage, readPortraitSource, renderPortrait, turnQuarter } from './portraitImage.ts';

/**
 * Choosing and framing a hero's portrait, for the sheet and for creation:
 * `pick()` opens the file chooser, and a chosen picture opens the framing
 * tool; `adjust(portrait)` opens it again on the picture already chosen.
 * Render `elements` somewhere (the hidden file input and, while framing,
 * the dialog, which is portalled to <body>).
 */
export function usePortraitPicker(onPortrait: (portrait: Portrait) => void): {
  pick: () => void;
  adjust: (portrait: Portrait) => void;
  error: string;
  elements: ReactNode;
} {
  const input = useRef<HTMLInputElement>(null);
  const [framing, setFraming] = useState<{ source: string; crop?: PortraitCrop } | null>(null);
  const [error, setError] = useState('');

  const elements = (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="Portrait picture"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setError('');
          readPortraitSource(file).then(
            (source) => setFraming({ source }),
            (err: unknown) => setError(err instanceof PortraitError ? err.message : 'That picture could not be used.'),
          );
        }}
      />
      {framing && (
        <PortraitFramer
          source={framing.source}
          initialCrop={framing.crop}
          onDone={(p) => {
            setFraming(null);
            onPortrait(p);
          }}
          onCancel={() => setFraming(null)}
        />
      )}
    </>
  );
  return {
    pick: () => input.current?.click(),
    adjust: (p) => {
      setError('');
      setFraming({ source: p.source, crop: p.crop });
    },
    error,
    elements,
  };
}

/** A square box showing exactly the crop: the framing tool's previews. */
function CropBox({ src, crop, w, h, className }: { src: string; crop: PortraitCrop; w: number; h: number; className: string }) {
  return (
    <div className={className}>
      <img src={src} alt="" draggable={false} style={cropPlacement(crop, w, h) as CSSProperties} />
    </div>
  );
}

/**
 * The framing tool: the picture under a square frame, dragged to move it
 * and zoomed (slider, pinch or mouse wheel) to fit; what falls outside the
 * frame is dimmed, and a circle inside it marks the face on the hero's tab.
 * Previews show the sheet's frame and the tab's face as they will be.
 */
export function PortraitFramer({
  source,
  initialCrop,
  onDone,
  onCancel,
}: {
  source: string;
  initialCrop?: PortraitCrop;
  onDone: (portrait: Portrait) => void;
  onCancel: () => void;
}) {
  const [src, setSrc] = useState(source);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<PortraitCrop | null>(initialCrop ?? null);
  const [failed, setFailed] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const cancel = useRef(onCancel);
  cancel.current = onCancel;

  useEffect(() => {
    let live = true;
    setImg(null);
    loadImage(src).then(
      (loaded) => {
        if (!live) return;
        setImg(loaded);
        const w = loaded.naturalWidth;
        const h = loaded.naturalHeight;
        setCrop((c) => (c ? clampCrop(c, w, h) : defaultCrop(w, h)));
      },
      () => live && setFailed('That picture could not be read.'),
    );
    return () => {
      live = false;
    };
  }, [src]);

  const w = img?.naturalWidth ?? 1;
  const h = img?.naturalHeight ?? 1;
  const frameSize = () => frame.current?.getBoundingClientRect().width || 1;
  const zoomBy = (factor: number) => setCrop((c) => (c ? zoomCrop(c, cropZoom(c, w, h) * factor, w, h) : c));

  useEffect(() => {
    stage.current?.focus({ preventScroll: true });
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') cancel.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // The wheel zooms; a passive React listener could not stop the page scrolling.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const ps = pointers.current;
    const was = ps.get(e.pointerId);
    if (!was) return;
    const others = [...ps.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const now = { x: e.clientX, y: e.clientY };
    if (others.length === 0) {
      const size = frameSize();
      setCrop((c) => (c ? dragCrop(c, now.x - was.x, now.y - was.y, size, w, h) : c));
    } else {
      // Two fingers: the change in their distance is the zoom.
      const o = others[0];
      const before = Math.hypot(was.x - o.x, was.y - o.y);
      const after = Math.hypot(now.x - o.x, now.y - o.y);
      if (before > 0) zoomBy(after / before);
    }
    ps.set(e.pointerId, now);
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = frameSize() / 20;
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      const size = frameSize();
      setCrop((c) => (c ? dragCrop(c, dx, dy, size, w, h) : c));
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomBy(1.1);
    } else if (e.key === '-') {
      e.preventDefault();
      zoomBy(1 / 1.1);
    }
  }

  function turn() {
    if (!img) return;
    setCrop(null);
    setSrc(turnQuarter(img));
  }

  const ready = img && crop;

  return createPortal(
    <>
      <div className="note-backdrop framer-backdrop" aria-hidden="true" />
      <div className="framer" role="dialog" aria-modal="true" aria-label="Frame the portrait">
        <p className="note-title">Frame the portrait</p>
        <p className="note-aside">
          Drag the picture to move it, and zoom until the face sits well in the square. The square is what the sheet
          shows; the circle is the face on the hero's tab.
        </p>
        {failed && <p role="alert">{failed}</p>}
        <div className="framer-body">
          <div
            ref={stage}
            className="framer-stage"
            tabIndex={0}
            aria-label="The picture: drag it, or use the arrow keys, to move it; + and − zoom"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
          >
            <div ref={frame} className="framer-frame">
              {ready && <img src={src} alt="" draggable={false} style={cropPlacement(crop, w, h) as CSSProperties} />}
              <div className="framer-guide" aria-hidden="true" />
            </div>
          </div>
          <div className="framer-side">
            <label className="framer-zoom">
              <span className="label-caps">Zoom</span>
              <input
                type="range"
                min={1}
                max={MAX_ZOOM}
                step={0.01}
                value={crop ? cropZoom(crop, w, h) : 1}
                disabled={!ready}
                aria-label="Zoom"
                onChange={(e) => {
                  const z = Number(e.target.value);
                  setCrop((c) => (c ? zoomCrop(c, z, w, h) : c));
                }}
              />
            </label>
            {ready && (
              <div className="framer-previews">
                <figure>
                  <CropBox src={src} crop={crop} w={w} h={h} className="framer-preview is-sheet" />
                  <figcaption>On the sheet</figcaption>
                </figure>
                <figure>
                  <CropBox src={src} crop={crop} w={w} h={h} className="framer-preview is-face" />
                  <figcaption>On the tab</figcaption>
                </figure>
              </div>
            )}
            <button className="ghost" onClick={turn} disabled={!ready}>
              Turn a quarter ↻
            </button>
          </div>
        </div>
        <div className="toolbar">
          <button
            className="primary"
            disabled={!ready}
            onClick={() => ready && onDone({ image: renderPortrait(img, crop), source: src, crop })}
          >
            Use this framing
          </button>
          <button className="ghost" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
