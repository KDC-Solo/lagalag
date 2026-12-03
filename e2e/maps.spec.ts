import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createHero, openTab } from './helpers.ts';

// The world map and the landmark sketch, with invented packs: real map art
// comes from the player's own copy and never enters the repo.
const MAP = fileURLToPath(new URL('../examples/map-pack.example.json', import.meta.url));
const LANDMARK = fileURLToPath(new URL('../examples/landmark-pack.example.json', import.meta.url));

test('the map shows where the company is, and the sketch only what they found', async ({ page }) => {
  await createHero(page, 'Idis');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles(LANDMARK);
  await expect(page.getByText(/Imported —/)).toBeVisible();
  await page.getByLabel('Load a map pack').setInputFiles(MAP);
  await expect(page.getByText(/Imported — 1 map/)).toBeVisible();

  // The landmark has its pin; the company isn't anywhere yet.
  const map = page.locator('.where-you-are .world-map');
  await expect(map.getByRole('button', { name: 'The Drowned Mill' })).toBeAttached();
  await expect(page.getByLabel('You are here')).toHaveCount(0);

  // Marking where we are puts the marker there, and it's remembered.
  await page.getByRole('button', { name: 'Mark where we are' }).click();
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.5);
  await expect(page.getByLabel('You are here')).toBeVisible();
  await page.reload();
  await openTab(page, 'Places');
  await expect(page.getByLabel('You are here')).toBeVisible();

  // Going to the landmark moves the company there.
  await page.getByRole('button', { name: 'Go to The Drowned Mill' }).click();
  await expect(page.locator('.world-band')).toContainText('The Drowned Mill');

  // The sketch: where they stand, and nothing of the cellar they haven't learned of.
  const sketch = page.locator('.landmark-sketch');
  await expect(sketch).toContainText('The Mill-yard');
  await expect(sketch.getByLabel('An unexplored place')).toHaveCount(0);
  await expect(sketch.getByLabel('Go to the unexplored place')).toHaveCount(0);
  // With its map loaded, the sketch is drawn on it, under a haze where they haven't been.
  await expect(sketch.locator('svg image')).toHaveAttribute('href', /^blob:/);
  await expect(sketch.locator('.sketch-fog')).toBeAttached();

  await page.locator('.where-in-world summary').click();
  await expect(page.locator('.where-in-world').getByLabel('You are here')).toContainText('The Drowned Mill');
});
