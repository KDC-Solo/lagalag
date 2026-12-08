import type { Hero } from './types.ts';
import { IMAGE_URL } from './worldMap.ts';

/** A picture to show for someone: a name for it and an embedded image. */
export interface Picture {
  name: string;
  image: string;
}

/** Is this an embedded picture a hero may carry as their portrait? */
export function isPortrait(value: string): boolean {
  return IMAGE_URL.test(value);
}

/**
 * The picture shown for a hero: the player's own portrait when there is one,
 * else the picture of their folk (their culture's, from the player's book).
 */
export function heroPicture(hero: Hero, folk?: Picture): Picture | undefined {
  return hero.portrait ? { name: 'portrait', image: hero.portrait } : folk;
}
