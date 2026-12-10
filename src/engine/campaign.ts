import type { Chronicle } from './types.ts';
import { choosePatron, type Patron } from './patron.ts';
import type { WorldMap } from './worldMap.ts';

/**
 * A campaign's setup (audit of 85668c8, P1-08): its name, and where it
 * begins. Lagalag keeps one campaign on a device at a time (one database,
 * one chronicle: persistence.ts), so "a new campaign" replaces the one
 * there; a backup is how an old one is kept.
 */

/** What a campaign is called on screen: its name, or a plain stand-in. */
export function campaignTitle(chronicle: Pick<Chronicle, 'name'>): string {
  return chronicle.name?.trim() || 'Your campaign';
}

export interface CampaignStart {
  name: string;
  /** The safe haven to begin at (core p.53), from the world map's havens. */
  haven?: { map: WorldMap; name: string } | null;
  /** The patron the company serves from the start (core p.52). */
  patron?: Patron | null;
}

/**
 * A fresh chronicle set up as the player asked: named, at home in the
 * chosen haven (the company begins there), serving the chosen patron.
 * Anything not chosen is left for play to settle, as before.
 */
export function beginCampaign(base: Chronicle, start: CampaignStart): Chronicle {
  let next: Chronicle = { ...base, name: start.name.trim() || undefined };
  const haven = start.haven && (start.haven.map.havens ?? []).find((h) => h.name === start.haven!.name);
  if (start.haven && haven) {
    const map = start.haven.map.id;
    next = {
      ...next,
      safeHaven: { map, x: haven.x, y: haven.y, name: haven.name },
      mapMarker: { map, x: haven.x, y: haven.y },
      currentLocation: haven.name,
    };
  }
  if (start.patron) next = { ...next, patron: choosePatron(null, start.patron) };
  return next;
}

/** One line saying how a campaign began, for the chronicle. */
export function campaignBeginsProse(chronicle: Chronicle): string {
  const parts = [`A new campaign begins${chronicle.name ? `: ${chronicle.name}` : ''}.`];
  if (chronicle.company.length) {
    const names = chronicle.company.map((h) => h.name).join(' and ');
    parts.push(`${names} set${chronicle.company.length === 1 ? 's' : ''} out${chronicle.safeHaven ? ` from ${chronicle.safeHaven.name}` : ''}.`);
  } else if (chronicle.safeHaven) {
    parts.push(`It begins in ${chronicle.safeHaven.name}.`);
  }
  if (chronicle.patron) parts.push(`${chronicle.patron.patronName} is the company's patron.`);
  return parts.join(' ');
}
