import { expect, test } from '@playwright/test';
import { createHero, openTab } from './helpers.ts';

// A landmark's fight is started from Places, and both tabs point the way:
// Battle says one is waiting, Places says one is under way.
const PACK = JSON.stringify({
  format: 'wayfarer-export',
  schemaVersion: 16,
  landmarks: [
    {
      id: 'invented-bridge',
      name: 'The Invented Bridge',
      landDanger: 'border',
      rumour: 'A bridge, and something under it.',
      startLocation: 'span',
      locations: [{ id: 'span', name: 'The Span', arrival: 'Planks over dark water.', exits: [] }],
      adversaries: [
        {
          id: 'troll-ish',
          name: 'Invented Bridge-thing',
          attributeLevel: 3,
          endurance: 8,
          might: 1,
          hate: 2,
          parry: 0,
          armour: 1,
          attacks: [{ name: 'Grab', rating: 2, damage: 3, injury: 12, special: '' }],
          fellAbilities: '',
        },
      ],
      situations: [
        {
          id: 'ambush',
          title: 'Under the bridge',
          trigger: { kind: 'arrive', location: 'span' },
          steps: [
            { type: 'narrate', text: 'Something climbs up out of the water.' },
            { type: 'combat', name: 'At the bridge', foes: [{ adversary: 'troll-ish', count: 1 }] },
            { type: 'narrate', text: 'The water goes still.' },
          ],
        },
      ],
    },
  ],
});

test('a landmark fight: waiting in Battle, begun from Places, under way back in Places', async ({ page }) => {
  await createHero(page, 'Idis');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await page.getByRole('button', { name: 'Go to The Invented Bridge' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Wandering off to Battle before pressing To arms! points back to Places.
  await openTab(page, 'Combat');
  await expect(page.getByText(/A fight is waiting in/)).toBeVisible();
  await page.getByRole('button', { name: 'Go to Places' }).click();

  await expect(page.getByText(/starts the fight and takes you to the Battle tab/)).toBeVisible();
  await page.getByRole('button', { name: 'To arms!' }).click();
  await expect(page.getByText('Invented Bridge-thing').first()).toBeVisible();

  // Back in Places, the story goes on, and the way back to the fight is there.
  await openTab(page, 'Places');
  await expect(page.getByText(/At the bridge.*is under way/)).toBeVisible();
  await page.getByRole('button', { name: 'Go to the battle' }).click();
  await expect(page.getByText('Invented Bridge-thing').first()).toBeVisible();
});
