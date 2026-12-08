import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHero, openTab } from './helpers.ts';

// A hero shows the picture of their folk, named by their culture. The
// picture here is a tiny invented one; real ones come from the player's book.
const EXAMPLE = readFileSync(fileURLToPath(new URL('../examples/culture-pack.example.json', import.meta.url)), 'utf8');
// The smallest landmark with a fight in it, to see the hero's battle card.
const AMBUSH = JSON.stringify({
  format: 'lagalag',
  schemaVersion: 16,
  landmarks: [{
    id: 'invented-lane', name: 'The Invented Lane', landDanger: 'border', rumour: 'A lane.', startLocation: 'lane',
    locations: [{ id: 'lane', name: 'The Lane', arrival: 'Hedges.', exits: [] }],
    adversaries: [{ id: 'hedge-thing', name: 'Hedge-thing', attributeLevel: 2, endurance: 6, might: 1, hate: 1, parry: 0, armour: 1,
      attacks: [{ name: 'Scratch', rating: 2, damage: 2, injury: 12, special: '' }], fellAbilities: '' }],
    situations: [{ id: 'ambush', title: 'In the hedge', trigger: { kind: 'arrive', location: 'lane' },
      steps: [{ type: 'combat', name: 'In the lane', foes: [{ adversary: 'hedge-thing', count: 1 }] }] }],
  }],
});
const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test("a hero shows the picture of their culture on the sheet and in battle", async ({ page }) => {
  const pack = JSON.parse(EXAMPLE);
  pack.cultures[0].picture = 'invented-folk';
  pack.maps = [{ id: 'invented-folk', name: 'Folk of the vale', image: DOT, width: 1, height: 1 }];
  await createHero(page, 'Idis');
  await openTab(page, 'Oracle');
  await page.setInputFiles('.roll-panel:has-text("Manage tables") input[type="file"]', {
    name: 'cultures.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)),
  });
  await expect(page.getByText(/1 cultures/)).toBeVisible();

  await openTab(page, 'Company');
  const sheet = page.locator('.sheet');
  // No culture yet, so no picture; naming the culture brings it.
  await expect(sheet.locator('.sheet-picture')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByLabel('Culture').fill(pack.cultures[0].name);
  await sheet.getByRole('button', { name: 'Done editing' }).click();

  await expect(sheet.locator('.sheet-picture summary img')).toBeVisible();
  await sheet.getByLabel('Picture of Idis: show it whole').click();
  await expect(sheet.getByRole('img', { name: 'Idis: Folk of the vale' })).toBeVisible();

  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles({ name: 'lane.json', mimeType: 'application/json', buffer: Buffer.from(AMBUSH) });
  await page.getByRole('button', { name: 'Go to The Invented Lane' }).click();
  await page.getByRole('button', { name: 'To arms!' }).click();
  await expect(page.locator('.combatant.hero-side .book-picture summary img')).toBeVisible();
});

test("the player's own portrait takes the folk picture's place, stays, and travels with the hero", async ({ page }) => {
  await createHero(page, 'Idis');
  const sheet = page.locator('.sheet');
  // A big picture, as a phone photo would be: drawn in the page, then chosen.
  const big = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 2400;
    c.height = 1600;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#3a6';
    ctx.fillRect(0, 0, 2400, 1600);
    return c.toDataURL('image/png').split(',')[1];
  });

  // Not a picture: said so, nothing changes.
  await sheet.getByLabel('Portrait picture').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(sheet.getByRole('alert')).toContainText('notes.txt is not a picture');

  await sheet.getByLabel('Portrait picture').setInputFiles({ name: 'idis.png', mimeType: 'image/png', buffer: Buffer.from(big, 'base64') });
  await expect(sheet.getByLabel('Picture of Idis: show it whole')).toBeVisible();
  await expect(sheet.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.roster-face')).toBeVisible();
  // Kept small: the longer side scaled down to 720.
  await sheet.getByLabel('Picture of Idis: show it whole').click();
  const whole = sheet.getByRole('img', { name: 'Idis: portrait' });
  await expect(whole).toBeVisible();
  expect(await whole.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([720, 480]);

  // It survives a reload, and goes with the character file.
  await page.reload();
  await expect(page.locator('.sheet').getByLabel('Picture of Idis: show it whole')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export character' }).click()]);
  const text = await (await download.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString('utf8'));
  expect(JSON.parse(text).hero.portrait).toMatch(/^data:image\/jpeg;base64,/);

  // Removed in Edit, it is gone from the sheet and the tab.
  await openTab(page, 'Company');
  await sheet.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByRole('button', { name: 'Remove portrait' }).click();
  await sheet.getByRole('button', { name: 'Done editing' }).click();
  await expect(sheet.locator('.sheet-picture')).toHaveCount(0);
  await expect(page.locator('.roster-face')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Add a portrait…' })).toBeVisible();
});
