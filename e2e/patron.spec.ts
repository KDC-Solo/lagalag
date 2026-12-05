import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { createHero, openTab } from './helpers.ts';

// The company's patron and their quests, over invented patrons and an
// invented landmark: the real ones come from the player's own books.
const patrons = JSON.parse(readFileSync(new URL('../examples/patron-pack.example.json', import.meta.url), 'utf8')).patrons;
const PACK = JSON.stringify({
  format: 'lagalag',
  schemaVersion: 16,
  patrons,
  landmarks: [{
    id: 'far-tower', name: 'The Far Tower', landDanger: 'wild', rumour: 'A tower, far away.', startLocation: 'foot',
    locations: [{ id: 'foot', name: 'The Foot of the Tower', arrival: 'Stones.', exits: [] }],
  }],
});

test('a company takes a patron, asks for a quest, follows it and finishes it', async ({ page }) => {
  await createHero(page, 'Idis');
  await page.locator('footer input[type="file"]').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await expect(page.getByText(/2 patrons/)).toBeVisible();
  await openTab(page, 'Places');

  await expect(page.getByRole('heading', { name: 'Who sends you adventuring?' })).toBeVisible();
  await page.locator('.patron-option summary', { hasText: 'Odo the Lamplighter' }).click();
  await page.getByRole('button', { name: 'Take Odo the Lamplighter as our patron' }).click();
  await expect(page.locator('.patron-panel h3')).toHaveText('Odo the Lamplighter');

  // Take the quests in order: the first one comes first.
  await page.getByRole('button', { name: 'The next quest' }).click();
  await expect(page.locator('.patron-quest-text')).toContainText('The oil merchants have stopped coming.');

  // It leads to a landmark: the place says so.
  await page.getByLabel('Where it leads').selectOption({ label: 'The Far Tower' });
  await expect(page.locator('.place-card.is-quest')).toContainText('Your quest leads here');

  // It survives a reload.
  await page.reload();
  await openTab(page, 'Places');
  await expect(page.locator('.patron-quest-text')).toContainText('The oil merchants');

  await page.getByRole('button', { name: 'The quest is done' }).click();
  await expect(page.locator('.patron-quest-text')).toHaveCount(0);
  // The next quest moves on to the second.
  await page.getByRole('button', { name: 'The next quest' }).click();
  await expect(page.locator('.patron-quest-text')).toContainText('A lamp on the hill went out');
});
