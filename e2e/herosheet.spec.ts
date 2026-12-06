import { expect, test } from '@playwright/test';
import { createHero, createHeroFromSheet, openDice } from './helpers.ts';

// You cannot play with your own character unless you can enter it. This
// covers the path from quick-start placeholder to real sheet, and that
// what you enter actually reaches the roll.

test('skill ranks and proficiencies can be entered and reach the roll', async ({ page }) => {
  await createHero(page, 'Beran');

  const sheet = page.locator('.sheet');
  // The sheet is the page — it is simply there once a hero exists.
  await expect(sheet.getByRole('heading', { name: 'Beran' })).toBeVisible();

  // A rank is one tap on the pip you want, not three presses on a stepper.
  await sheet.getByRole('button', { name: 'Set Battle to rank 4' }).click();

  // Proficiencies are added in edit mode; the app ships none.
  await sheet.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByLabel('New combat proficiency').fill('Swords');
  await sheet.getByRole('button', { name: 'Add combat proficiency' }).click();
  await expect(sheet.getByRole('button', { name: 'Set Swords to rank 1' })).toBeVisible();


  // The roll panel offers the edited rank.
  await sheet.getByRole('button', { name: 'Done editing' }).click().catch(() => {});
  await openDice(page);
  const roll = page.locator('.roll-panel-main');
  await expect(roll.getByLabel('Skill')).toContainText('Battle (rank 4)');
});

test('a sheet edit survives a reload', async ({ page }) => {
  await createHero(page, 'Beran');
  const sheet = page.locator('.sheet');
  await sheet.getByRole('button', { name: 'Set Valour to rank 2' }).click();
  await sheet.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByLabel('New what you carry entry').fill('A weathered cloak');
  await sheet.getByRole('button', { name: 'Add what you carry entry' }).click();
  await expect(sheet.getByText('A weathered cloak')).toBeVisible();

  await page.reload();
  await expect(page.locator('.sheet').getByText('A weathered cloak')).toBeVisible();
});

test('skills can be added and removed, so an older hero can be corrected', async ({ page }) => {
  await createHero(page, 'Beran');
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

test('a tapped number explains itself, and Explain the sheet turns the teaching on', async ({ page }, info) => {
  await createHeroFromSheet(page, 'Wren');
  const sheet = page.locator('.sheet');
  // Numbers on the page, not paragraphs or steppers.
  await expect(sheet.locator('.sheet-teach')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Increase Shadow' })).toHaveCount(0);

  // Tapping Hope opens its card: what it means, and the − and + to change it.
  await sheet.getByRole('button', { name: 'Hope 12 of 12' }).click();
  const card = page.getByRole('dialog', { name: /^Hope/ });
  await expect(card).toContainText('Miserable');
  // On a phone the card rises from the bottom; on a wide screen it opens under the number.
  await expect(card).toHaveClass(info.project.name === 'mobile' ? /is-sheet/ : /is-pop/);
  await page.screenshot({ path: `e2e/screenshots/sheet-note-${info.project.name}.png` });
  await card.getByRole('button', { name: 'Increase Shadow', exact: true }).click();
  await expect(sheet.getByRole('button', { name: 'Shadow 1' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Conditions say what they do when tapped, lit or not.
  await sheet.getByRole('button', { name: 'Weary: no' }).click();
  await expect(page.getByRole('dialog', { name: 'Weary' })).toContainText('Load');
  await page.keyboard.press('Escape');

  // One switch turns every teaching line on, and it stays on.
  await sheet.getByRole('button', { name: 'Explain the sheet' }).click();
  await expect(sheet.getByRole('button', { name: 'Explain the sheet' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.locator('.sheet-teach').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.sheet .sheet-teach').first()).toBeVisible();
  await page.locator('.sheet').screenshot({ path: `e2e/screenshots/sheet-explained-${info.project.name}.png` });
});
