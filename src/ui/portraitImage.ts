import type { PortraitCrop } from '../engine/types.ts';

/**
 * The image work behind a portrait (the arithmetic is engine/portrait.ts).
 * A photo straight off a phone is several megabytes; the hero is stored
 * with the chronicle and written into every backup, so the picture as
 * chosen is kept at SOURCE_MAX pixels on its longer side, and the framed
 * square that is shown at PORTRAIT_SIDE.
 */
export const SOURCE_MAX = 1200;
export const PORTRAIT_SIDE = 600;

export class PortraitError extends Error {}

// JPEG has no transparency: a cut-out portrait sits on parchment, not black.
const PARCHMENT = '#efe6d2';

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PortraitError('This browser cannot resize pictures.');
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(0, 0, width, height);
  return [canvas, ctx];
}

/** Reads a chosen file as a picture to frame: decoded by the browser (so any
 * format it can show will do), scaled down, kept as a JPEG data: URL. */
export async function readPortraitSource(file: File): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) throw new PortraitError(`${file.name} is not a picture.`);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PortraitError(`${file.name} could not be read as a picture.`);
  }
  const scale = Math.min(1, SOURCE_MAX / Math.max(bitmap.width, bitmap.height));
  const [canvas, ctx] = canvasOf(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new PortraitError('That picture could not be read.'));
    img.src = dataUrl;
  });
}

/** The picture turned a quarter clockwise, for a scan or photo lying on its side. */
export function turnQuarter(img: HTMLImageElement): string {
  const [canvas, ctx] = canvasOf(img.naturalHeight, img.naturalWidth);
  ctx.translate(canvas.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.9);
}

/** The framed square, cut from the picture and saved as what is shown. */
export function renderPortrait(img: HTMLImageElement, crop: PortraitCrop): string {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const side = crop.size * w;
  const out = Math.min(PORTRAIT_SIDE, Math.max(1, Math.round(side)));
  const [canvas, ctx] = canvasOf(out, out);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, crop.x * w, crop.y * h, side, side, 0, 0, out, out);
  return canvas.toDataURL('image/jpeg', 0.88);
}
