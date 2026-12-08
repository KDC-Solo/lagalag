/**
 * Turns a picture the player chose into a portrait to keep: decoded by the
 * browser (so any format it can show will do), scaled so its longer side is
 * at most PORTRAIT_MAX pixels, and saved as a JPEG data: URL. A photo straight
 * off a phone is several megabytes; the hero is stored with the chronicle and
 * written into every backup, so it is kept to a few tens of kilobytes.
 */
export const PORTRAIT_MAX = 720;

export class PortraitError extends Error {}

export async function readPortrait(file: File): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new PortraitError(`${file.name} is not a picture.`);
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PortraitError(`${file.name} could not be read as a picture.`);
  }
  const scale = Math.min(1, PORTRAIT_MAX / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PortraitError('This browser cannot resize pictures.');
  // JPEG has no transparency: a cut-out portrait sits on parchment, not black.
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}
