import { expect, test } from '@playwright/test';
import { createHero, importFile, openTab } from './helpers.ts';

// A company of five (D23): it fills through the normal ways in, keeps
// itself over a reload, and journeys and fights as five.

const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const MAP = JSON.stringify({
  format: 'lagalag',
  schemaVersion: 16,
  maps: [{
    id: 'invented-land', name: 'Invented Land', image: DOT, width: 1600, height: 400,
    hexGrid: { hexWidth: 0.1, originX: 0.05, originY: 0.1, cols: 10, rows: 3, mileage: 20, land: ['bbbbbbbbbb', 'bbbbbbbbbb', 'bbbbbbbbbb'], perilous: [] },
  }],
  landmarks: [{
    id: 'far-tower', name: 'The Far Tower', landDanger: 'border', rumour: 'A tower, far away.', startLocation: 'foot',
    mapPosition: { map: 'invented-land', x: 0.95, y: 0.1 + 1.5 * 0.1 / Math.sqrt(3) * 4 },
    locations: [{ id: 'foot', name: 'The Foot of the Tower', arrival: 'Stones.', exits: [] }],
  }],
});
const NAMES = ['Ottarr', 'Invented One', 'Invented Two', 'Invented Three', 'Invented Four'];

test('five heroes join, stay through a reload, take the road and fight together', async ({ page }) => {
  test.setTimeout(90_000);
  await createHero(page, NAMES[0]);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export character' }).click()]);
  const file = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8')));
  const as = (name: string) => ({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...file, hero: { ...file.hero, name } })) });

  // Three come in together through Setup; the fifth through the Company's own button.
  await importFile(page, NAMES.slice(1, 4).map(as));
  await expect(page.locator('.roster-tab')).toHaveCount(4);
  await page.getByLabel('Load a character').setInputFiles(as(NAMES[4]));
  const tabs = page.locator('.roster-tab');
  await expect(tabs).toHaveText(NAMES);

  // Full: no way to add a sixth, and the strip says why.
  await expect(page.getByRole('button', { name: '+ Add hero' })).toHaveCount(0);
  await expect(page.getByText('The company is full: 5 heroes at most.')).toBeVisible();

  // Every hero can be picked, and the company survives a reload.
  for (const name of NAMES) {
    await tabs.filter({ hasText: name }).click();
    await expect(page.locator('.sheet')).toContainText(name);
  }
  await page.reload();
  await expect(page.locator('.roster-tab')).toHaveText(NAMES);

  // The Road: one Guide among five, and the others may share the other jobs.
  await importFile(page, { name: 'map.json', mimeType: 'application/json', buffer: Buffer.from(MAP) });
  await expect(page.getByText(/Imported/)).toBeVisible();
  await openTab(page, 'Journey');
  const map = page.locator('.world-map');
  const box = (await map.boundingBox())!;
  await map.click({ position: { x: box.width * 0.1, y: box.height * 0.5 } });
  await page.getByRole('button', { name: 'The Far Tower' }).click();
  const roles = page.locator('.road-roles tbody tr');
  await expect(roles).toHaveCount(5);
  await page.getByLabel(`${NAMES[4]}: Guide`).check();
  for (const name of NAMES) await expect(page.getByLabel(`${name}: Guide`)).toBeChecked({ checked: name === NAMES[4] });
  await page.getByRole('button', { name: 'Set out for The Far Tower' }).click();
  await expect(page.locator('.world-phase')).toContainText('On the road to The Far Tower');
  await expect(page.getByText(`${NAMES[4]}, the Guide, rolls`)).toBeVisible();

  // Battle: all five stand in the line.
  await openTab(page, 'Combat');
  await page.getByLabel('Name this fight').fill('Five at the ford');
  await page.getByText('A foe from a stat block').click();
  await page.getByLabel('Name', { exact: true }).fill('Test Orc');
  await page.getByLabel('Attack name').fill('Jagged Blade');
  await page.getByRole('button', { name: 'Add this foe' }).click();
  await page.getByLabel('Opening volleys').fill('0');
  await page.getByRole('button', { name: 'Begin the fight' }).click();
  await expect(page.locator('.combatant.hero-side')).toHaveCount(5);
});
