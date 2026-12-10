import { describe, expect, it } from 'vitest';
import { beginCampaign, campaignBeginsProse, campaignTitle } from './campaign.ts';
import { createChronicle } from './chronicle.ts';
import { createQuickStartHero } from './hero.ts';
import { addHero } from './company.ts';
import type { Patron } from './patron.ts';
import type { WorldMap } from './worldMap.ts';

// Invented places and people only.
const map: WorldMap = {
  id: 'm1',
  name: 'An invented vale',
  image: 'data:image/png;base64,',
  width: 100,
  height: 100,
  havens: [
    { name: 'Lampwick', x: 10, y: 20, recommended: true },
    { name: 'Far Hollow', x: 70, y: 40 },
  ],
};
const patron = { id: 'p1', name: 'Old Merrow', favouredCallings: [] } as unknown as Patron;

describe('a campaign set up as the player asks', () => {
  it('is named, or reads as "Your campaign" when not', () => {
    expect(campaignTitle(createChronicle())).toBe('Your campaign');
    expect(campaignTitle(beginCampaign(createChronicle(), { name: '  The Long Dark  ' }))).toBe('The Long Dark');
    expect(beginCampaign(createChronicle(), { name: '   ' }).name).toBeUndefined();
  });

  it('begins at the chosen haven, which becomes home, and with the chosen patron', () => {
    const c = beginCampaign(createChronicle(), { name: 'Lamps', haven: { map, name: 'Far Hollow' }, patron });
    expect(c.safeHaven).toEqual({ map: 'm1', x: 70, y: 40, name: 'Far Hollow' });
    expect(c.mapMarker).toEqual({ map: 'm1', x: 70, y: 40 });
    expect(c.currentLocation).toBe('Far Hollow');
    expect(c.patron).toMatchObject({ patronId: 'p1', patronName: 'Old Merrow', quest: null, done: [] });
  });

  it('leaves home and patron to play when not chosen, or when the haven is not on the map', () => {
    const c = beginCampaign(createChronicle(), { name: '', haven: { map, name: 'Nowhere' } });
    expect(c.safeHaven).toBeUndefined();
    expect(c.mapMarker).toBeUndefined();
    expect(c.patron).toBeUndefined();
  });

  it('says in one line how it began', () => {
    const base = addHero(createChronicle(), createQuickStartHero('Wren'));
    const c = beginCampaign(base, { name: 'Lamps', haven: { map, name: 'Lampwick' }, patron });
    expect(campaignBeginsProse(c)).toBe('A new campaign begins: Lamps. Wren sets out from Lampwick. Old Merrow is the company\'s patron.');
    expect(campaignBeginsProse(createChronicle())).toBe('A new campaign begins.');
  });
});
