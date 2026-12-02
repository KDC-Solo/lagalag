// The player's text size. Everything in the app is sized in rem from the
// root, so scaling the root font-size scales the whole interface and the
// layout reflows around it. Stored per browser like the theme.

const KEY = 'wayfarer.textScale';

export const TEXT_SCALES = [0.875, 1, 1.125, 1.25, 1.4] as const;

export function readTextScale(): number {
  const raw = Number(localStorage.getItem(KEY));
  return (TEXT_SCALES as readonly number[]).includes(raw) ? raw : 1;
}

export function applyTextScale(scale: number): void {
  document.documentElement.style.fontSize = `${scale * 100}%`;
}

export function saveTextScale(scale: number): void {
  localStorage.setItem(KEY, String(scale));
  applyTextScale(scale);
}

/** The next size up (+1) or down (-1), stopping at the ends. */
export function stepTextScale(current: number, direction: 1 | -1): number {
  const i = (TEXT_SCALES as readonly number[]).indexOf(current);
  const at = i === -1 ? 1 : i;
  return TEXT_SCALES[Math.min(TEXT_SCALES.length - 1, Math.max(0, at + direction))];
}
