import { expect, test } from '@playwright/test';
import { createHero } from './helpers.ts';

test('removing a hero asks first, and a removal can be undone', async ({ page }) => {
  await createHero(page, 'Wren');
  await page.getByRole('button', { name: '+ Add hero' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Tam');
  await page.getByRole('button', { name: 'Add to company' }).click();
  const roster = page.getByRole('tablist', { name: 'The company' });
  await expect(roster.getByRole('tab', { name: 'Tam' })).toBeVisible();

  // The ✕ only asks.
  await roster.getByRole('button', { name: 'Remove Tam' }).click();
  const ask = page.getByRole('alertdialog', { name: 'Remove Tam?' });
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Save Tam to a file' })).toBeVisible();
  await ask.getByRole('button', { name: 'Keep Tam' }).click();
  await expect(ask).toHaveCount(0);
  await expect(roster.getByRole('tab', { name: 'Tam' })).toBeVisible();

  // Confirmed, Tam goes; and comes back whole, even after a reload.
  await roster.getByRole('button', { name: 'Remove Tam' }).click();
  await ask.getByRole('button', { name: 'Remove Tam' }).click();
  await expect(roster.getByRole('tab', { name: 'Tam' })).toHaveCount(0);
  await page.reload();
  await roster.getByRole('button', { name: '↩ Bring back Tam' }).click();
  await expect(roster.getByRole('tab', { name: 'Tam' })).toBeVisible();
  await expect(roster.getByRole('button', { name: /Bring back/ })).toHaveCount(0);
});
