import { expect, test } from '@playwright/test';
import { createHero, openDice, openTab } from './helpers.ts';

// The Red Book keeps what happened: rolls land in it by themselves, the
// player writes in it, and it goes home as Markdown.

test('the Red Book holds the rolls, takes the player\'s words and exports them', async ({ page }) => {
  await createHero(page, 'Idis');
  await openDice(page);
  await page.locator('.roll-cta').click();
  await expect(page.locator('.roll-panel-main')).toContainText(/Success|Failure/);

  await openTab(page, 'Chronicle');
  await expect(page.getByRole('heading', { name: 'The Red Book' })).toBeVisible();
  await page.getByRole('button', { name: '▶ Start session 1' }).click();
  await expect(page.getByText(/Session 1 ·/)).toBeVisible();
  await page.getByPlaceholder('What happened, in your own words…').fill('We set out at dawn.');
  await page.getByRole('button', { name: 'Add entry' }).click();
  await expect(page.getByText('We set out at dawn.')).toBeVisible();
  await expect(page.locator('main')).toContainText(/Idis rolled/i);
  await expect(page.getByText('Chronicle created.')).toHaveCount(1);

  await page.reload();
  await expect(page.locator('.sheet')).toBeVisible();
  await openTab(page, 'Chronicle');
  await expect(page.getByText('We set out at dawn.')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export Markdown' }).click()]);
  const text = await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
  expect(text).toContain('We set out at dawn.');
  await page.screenshot({ path: `e2e/screenshots/chronicle-${test.info().project.name}.png`, fullPage: true });
});
