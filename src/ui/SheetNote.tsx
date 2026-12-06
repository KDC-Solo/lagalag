import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * The card a tapped number opens on the sheet: what it means right now,
 * and, for what changes in play, the means to change it. It opens under
 * the number on a wide screen and rises from the bottom on a phone, so
 * the sheet itself carries numbers rather than paragraphs (the player
 * asked for less text and fewer controls on the page).
 *
 * Rendered into <body>: the sheet's containers use container queries,
 * and layout containment would trap a fixed-position card inside them.
 */
export function SheetNote({
  anchor,
  title,
  children,
  onClose,
}: {
  anchor: HTMLElement;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [narrow] = useState(() => window.matchMedia('(max-width: 40rem)').matches);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const place = useCallback(() => {
    if (narrow || !card.current) return;
    const r = anchor.getBoundingClientRect();
    const w = card.current.offsetWidth;
    const room = document.documentElement.clientWidth;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), room - w - 8);
    setPos({ top: r.bottom + window.scrollY + 8, left: left + window.scrollX });
  }, [anchor, narrow]);

  useLayoutEffect(place, [place]);

  useEffect(() => {
    card.current?.focus({ preventScroll: true });
    const done = () => {
      close.current();
      anchor.focus({ preventScroll: true });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') done();
    };
    // A tap anywhere else closes it; a tap on its own number is the
    // number's to handle (it toggles).
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (card.current?.contains(t) || anchor.contains(t)) return;
      close.current();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', place);
    // A sheet inside its own scrolling column (beside hero creation)
    // moves under the card without the window scrolling.
    document.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('scroll', place, true);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('resize', place);
    };
  }, [anchor, place]);

  return createPortal(
    <>
      {narrow && <div className="note-backdrop" aria-hidden="true" />}
      <div
        ref={card}
        className={narrow ? 'note-card is-sheet' : 'note-card is-pop'}
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        style={narrow ? undefined : pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden' }}
      >
        <p className="note-title">{title}</p>
        {children}
        <button
          className="ghost note-done"
          onClick={() => {
            onClose();
            anchor.focus({ preventScroll: true });
          }}
        >
          Done
        </button>
      </div>
    </>,
    document.body,
  );
}

/** One number the card can change: − value +. Each press is a logged play
 * event. Without onDelta (a hero still being made) it only shows the number. */
export function NoteStepper({ label, value, onDelta }: { label: string; value: number; onDelta?: (delta: number) => void }) {
  return (
    <div className="note-stepper">
      <span>{label}</span>
      {onDelta && (
        <button className="step" onClick={() => onDelta(-1)} aria-label={`Decrease ${label}`}>
          −
        </button>
      )}
      <b aria-live="polite">{value}</b>
      {onDelta && (
        <button className="step" onClick={() => onDelta(1)} aria-label={`Increase ${label}`}>
          +
        </button>
      )}
    </div>
  );
}
