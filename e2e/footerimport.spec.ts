import { expect, test } from '@playwright/test';
import { createHero, openTab, importFile } from './helpers.ts';

// Setup's Load a file takes a content pack as well as a full backup: a pack
// merges in and leaves the campaign alone; a backup asks before replacing.

const BESTIARY = JSON.stringify({
  format: 'lagalag',
  schemaVersion: 16,
  bestiary: [
    {
      id: 'invented-foe',
      name: 'Invented Marsh-thing',
      attributeLevel: 3,
      endurance: 10,
      might: 1,
      hate: 2,
      parry: 0,
      armour: 1,
      attacks: [{ name: 'Claws', rating: 2, damage: 3, injury: 12, special: '' }],
      fellAbilities: '',
    },
  ],
});


test('a content pack through Setup merges and keeps the hero', async ({ page }) => {
  await createHero(page, 'Ottarr');
  await importFile(page, { name: 'bestiary.json', mimeType: 'application/json', buffer: Buffer.from(BESTIARY) });
  await expect(page.getByText(/Imported — 1 adversaries/)).toBeVisible();
  await openTab(page, 'Combat');
  await expect(page.getByLabel('Foes from your bestiary').locator('option', { hasText: 'Invented Marsh-thing' })).toHaveCount(1);
  await openTab(page, 'Company');
  await expect(page.getByText('Ottarr').first()).toBeVisible();
});

const LANDMARK = JSON.stringify({
  format: 'lagalag',
  schemaVersion: 16,
  landmarks: [{
    id: 'invented-cairn', name: 'The Invented Cairn', landDanger: 'border', rumour: 'A heap of stones.', startLocation: 'top',
    locations: [{ id: 'top', name: 'The Top', arrival: 'Wind.', exits: [] }],
  }],
});

test('Setup loads several packs in one pick, and a backup only on its own', async ({ page }) => {
  await createHero(page, 'Ottarr');
  await importFile(page, [
    { name: 'bestiary.json', mimeType: 'application/json', buffer: Buffer.from(BESTIARY) },
    { name: 'cairn.json', mimeType: 'application/json', buffer: Buffer.from(LANDMARK) },
  ]);
  await expect(page.getByText(/Imported — 1 adversaries, 1 landmark/)).toBeVisible();

  const backup = JSON.stringify({ format: 'lagalag', schemaVersion: 16, chronicle: {}, log: [] });
  await page.getByLabel('Load a file').setInputFiles([
    { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) },
    { name: 'cairn.json', mimeType: 'application/json', buffer: Buffer.from(LANDMARK) },
  ]);
  await expect(page.getByText(/backup\.json is a full backup: load it on its own/)).toBeVisible();
  await openTab(page, 'Company');
  await expect(page.getByText('Ottarr').first()).toBeVisible();
});

test('a backup through Setup asks, then restores', async ({ page }) => {
  await createHero(page, 'Ottarr');
  const backup = JSON.stringify({
    format: 'lagalag',
    schemaVersion: 16,
    chronicle: {
      id: 'c1',
      schemaVersion: 16,
      createdAt: new Date().toISOString(),
      currentYear: 2965,
      season: 'spring',
      currentLocation: '',
      landmarkVisits: [],
      phaseCount: 0,
      company: [],
      activeHeroId: null,
      diceInputMode: 'app-rolls',
      sessionList: [],
    },
    log: [],
  });
  let asked = '';
  page.once('dialog', (d) => { asked = d.message(); void d.accept(); });
  await importFile(page, { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await expect(page.getByText('Everything restored from your backup file.')).toBeVisible();
  expect(asked).toContain('full backup');
});

test('a backup made in Setup restores from the welcome screen of a fresh browser', async ({ page, browser }) => {
  await createHero(page, 'Rhosgar');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Setup' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup' }).click()]);
  const text = await (await download.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString('utf8'));

  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto('/');
  other.once('dialog', (d) => void d.accept());
  await other.getByLabel('Restore a backup').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(other.getByText('Everything restored from your backup file.')).toBeVisible();
  await expect(other.locator('.sheet')).toContainText('Rhosgar');
  await fresh.close();
});

test('characters picked with other files join the company, each one', async ({ page }) => {
  await createHero(page, 'Ottarr');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export character' }).click()]);
  const file = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8')));
  const as = (name: string) => ({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...file, hero: { ...file.hero, name } })) });
  await importFile(page, [as('Invented One'), as('Invented Two'), { name: 'bestiary.json', mimeType: 'application/json', buffer: Buffer.from(BESTIARY) }]);
  await expect(page.getByText(/Imported — 1 adversaries, Invented One and Invented Two joined the company/)).toBeVisible();
  await expect(page.locator('.roster-tab')).toHaveText(['Ottarr', 'Invented One', 'Invented Two']);
});

test('a mixed pick says what became of each file, keeps the good ones, and points to what they opened up', async ({ page }) => {
  await createHero(page, 'Ottarr');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export character' }).click()]);
  const character = (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
  const hero = JSON.parse(await character);
  await importFile(page, [
    { name: 'bestiary.json', mimeType: 'application/json', buffer: Buffer.from(BESTIARY) },
    { name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{ not json') },
    { name: 'shopping.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ apples: 3 })) },
    { name: 'friend.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...hero, hero: { ...hero.hero, name: 'Invented Friend' } })) },
  ]);
  const toast = page.locator('.toast');
  await expect(toast).toContainText('Import failed');
  const lines = toast.locator('.toast-details li');
  await expect(lines).toHaveCount(4);
  await expect(lines.nth(0)).toHaveText('bestiary.json: 1 adversaries.');
  await expect(lines.nth(1)).toContainText('broken.json: not loaded.');
  await expect(lines.nth(2)).toContainText('shopping.json: not loaded.');
  await expect(lines.nth(3)).toHaveText('friend.json: Invented Friend joined the company.');
  // The message is read out, but does not take the focus.
  expect(await page.evaluate(() => !!document.activeElement?.closest('.toast'))).toBe(false);

  // The good files stayed loaded, and the link goes where they can be used.
  await toast.getByRole('button', { name: 'Battle →' }).click();
  await expect(toast).toHaveCount(0);
  await expect(page.getByLabel('Foes from your bestiary').locator('option', { hasText: 'Invented Marsh-thing' })).toHaveCount(1);
  await openTab(page, 'Company');
  await expect(page.locator('.roster-tab')).toHaveText(['Ottarr', 'Invented Friend']);

  // Trying again with the broken file mended loads it.
  await importFile(page, [
    { name: 'cairn.json', mimeType: 'application/json', buffer: Buffer.from(LANDMARK) },
    { name: 'bestiary.json', mimeType: 'application/json', buffer: Buffer.from(BESTIARY) },
  ]);
  await expect(toast).toContainText('Imported');
  await expect(toast.getByRole('button', { name: 'Places →' })).toBeVisible();
});
