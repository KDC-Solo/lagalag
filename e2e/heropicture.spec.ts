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

test("the player's own portrait is framed, takes the folk picture's place, and travels with the hero", async ({ page }) => {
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
    ctx.fillStyle = '#fd2';
    ctx.fillRect(1100, 300, 200, 200);
    return c.toDataURL('image/png').split(',')[1];
  });
  const choose = () =>
    sheet.getByLabel('Portrait picture').setInputFiles({ name: 'idis.png', mimeType: 'image/png', buffer: Buffer.from(big, 'base64') });
  const framer = page.getByRole('dialog', { name: 'Frame the portrait' });

  // Not a picture: said so, nothing opens.
  await sheet.getByLabel('Portrait picture').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(sheet.getByRole('alert')).toContainText('notes.txt is not a picture');
  await expect(framer).toHaveCount(0);

  // Chosen, then framing given up: nothing changes.
  await choose();
  await expect(framer).toBeVisible();
  await framer.getByRole('button', { name: 'Cancel' }).click();
  await expect(framer).toHaveCount(0);
  await expect(sheet.locator('.sheet-picture')).toHaveCount(0);

  // Chosen and framed: zoomed in, then dragged; the previews follow.
  await choose();
  await framer.getByRole('slider', { name: 'Zoom' }).fill('2');
  const preview = framer.locator('.framer-preview.is-sheet img');
  const before = await preview.getAttribute('style');
  const stage = framer.locator('.framer-stage');
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 30, { steps: 4 });
  await page.mouse.up();
  await expect(preview).not.toHaveAttribute('style', before!);
  await framer.getByRole('button', { name: 'Use this framing' }).click();
  await expect(framer).toHaveCount(0);

  await expect(sheet.getByLabel('Picture of Idis: show it whole')).toBeVisible();
  await expect(sheet.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.roster-face')).toBeVisible();
  // What is shown is the framed square, kept small.
  await sheet.getByLabel('Picture of Idis: show it whole').click();
  const whole = sheet.getByRole('img', { name: 'Idis: portrait' });
  await expect(whole).toBeVisible();
  expect(await whole.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([400, 400]);

  // It survives a reload, and goes with the character file, framing and all.
  await page.reload();
  await expect(page.locator('.sheet').getByLabel('Picture of Idis: show it whole')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export character' }).click()]);
  const text = await (await download.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString('utf8'));
  const saved = JSON.parse(text).hero.portrait;
  expect(saved.image).toMatch(/^data:image\/jpeg;base64,/);
  expect(saved.source).toMatch(/^data:image\/jpeg;base64,/);
  expect(saved.crop.size).toBeCloseTo(800 / 1200 / 2, 6);

  // Framed again from Edit, on the picture already chosen: back to the whole square.
  await openTab(page, 'Company');
  await sheet.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByRole('button', { name: 'Frame portrait…' }).click();
  await expect(framer.getByRole('slider', { name: 'Zoom' })).toHaveValue('2');
  await framer.getByRole('slider', { name: 'Zoom' }).fill('1');
  await framer.getByRole('button', { name: 'Use this framing' }).click();
  await sheet.getByLabel('Picture of Idis: show it whole').click();
  expect(await sheet.getByRole('img', { name: 'Idis: portrait' }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(600);

  // Removed, it is gone from the sheet and the tab.
  await sheet.getByRole('button', { name: 'Remove portrait' }).click();
  await sheet.getByRole('button', { name: 'Done editing' }).click();
  await expect(sheet.locator('.sheet-picture')).toHaveCount(0);
  await expect(page.locator('.roster-face')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Add a portrait…' })).toBeVisible();
});

test('a portrait stored in the wrong shape is shown as none, not a broken page', async ({ page }) => {
  // The first portraits were saved as a bare picture: a hero carrying one must still load.
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await createHero(page, 'Idis');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Setup' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup' }).click()]);
  const backup = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8')));
  backup.chronicle.company[0].portrait = DOT;
  page.once('dialog', (d) => void d.accept());
  await page.getByLabel('Load a file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByText('Everything restored from your backup file.')).toBeVisible();
  await page.reload();
  await openTab(page, 'Company');
  const sheet = page.locator('.sheet');
  await expect(sheet).toContainText('Idis');
  await expect(sheet.locator('.sheet-picture')).toHaveCount(0);
  await expect(page.locator('.roster-face')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Add a portrait…' })).toBeVisible();
  expect(errors).toEqual([]);
});
