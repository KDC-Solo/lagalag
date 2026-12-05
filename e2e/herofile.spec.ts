import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHero, importFile, openTab } from './helpers.ts';

// A character can leave in a file of its own and join another company.
test('a character exports to a file and joins a fresh campaign', async ({ page, browser }) => {
  await createHero(page, 'Aldred');
  const download = page.waitForEvent('download');
  await page.locator('.sheet').getByRole('button', { name: 'Export character' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('lagalag-hero-aldred.json');
  const text = readFileSync((await file.path())!, 'utf8');
  expect(JSON.parse(text).hero.name).toBe('Aldred');

  // A new browser: no company yet, straight from the welcome screen.
  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto('/');
  await other.getByLabel('Load a character').setInputFiles({ name: 'aldred.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(other.getByText('Aldred has joined the company.')).toBeVisible();
  await expect(other.locator('.sheet .sheet-name')).toHaveText('Aldred');

  // Once a company exists, the Company tab loads more.
  await expect(other.getByRole('button', { name: 'Load a character…' })).toBeVisible();
  await other.getByLabel('Load a character').setInputFiles({ name: 'aldred.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(other.locator('.roster-name')).toHaveCount(2);

  // Setup's Load a file takes it too: a second copy joins, with its own id.
  await importFile(page, { name: 'aldred.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page.getByText('Aldred has joined the company.')).toBeVisible();
  await openTab(page, 'Company');
  await expect(page.locator('.roster-name')).toHaveCount(2);
  await fresh.close();
});
