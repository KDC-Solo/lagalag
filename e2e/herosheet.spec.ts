import { expect, test } from '@playwright/test';
import { createHero } from './helpers.ts';

// You cannot play with your own character unless you can enter it. This
// covers the path from quick-start placeholder to real sheet, and that
// what you enter actually reaches the roll.

test('skill ranks and proficiencies can be entered and reach the roll', async ({ page }) => {
  await createHero(page, 'Beran');

  await page.getByRole('button', { name: 'Sheet' }).click();
  const sheet = page.locator('.sheet');
  await expect(sheet.getByRole('heading', { name: 'Beran' })).toBeVisible();

  // A rank is one tap on the pip you want, not three presses on a stepper.
  await sheet.getByRole('button', { name: 'Set Battle to rank 4' }).click();

  // Proficiencies are added in edit mode; the app ships none.
  await sheet.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByLabel('New combat proficiency').fill('Swords');
  await sheet.getByRole('button', { name: 'Add combat proficiency' }).click();
  await expect(sheet.getByRole('button', { name: 'Set Swords to rank 1' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();

  // The roll panel offers the edited rank.
  const roll = page.locator('.roll-panel-main');
  await expect(roll.getByLabel('Skill')).toContainText('Battle (rank 4)');
});

test('a sheet edit survives a reload', async ({ page }) => {
  await createHero(page, 'Beran');
  await page.getByRole('button', { name: 'Sheet' }).click();
  const sheet = page.locator('.sheet');
  await sheet.getByRole('button', { name: 'Set Valour to rank 2' }).click();
  await sheet.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByLabel('New gear entry').fill('A weathered cloak');
  await sheet.getByRole('button', { name: 'Add gear entry' }).click();
  await expect(sheet.getByText('A weathered cloak')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Sheet' }).click();
  await expect(page.locator('.sheet').getByText('A weathered cloak')).toBeVisible();
});

test('skills can be added and removed, so an older hero can be corrected', async ({ page }) => {
  await createHero(page, 'Beran');
  await page.getByRole('button', { name: 'Sheet' }).click();
  const sheet = page.locator('.sheet');

  // The corrected list ships TRAVEL (Strider Mode p.16 calls for it).
  await expect(sheet.getByRole('button', { name: 'Set Travel to rank 1' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /Set Search to/ })).toHaveCount(0);

  // House rules and older heroes both need the list to be editable.
  await sheet.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByLabel('New skill').fill('Smithing');
  await sheet.getByRole('button', { name: 'Add skill' }).click();
  await expect(sheet.getByRole('button', { name: 'Set Smithing to rank 1' })).toBeVisible();

  await sheet.getByRole('button', { name: 'Remove Smithing' }).click();
  await expect(sheet.getByRole('button', { name: 'Set Smithing to rank 1' })).toHaveCount(0);
});
