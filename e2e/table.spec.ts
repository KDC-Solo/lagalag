import { expect, test } from '@playwright/test';
import { createHero } from './helpers.ts';

// The table: text size, the world band, and the sheet talking to the dice.

test('text size scales the whole page and is remembered', async ({ page }) => {
  await createHero(page, 'Idis');
  const root = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  const before = parseFloat(await root());
  await page.getByRole('button', { name: 'Larger text' }).click();
  await page.getByRole('button', { name: 'Larger text' }).click();
  await expect(page.getByRole('group', { name: 'Text size' })).toContainText('125%');
  expect(parseFloat(await root())).toBeCloseTo(before * 1.25, 0);
  await page.reload();
  await expect(page.getByRole('group', { name: 'Text size' })).toContainText('125%');
});

test('tapping a skill loads it into the roll, against its own Attribute', async ({ page }) => {
  await createHero(page, 'Idis');
  await page.locator('.sheet').getByRole('button', { name: 'Roll Persuade' }).click();
  const roll = page.locator('.dice-drawer .roll-panel-main');
  await expect(roll.getByRole('combobox').first()).toHaveValue('Persuade');
  // Persuade is a Wits skill (core p.60-61).
  await expect(roll.getByRole('combobox').nth(1)).toHaveValue('wits');
});

test('the world band records when and where the story stands', async ({ page }) => {
  await createHero(page, 'Idis');
  await page.getByRole('button', { name: /Change the year, season or place/ }).click();
  await page.getByLabel('Year of the Third Age').fill('2965');
  await page.getByLabel('Season').selectOption('autumn');
  await page.getByLabel('Where you are').fill('The Bree-land');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.world-band')).toContainText('Autumn of 2965, Third Age');
  await expect(page.locator('.world-band')).toContainText('The Bree-land');
  await expect(page.locator('.world-band')).toHaveClass(/season-autumn/);
});
