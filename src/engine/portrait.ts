import type { Hero, Portrait, PortraitCrop } from './types.ts';
import { IMAGE_URL } from './worldMap.ts';

/** A picture to show for someone: a name for it and an embedded image. */
export interface Picture {
  name: string;
  image: string;
}

/**
 * The picture shown for a hero: the player's own portrait when there is one,
 * else the picture of their folk (their culture's, from the player's book).
 */
export function heroPicture(hero: Hero, folk?: Picture): Picture | undefined {
  const portrait = heroPortrait(hero);
  return portrait ? { name: 'portrait', image: portrait.image } : folk;
}

/**
 * The hero's portrait, if they carry a sound one. Everything that shows a
 * portrait reads it through here, so a stored portrait of the wrong shape
 * (a bare picture, as the first portraits were saved, or a damaged one)
 * counts as none rather than breaking the page; the player adds it again.
 */
export function heroPortrait(hero: Hero): Portrait | undefined {
  return isPortrait(hero.portrait) ? hero.portrait : undefined;
}

/** Is this a portrait a hero may carry: both images embedded, the crop inside the picture? */
export function isPortrait(value: unknown): value is Portrait {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  const c = p.crop as Record<string, unknown> | undefined;
  const frac = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;
  return (
    typeof p.image === 'string' && IMAGE_URL.test(p.image) &&
    typeof p.source === 'string' && IMAGE_URL.test(p.source) &&
    typeof c === 'object' && c !== null && frac(c.x) && frac(c.y) && frac(c.size) && (c.size as number) > 0
  );
}

// ── Framing ──────────────────────────────────────────────────────────
// Pure arithmetic for the framing tool, so it can be tested without a
// browser. `w` and `h` are the picture's size in pixels.

/** How far the framing tool lets the player zoom in. */
export const MAX_ZOOM = 8;

/** The largest square that fits: its side as a fraction of the width. */
export function fullSize(w: number, h: number): number {
  return Math.min(w, h) / w;
}

/** How far in a crop is zoomed: 1 is the largest square that fits. */
export function cropZoom(crop: PortraitCrop, w: number, h: number): number {
  return fullSize(w, h) / crop.size;
}

/** Keeps a crop inside the picture, and its zoom between 1 and MAX_ZOOM. */
export function clampCrop(crop: PortraitCrop, w: number, h: number): PortraitCrop {
  const full = fullSize(w, h);
  const size = Math.min(full, Math.max(full / MAX_ZOOM, crop.size));
  const maxX = 1 - size;
  const maxY = 1 - (size * w) / h;
  return {
    x: Math.min(Math.max(0, crop.x), Math.max(0, maxX)),
    y: Math.min(Math.max(0, crop.y), Math.max(0, maxY)),
    size,
  };
}

/**
 * Where a new picture is first framed: the largest square, centred across,
 * and a quarter of the way down a tall picture, since a face is usually
 * nearer the top than the middle.
 */
export function defaultCrop(w: number, h: number): PortraitCrop {
  const size = fullSize(w, h);
  return clampCrop({ x: (1 - size) / 2, y: (1 - (size * w) / h) / 4, size }, w, h);
}

/** Zooms to `zoom`, keeping the middle of the frame where it was. */
export function zoomCrop(crop: PortraitCrop, zoom: number, w: number, h: number): PortraitCrop {
  const size = fullSize(w, h) / zoom;
  const cx = crop.x + crop.size / 2;
  const cy = crop.y + (crop.size * w) / h / 2;
  return clampCrop({ x: cx - size / 2, y: cy - (size * w) / h / 2, size }, w, h);
}

/**
 * Moves the picture under the frame by (dx, dy) screen pixels, the frame
 * being `frame` pixels across: dragging the picture right shows more of its
 * left, so the crop moves the other way.
 */
export function dragCrop(crop: PortraitCrop, dx: number, dy: number, frame: number, w: number, h: number): PortraitCrop {
  const perPixel = crop.size / frame; // fraction of the width per screen pixel
  return clampCrop({ ...crop, x: crop.x - dx * perPixel, y: crop.y - (dy * perPixel * w) / h }, w, h);
}

/**
 * How to place the whole picture inside a square box so the box shows
 * exactly the crop: percentages of the box, so a box of any size (the
 * framing tool, the previews) shows the same thing.
 */
export function cropPlacement(crop: PortraitCrop, w: number, h: number): { left: string; top: string; width: string; height: string } {
  const pct = (n: number) => `${(n * 100).toFixed(4)}%`;
  return {
    left: pct(-crop.x / crop.size),
    top: pct(-(crop.y * h) / w / crop.size),
    width: pct(1 / crop.size),
    height: pct(h / w / crop.size),
  };
}
