import { expect, test } from '@playwright/test';
import { createHero, openTab } from './helpers.ts';

// The theme picker lives in Setup.

// Light is the book's identity, so a player must be able to pick it
// regardless of what their OS says — in both directions.

test('parchment can be forced on a dark-OS device, and persists', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await createHero(page);
  await openTab(page, 'Setup');

  await page.getByLabel('Page').selectOption('light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  // The ground actually changes, not just the attribute.
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(232, 223, 206)');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('candlelight can be forced on a light-OS device', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await createHero(page);
  await openTab(page, 'Setup');

  await page.getByLabel('Page').selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(22, 24, 23)');
});

test('matching the system removes the override', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await createHero(page);
  await openTab(page, 'Setup');
  await page.getByLabel('Page').selectOption('light');
  await page.getByLabel('Page').selectOption('system');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'light');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(22, 24, 23)');
});
