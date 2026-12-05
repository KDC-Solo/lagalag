import type { FoeTactics } from '../engine/foeTactics.ts';

const FOE_TACTICS_KEY = 'lagalag.foeTactics';

/** The difficulty the player last chose, for the next fight. */
export function preferredFoeTactics(): FoeTactics {
  const v = typeof localStorage === 'undefined' ? null : localStorage.getItem(FOE_TACTICS_KEY);
  return v === 'gentle' || v === 'merciless' || v === 'book' ? v : 'book';
}

export function savePreferredFoeTactics(t: FoeTactics) {
  localStorage.setItem(FOE_TACTICS_KEY, t);
}
