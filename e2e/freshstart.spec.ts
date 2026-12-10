import { expect, test } from '@playwright/test';
import { createHeroFromSheet, openTab } from './helpers.ts';

test('a new campaign can keep the heroes, back as they set out', async ({ page }) => {
  await createHeroFromSheet(page, 'Wren');
  const sheet = page.locator('.sheet');

  // The road takes its toll: tap Endurance, and its card has the − and +.
  await sheet.getByRole('button', { name: 'Endurance 24 of 24' }).click();
  const card = page.getByRole('dialog', { name: /^Endurance/ });
  await card.getByRole('button', { name: 'Decrease Endurance' }).click();
  await card.getByRole('button', { name: 'Decrease Endurance' }).click();
  await card.getByRole('button', { name: 'Increase Fatigue' }).click();
  await card.getByRole('button', { name: 'Done' }).click();
  await expect(sheet.locator('.pool.tone-endurance .pool-now')).toHaveText('22');

  await openTab(page, 'Setup');
  await page.getByRole('button', { name: 'Set up a new campaign…' }).click();
  await page.getByLabel(/Keep Wren, as they were when they first set out/).check();
  await expect(page.locator('.fresh-heroes')).toContainText('Wren: Endurance back to 24, Fatigue gone.');
  await page.getByRole('button', { name: 'Replace it: begin again with the same heroes' }).click();

  // Not the welcome screen: the same hero, fresh.
  await expect(page.getByText(/New campaign started with Wren/)).toBeVisible();
  await openTab(page, 'Company');
  await expect(sheet.locator('.sheet-name')).toHaveText('Wren');
  await expect(sheet.locator('.pool.tone-endurance .pool-now')).toHaveText('24');
  await expect(sheet.getByRole('button', { name: 'Fatigue 0' })).toBeVisible();

  // A reload keeps it: the new chronicle was saved, not just shown.
  await page.reload();
  await expect(sheet.locator('.sheet-name')).toHaveText('Wren');
});

test('the sheet carves each Target Number on a waystone, with what grows from it beneath', async ({ page }, info) => {
  await createHeroFromSheet(page, 'Wren');
  const stones = page.locator('.stat-stone');
  await expect(stones).toHaveCount(3);
  // Heart 5, alone: TN 18 − 5 = 13; Hope 12 grows from it.
  const heart = stones.nth(1);
  await expect(heart.locator('.stat-name')).toHaveText('Heart');
  await expect(heart.getByRole('button', { name: 'Heart: Target Number 13, rating 5' })).toBeVisible();
  await expect(heart.locator('.stat-derived')).toHaveText('Hope 12');
  await expect(stones.nth(0).locator('.stat-derived')).toHaveText('Endurance 24');

  // The three stones fit side by side, even on a phone.
  const boxes = await Promise.all([0, 1, 2].map((i) => stones.nth(i).locator('.waystone').boundingBox()));
  expect(boxes[0]!.y).toBe(boxes[2]!.y);
  expect(boxes[0]!.x + boxes[0]!.width).toBeLessThanOrEqual(boxes[1]!.x);
  await page.locator('.sheet-attrs').screenshot({ path: `e2e/screenshots/stat-stones-${info.project.name}.png` });
});
