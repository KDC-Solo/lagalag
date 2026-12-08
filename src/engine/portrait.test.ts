import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, clampCrop, cropPlacement, cropZoom, defaultCrop, dragCrop, fullSize, zoomCrop } from './portrait.ts';

// A landscape picture 2000×1000 and a tall one 1000×2000.
const WIDE = [2000, 1000] as const;
const TALL = [1000, 2000] as const;
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe('framing a portrait', () => {
  it('starts on the largest square: centred across a wide picture, a quarter down a tall one', () => {
    const wide = defaultCrop(...WIDE);
    close(wide.size, 0.5);
    close(wide.x, 0.25);
    close(wide.y, 0);
    const tall = defaultCrop(...TALL);
    close(tall.size, 1);
    close(tall.x, 0);
    close(tall.y, 0.125); // half the height is spare; a quarter of it is above
    expect(cropZoom(tall, ...TALL)).toBe(1);
  });

  it('never leaves the picture, and zooms between 1 and the most allowed', () => {
    const [w, h] = WIDE;
    expect(clampCrop({ x: -1, y: 5, size: 3 }, w, h)).toEqual({ x: 0, y: 0, size: fullSize(w, h) });
    const tiny = clampCrop({ x: 0.99, y: 0.99, size: 0.0001 }, w, h);
    close(cropZoom(tiny, w, h), MAX_ZOOM);
    close(tiny.x + tiny.size, 1);
    close(tiny.y + (tiny.size * w) / h, 1);
  });

  it('zooms about the middle of the frame', () => {
    const [w, h] = TALL;
    const start = defaultCrop(w, h);
    const z = zoomCrop(start, 2, w, h);
    close(cropZoom(z, w, h), 2);
    close(z.x + z.size / 2, start.x + start.size / 2);
    close(z.y + (z.size * w) / h / 2, start.y + (start.size * w) / h / 2);
  });

  it('moves the frame against the drag, a screen pixel at a time', () => {
    const [w, h] = TALL;
    const zoomed = zoomCrop(defaultCrop(w, h), 2, w, h); // a 500px square of a 1000px-wide picture
    // In a 250px frame one screen pixel is two picture pixels: dragging the
    // picture 50px right and 25px down shows 100px more of its left, 50px more above.
    const moved = dragCrop(zoomed, 50, 25, 250, w, h);
    close((zoomed.x - moved.x) * w, 100);
    close((zoomed.y - moved.y) * h, 50);
  });

  it('places the picture so a square box shows the crop, at any size', () => {
    const [w, h] = WIDE;
    expect(cropPlacement({ x: 0.25, y: 0, size: 0.5 }, w, h)).toEqual({ left: '-50.0000%', top: '0.0000%', width: '200.0000%', height: '100.0000%' });
    expect(cropPlacement({ x: 0, y: 0.5, size: 0.25 }, ...TALL)).toEqual({ left: '0.0000%', top: '-400.0000%', width: '400.0000%', height: '800.0000%' });
  });
});
