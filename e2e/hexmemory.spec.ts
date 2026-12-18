import { expect, test } from '@playwright/test';
import { createHero, openTab, importFile } from './helpers.ts';

// An invented map and hex grid, as in road.spec.ts: the real grid never enters the repo.
const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PACK = JSON.stringify({
  format: 'lagalag',
  schemaVersion: 16,
  maps: [{
    id: 'invented-land', name: 'Invented Land', image: DOT, width: 1600, height: 400,
    hexGrid: {
      hexWidth: 0.1, originX: 0.05, originY: 0.1, cols: 10, rows: 3, mileage: 20,
      land: ['bbbbbwwwdd', 'bbbbbwwwdd', 'bbbbbwwwdd'],
      perilous: [{ name: 'Invented Wood', rating: 1, hexes: [[6, 1]] }],
    },
  }],
  landmarks: [{
    id: 'far-tower', name: 'The Far Tower', landDanger: 'dark', rumour: 'A tower, far away.', startLocation: 'foot',
    mapPosition: { map: 'invented-land', x: 0.95, y: 0.1 + 1.5 * 0.1 / Math.sqrt(3) * 4 },
    locations: [{ id: 'foot', name: 'The Foot of the Tower', arrival: 'Stones.', exits: [] }],
  }],
});

test('the map remembers where the company has been, and the hexes the player pins and writes on', async ({ page }) => {
  await createHero(page, 'Idis');
  await importFile(page, { name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await expect(page.getByText(/Imported/)).toBeVisible();
  await openTab(page, 'Places');

  // Put the company in the far west: that hex is now one it has been in.
  await page.getByRole('button', { name: /Mark where we are|Move us/ }).click();
  const map = page.locator('.world-map');
  const box = (await map.boundingBox())!;
  await map.click({ position: { x: box.width * 0.1, y: box.height * 0.5 } });
  await expect(page.locator('.world-map-overlay .hex.been')).toHaveCount(1);

  // Tap the wood (hex 6 of the middle row): what it is, and how far.
  await map.click({ position: { x: box.width * 0.7, y: box.height * 0.446 } });
  const card = page.locator('.hex-card');
  await expect(card.getByRole('heading', { name: 'Invented Wood' })).toBeVisible();
  await expect(card).toContainText('Wild Land.');
  await expect(card).toContainText('perilous area');
  await expect(card).toContainText(/\d+ hexes from the company/);
  await expect(card).toContainText('The company has not been here.');

  // Pin it and write a note there.
  await card.getByRole('button', { name: /Pin this hex/ }).click();
  await expect(page.locator('.world-map-overlay .hex.pinned')).toHaveCount(1);
  await card.getByRole('textbox').fill('Wolves at dusk');
  await card.getByRole('button', { name: 'Keep this note' }).click();
  await expect(card.getByRole('button', { name: 'Keep this note' })).toHaveCount(0);
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);

  // It is all still there after a reload, and the mark opens the card again.
  await page.reload();
  await openTab(page, 'Places');
  await expect(page.locator('.world-map-overlay .hex.been')).toHaveCount(1);
  const mark = page.locator('.hex-marks').getByRole('button', { name: /Invented Wood/ });
  await expect(mark).toContainText('Wolves at dusk');
  await mark.click();
  await expect(page.locator('.hex-card').getByRole('textbox')).toHaveValue('Wolves at dusk');
  await expect(page.locator('.hex-card').getByRole('button', { name: 'Take the pin out' })).toBeVisible();
  await page.waitForTimeout(300);
  await page.locator('.where-you-are').screenshot({ path: `e2e/screenshots/hexmemory-${test.info().project.name}.png` });
});
