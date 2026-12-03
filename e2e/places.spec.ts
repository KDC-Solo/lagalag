import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createHero, openTab } from './helpers.ts';

// A landmark run as the Loremaster, with the invented example pack — real
// landmarks come from the player's own books and never enter the repo.
const PACK = fileURLToPath(new URL('../examples/landmark-pack.example.json', import.meta.url));

test('a landmark reveals only what is earned, and remembers the visit', async ({ page }) => {
  await createHero(page, 'Idis');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles(PACK);

  // Before going, only what folk say.
  await expect(page.getByText('still turns at night')).toBeVisible();
  await page.getByRole('button', { name: 'Go to The Drowned Mill' }).click();

  // Arrival springs its situation; the player reads it beat by beat.
  await expect(page.getByText('She looks up as you come near')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // The scene, the person met, and something to try — but not the secret.
  await expect(page.locator('.visit-arrival')).toContainText('Grey timbers');
  await expect(page.locator('.person-card')).toContainText('Maud');
  await expect(page.getByRole('button', { name: /Maud might talk/ })).toBeVisible();
  await expect(page.getByText('Her husband went down')).toHaveCount(0);
  // The cellar stays closed until it's learned of.
  await expect(page.getByRole('button', { name: /flooded cellar/ })).toHaveCount(0);

  // Making camp brings on the night, with a Shadow test.
  await page.getByRole('button', { name: /Make camp here/ }).click();
  await expect(page.getByText('All night the wheel turns')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/Shadow \(Dread\)/)).toBeVisible();
  await page.locator('.roll-cta').click();
  // The dice stay in view, with no re-roll, until the player moves on.
  await expect(page.locator('.roll-result')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Roll again' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue' }).click();
  // Whatever the dice said, the night ends and the scene returns.
  const after = page.getByRole('button', { name: /Make camp here/ });
  const vision = page.getByRole('button', { name: 'Continue' });
  await expect(after.or(vision)).toBeVisible();

  // The visit survives a reload.
  await page.reload();
  await openTab(page, 'Places');
  await expect(page.locator('.places-head h2')).toContainText('The Mill-yard');
});

test('after each action, the page says what changed and marks what is new', async ({ page }) => {
  await createHero(page, 'Idis');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles(PACK);
  await page.getByRole('button', { name: 'Go to The Drowned Mill' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Meeting Maud is named, her card glows, and what she opens up is marked new.
  const changed = page.getByRole('status', { name: 'What changed' });
  await expect(changed).toContainText('You met Maud.');
  await expect(page.locator('.person-card.fresh')).toContainText('Maud');
  await expect(page.locator('.choice.fresh')).toContainText('Maud might talk');
  await page.screenshot({ path: 'e2e/screenshots/places-changed.png', fullPage: true });

  // The next action moves the marks on to whatever it changed.
  await page.getByRole('button', { name: /Make camp here/ }).click();
  await expect(page.locator('.person-card.fresh')).toHaveCount(0);
});
