import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { importFile, openTab } from './helpers.ts';

// A campaign set up by name (audit of 85668c8, P1-08): named on the welcome
// screen, renamed in Setup, and replaced by a new one that is named and, with
// the packs to hand, begins at a chosen home with a chosen patron. Cancel
// changes nothing; a backup is offered before anything goes. Invented
// places and people only.
const PATRONS = fileURLToPath(new URL('../examples/patron-pack.example.json', import.meta.url));
const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const MAP = JSON.stringify({
  format: 'lagalag',
  schemaVersion: 16,
  maps: [
    {
      id: 'invented-vale',
      name: 'Invented Vale',
      image: DOT,
      width: 1600,
      height: 400,
      havens: [
        { name: 'Invented Inn', x: 0.15, y: 0.25, recommended: true },
        { name: 'Second Hall', x: 0.5, y: 0.5 },
      ],
    },
  ],
});

test('a campaign is named at the start, renamed in Setup, and named in the Red Book', async ({ page }) => {
  await page.goto('/');
  // Typed, then straight on to Start playing: the name must not be lost.
  await page.getByLabel('Name your campaign').fill('The Lamps of the Vale');
  await page.getByLabel('Name your hero').fill('Wren');
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await expect(page.locator('.sheet')).toBeVisible();

  await openTab(page, 'Setup');
  const card = page.locator('.campaign-card');
  await expect(card.getByRole('heading')).toHaveText('The Lamps of the Vale');
  await expect(card).toContainText('Wren');
  await expect(card).toContainText('Not chosen yet');

  await card.getByLabel('Campaign name').fill('The Long Lamp-lighting');
  await card.getByRole('button', { name: 'Rename' }).click();
  await expect(card.getByRole('heading')).toHaveText('The Long Lamp-lighting');
  await page.reload();
  await openTab(page, 'Chronicle');
  await expect(page.getByRole('heading', { name: 'The Red Book of The Long Lamp-lighting' })).toBeVisible();
});

test('a new campaign replaces this one, set up with a name, home and patron; cancel changes nothing', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.getByLabel('Name your campaign').fill('The First Road');
  await page.getByLabel('Name your hero').fill('Wren');
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await page.getByRole('button', { name: 'Leave this scene' }).click();
  await importFile(page, [
    { name: 'map.json', mimeType: 'application/json', buffer: Buffer.from(MAP) },
    { name: 'patrons.json', mimeType: 'application/json', buffer: readFileSync(PATRONS) },
  ]);
  await expect(page.getByText(/patrons/).first()).toBeVisible();

  // It says plainly what it does, and Cancel leaves everything as it was.
  await openTab(page, 'Setup');
  await expect(page.getByRole('heading', { name: 'Replace this campaign with a new one' })).toBeVisible();
  await page.getByRole('button', { name: 'Set up a new campaign…' }).click();
  const setup = page.getByRole('region', { name: 'Set up a new campaign' });
  await expect(setup).toContainText('This replaces The First Road, and cannot be undone.');
  await expect(setup.getByRole('button', { name: 'Save a backup of The First Road first' })).toBeVisible();
  await setup.getByLabel('Name the new campaign').fill('Not this one');
  await setup.getByRole('button', { name: 'Cancel' }).click();
  await expect(setup).toHaveCount(0);
  await expect(page.locator('.campaign-card').getByRole('heading')).toHaveText('The First Road');
  await expect(page.locator('.campaign-card')).toContainText('Wren');

  // Now for real: the backup first, then the new campaign, set up.
  await page.getByRole('button', { name: 'Set up a new campaign…' }).click();
  const [backup] = await Promise.all([
    page.waitForEvent('download'),
    setup.getByRole('button', { name: 'Save a backup of The First Road first' }).click(),
  ]);
  expect(backup.suggestedFilename()).toMatch(/^lagalag-.*\.json$/);
  await setup.getByLabel('Name the new campaign').fill('The Second Road');
  await setup.getByLabel(/Keep Wren/).check();
  await setup.getByLabel('Begin at home in').selectOption('Second Hall');
  await setup.getByLabel('Patron').selectOption({ label: 'Mira of the Ferry' });
  await setup.getByRole('button', { name: 'Replace it: begin again with the same heroes' }).click();

  await expect(page.getByText(/The Second Road begins with Wren, as they first set out\. Home: Second Hall\. Patron: Mira of the Ferry\./)).toBeVisible();
  await expect(page.locator('.sheet')).toContainText('Wren'); // back on the Company tab, ready to play
  await openTab(page, 'Setup');
  const card = page.locator('.campaign-card');
  await expect(card.getByRole('heading')).toHaveText('The Second Road');
  await expect(card).toContainText('Second Hall');
  await expect(card).toContainText('Mira of the Ferry');
  await expect(page.locator('.world-band')).toContainText('Second Hall (home)');
  await openTab(page, 'Chronicle');
  await expect(page.getByText('A new campaign begins: The Second Road. Wren sets out from Second Hall. Mira of the Ferry is the company\'s patron.')).toBeVisible();
});

test('a new campaign without the heroes keeps its name for the welcome screen', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Name your hero').fill('Wren');
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await openTab(page, 'Setup');
  await page.getByRole('button', { name: 'Set up a new campaign…' }).click();
  const setup = page.getByRole('region', { name: 'Set up a new campaign' });
  await expect(setup).toContainText('This replaces Your campaign');
  await setup.getByLabel('Name the new campaign').fill('A Fresh Start');
  await setup.getByRole('button', { name: 'Replace it: keep my content' }).click();

  await expect(page.getByLabel('Name your campaign')).toHaveValue('A Fresh Start');
  await page.getByLabel('Name your hero').fill('Ash');
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await openTab(page, 'Setup');
  await expect(page.locator('.campaign-card').getByRole('heading')).toHaveText('A Fresh Start');
  await expect(page.locator('.campaign-card')).toContainText('Ash');
});
