import type { Picture } from '../engine/portrait.ts';
import { useObjectUrl } from './WorldMapView.tsx';

/**
 * A picture from the player's own book (a foe's kind, a hero's folk) or the
 * player's own portrait of a hero: a strip across the top of its card, shown
 * whole on a tap.
 */
export function BookPicture({ picture, name, className = '' }: { picture: Picture; name: string; className?: string }) {
  const src = useObjectUrl(picture.image);
  if (!src) return null;
  return (
    <details className={`book-picture ${className}`.trim()}>
      <summary aria-label={`Picture of ${name}: show it whole`}>
        <img src={src} alt="" />
      </summary>
      <img src={src} alt={`${name}: ${picture.name}`} />
    </details>
  );
}
