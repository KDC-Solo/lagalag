import { expect, test } from '@playwright/test';
import { createHero, openTab } from './helpers.ts';

// A landmark's fight is started from Places, and both tabs point the way:
// Battle says one is waiting, Places says one is under way.
const PACK = JSON.stringify({
  format: 'lagalag',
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
            {
              type: 'council',
              prompt: 'Talk the thing down while you fight.',
              resistance: 9,
              skills: ['Persuade'],
              attempts: 0,
              success: [{ type: 'narrate', text: 'It slinks away.' }],
              failure: [],
            },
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
  // The world band names the phase on every page, and points the same way.
  await expect(page.locator('.world-phase')).toContainText('Adventuring Phase · Exploring The Invented Bridge');
  await page.locator('.fight-banner').getByRole('button', { name: 'Go to Places' }).click();

  await expect(page.getByText(/starts the fight and takes you to the Battle tab/)).toBeVisible();
  // As in the book, the lines usually meet after one volley of arrows (core p.94).
  await expect(page.getByLabel('Opening volleys')).toHaveValue('1');
  await page.getByRole('button', { name: 'To arms!' }).click();
  await expect(page.getByText('Invented Bridge-thing').first()).toBeVisible();
  await expect(page.locator('.world-phase')).toContainText('In a fight');
  await expect(page.getByText(/an opening volley/)).toBeVisible();

  // Back in Places, the story goes on, and the way back to the fight is there.
  await openTab(page, 'Places');
  await expect(page.getByText(/At the bridge.*is under way/)).toBeVisible();
  await page.getByRole('button', { name: 'Go to the battle' }).click();
  await expect(page.getByText('Invented Bridge-thing').first()).toBeVisible();
});

test('a scene tied to a fight never traps the player once the fight is lost', async ({ page }) => {
  await createHero(page, 'Idis');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await page.getByRole('button', { name: 'Go to The Invented Bridge' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'To arms!' }).click();

  // The fight goes badly and is ended by hand.
  await page.getByText('End the fight another way').click();
  await page.getByLabel('How did it end?').fill('the Company has fallen');
  await page.locator('.battle').getByRole('button', { name: /^End/ }).click();

  // The end of the fight leads back to the place it broke out in.
  await page.getByRole('button', { name: 'Back to The Invented Bridge' }).click();
  // Back in Places, the talking scene says the fight is over and can be let go.
  await expect(page.locator('.places-head')).toBeVisible();
  await expect(page.getByText(/is over: the Company has fallen/)).toBeVisible();
  await expect(page.getByText(/ask it/)).toBeVisible();
  await page.getByRole('button', { name: 'Let the moment pass' }).click();
  await expect(page.getByText('Talk the thing down')).toHaveCount(0);
  await expect(page.getByText('The water goes still.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Make camp here/ })).toBeVisible();
});

test('an endless council can always be given up', async ({ page }) => {
  await createHero(page, 'Idis');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await page.getByRole('button', { name: 'Go to The Invented Bridge' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'To arms!' }).click();
  await openTab(page, 'Places');
  await page.getByRole('button', { name: /Stop trying/ }).click();
  await expect(page.getByText('The water goes still.')).toBeVisible();
});

test("a foe shows its bestiary picture on its card, whole on a tap", async ({ page }) => {
  // A tiny invented picture; a real one comes from the player's own book.
  const dot = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const pack = JSON.parse(PACK);
  pack.landmarks[0].adversaries[0].picture = 'invented-art';
  pack.maps = [{ id: 'invented-art', name: 'Things under bridges', image: dot, width: 1, height: 1 }];
  await createHero(page, 'Idis');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) });
  await page.getByRole('button', { name: 'Go to The Invented Bridge' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  // Set to none, the fight starts hand to hand.
  await page.getByLabel('Opening volleys').fill('0');
  await page.getByRole('button', { name: 'To arms!' }).click();
  await expect(page.getByText(/Round 1\./)).toBeVisible();

  const card = page.locator('.combatant.foe-side').first();
  await expect(card.locator('.book-picture summary img')).toBeVisible();
  await card.getByLabel(/Picture of Invented Bridge-thing/).click();
  await expect(card.getByRole('img', { name: 'Invented Bridge-thing: Things under bridges' })).toBeVisible();
});
