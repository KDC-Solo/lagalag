import { expect, test } from '@playwright/test';
import { createHero, openTab } from './helpers.ts';

// The footer's Import takes a content pack as well as a full backup: a pack
// merges in and leaves the campaign alone; a backup asks before replacing.

const BESTIARY = JSON.stringify({
  format: 'wayfarer-export',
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

const footerImport = (page: import('@playwright/test').Page) => page.locator('footer input[type="file"]');

test('a content pack through the footer merges and keeps the hero', async ({ page }) => {
  await createHero(page, 'Ottarr');
  await footerImport(page).setInputFiles({ name: 'bestiary.json', mimeType: 'application/json', buffer: Buffer.from(BESTIARY) });
  await expect(page.getByText(/Imported — 1 adversaries/)).toBeVisible();
  await openTab(page, 'Combat');
  await expect(page.getByLabel('Foes from your bestiary').locator('option', { hasText: 'Invented Marsh-thing' })).toHaveCount(1);
  await openTab(page, 'Company');
  await expect(page.getByText('Ottarr').first()).toBeVisible();
});

test('a backup through the footer asks, then restores', async ({ page }) => {
  await createHero(page, 'Ottarr');
  const backup = JSON.stringify({
    format: 'wayfarer-export',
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
  await footerImport(page).setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await expect(page.getByText('Everything restored from your backup file.')).toBeVisible();
  expect(asked).toContain('full backup');
});
