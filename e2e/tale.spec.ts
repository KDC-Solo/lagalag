import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createHero, importFile, openTab } from './helpers.ts';

// A tale told a chapter at a time, with the invented examples: the real
// tales are written from the player's own books and never enter the repo.
const LANDMARKS = fileURLToPath(new URL('../examples/landmark-pack.example.json', import.meta.url));
const TALE = fileURLToPath(new URL('../examples/tale-pack.example.json', import.meta.url));

test('a tale tells one chapter at a time, moves on with play, and keeps its place', async ({ page }) => {
  await createHero(page, 'Wren');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles(LANDMARKS);
  await importFile(page, TALE);
  await expect(page.getByText(/1 tale\b/)).toBeVisible();

  await openTab(page, 'Places');
  const tale = page.locator('.tale-panel');
  await tale.getByRole('button', { name: /Begin The Lamplighter's Errand/ }).click();

  // Only the first chapter: its opening and its goal, nothing beyond.
  await expect(tale.getByRole('heading', { name: 'The Dark Street' })).toBeVisible();
  await expect(tale).toContainText('Go to the Drowned Mill');
  await expect(tale).toContainText('chapter 1 of 4');
  await expect(page.getByText('Inside sits Odo')).toHaveCount(0);
  await expect(page.locator('.place-card.is-quest')).toContainText('Your tale leads here');

  // Arriving ends the chapter: the strip in the visit opens to tell what follows.
  await page.getByRole('button', { name: 'Go to The Drowned Mill' }).click();
  const aside = page.locator('.tale-aside');
  await expect(aside).toHaveAttribute('open', '');
  await expect(aside).toContainText('a trail of spilled oil');
  await aside.getByRole('button', { name: 'Go on with the tale' }).click();
  await expect(aside).toContainText('The Empty Store');
  await expect(aside).not.toHaveAttribute('open', '');

  // The player can always tell a chapter as done; then the tale offers a choice.
  await aside.locator('summary').first().click();
  await aside.getByText("Can't do this, or did it another way?").click();
  await aside.getByRole('button', { name: 'Tell this chapter as done' }).click();
  await aside.getByRole('button', { name: 'Rest first, and go in the morning' }).click();
  await expect(aside).toContainText('At dawn you go back to the millpond');
  await aside.getByRole('button', { name: 'Go on with the tale' }).click();

  // A test is rolled in the tale itself; either way it goes on.
  await aside.locator('summary').first().click();
  await expect(aside).toContainText('Roll to swim down into the cellar');
  await aside.locator('.roll-cta').click();
  await expect(aside.getByText(/pocket of dry air|half the millpond/)).toBeVisible();
  await expect(aside).toContainText('Inside sits Odo');

  // A reload keeps its place.
  await page.reload();
  await openTab(page, 'Places');
  // The chapter is done, so the strip is open already.
  await page.locator('.tale-aside').getByRole('button', { name: 'Close the tale' }).click();
  await expect(page.locator('.tale-aside')).toHaveCount(0);
});
