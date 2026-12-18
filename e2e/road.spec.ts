import { expect, test } from '@playwright/test';
import { createHero, openTab, importFile } from './helpers.ts';

// A journey over an invented map and hex grid: the real grid comes from the
// player's own Loremaster map and never enters the repo.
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

test('a journey: plan it on the hex map, march, meet events, arrive', async ({ page }) => {
  test.setTimeout(120_000);
  await createHero(page, 'Idis');
  await importFile(page, { name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await expect(page.getByText(/Imported/)).toBeVisible();
  await openTab(page, 'Journey');
  await expect(page.getByRole('heading', { name: 'The Road' })).toBeVisible();

  // Start in the far west of the middle row, then pick the tower's pin.
  const map = page.locator('.world-map');
  const box = (await map.boundingBox())!;
  await map.click({ position: { x: box.width * 0.1, y: box.height * 0.5 } });
  await page.getByRole('button', { name: 'The Far Tower' }).click();
  await expect(page.getByRole('heading', { name: 'To The Far Tower' })).toBeVisible();
  await expect(page.getByText(/Invented Wood \(peril 1\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Set out for The Far Tower' }).click();
  await expect(page.locator('.world-phase')).toContainText('On the road to The Far Tower');

  // March, events and Shadow tests until the road ends.
  for (let i = 0; i < 40; i++) {
    if (await page.getByRole('heading', { name: "Journey's end" }).isVisible()) break;
    const event = page.getByRole('button', { name: 'Roll for the event' });
    const well = page.getByRole('button', { name: 'It went well' });
    if (await event.isVisible()) await event.click();
    else if (await well.isVisible()) await well.click();
    else await page.locator('.roll-cta').first().click();
    await page.waitForTimeout(150);
  }
  await expect(page.getByRole('heading', { name: "Journey's end" })).toBeVisible();
  await page.locator('.roll-cta').first().click();
  await page.getByRole('button', { name: 'Arrive, and stop outside for now' }).click();

  // The company stands at the tower, and Places takes it from there.
  await expect(page.getByRole('button', { name: 'Go to The Far Tower' })).toBeVisible();
  // The map on Places remembers every hex the road took them through.
  expect(await page.locator('.where-you-are .world-map-overlay .hex.been').count()).toBeGreaterThan(5);
  await openTab(page, 'Journey');
  await expect(page.getByRole('button', { name: /Set out for/ })).toHaveCount(0);
});

test('going to a far landmark asks how: a journey, one Travel roll, or just go', async ({ page }) => {
  await createHero(page, 'Idis');
  await importFile(page, { name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await expect(page.getByText(/Imported/)).toBeVisible();
  await openTab(page, 'Places');

  // Mark the company in the far west.
  await page.getByRole('button', { name: /Mark where we are|Move us/ }).click();
  const map = page.locator('.world-map');
  const box = (await map.boundingBox())!;
  await map.click({ position: { x: box.width * 0.1, y: box.height * 0.5 } });
  await expect(page.locator('.place-card .place-meta')).toContainText('hexes away');

  // Far away: the book's three ways to get there.
  await page.getByRole('button', { name: 'Go to The Far Tower' }).click();
  await expect(page.getByRole('button', { name: /Journey there/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /One Travel roll/ })).toBeVisible();

  // A journey opens the Road with the way already planned.
  await page.getByRole('button', { name: /Journey there/ }).click();
  await expect(page.getByRole('heading', { name: 'To The Far Tower' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Set out for The Far Tower' })).toBeVisible();

  // Or just go.
  await openTab(page, 'Places');
  await page.getByRole('button', { name: 'Go to The Far Tower' }).click();
  await page.getByRole('button', { name: /Just go/ }).click();
  await expect(page.locator('.places-head h2')).toContainText('The Foot of the Tower');
});

test('a new company is asked where its story begins: its safe haven', async ({ page }) => {
  const pack = JSON.parse(PACK);
  pack.maps[0].havens = [{ name: 'Invented Inn', x: 0.15, y: 0.25, recommended: true, note: 'Where the invented roads cross.' }];
  await createHero(page, 'Idis');
  await importFile(page, { name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) });
  await expect(page.getByText(/Imported/)).toBeVisible();
  await openTab(page, 'Places');
  await expect(page.getByRole('heading', { name: 'Where does your story begin?' })).toBeVisible();
  await page.getByRole('button', { name: /Invented Inn/ }).click();
  await expect(page.getByRole('heading', { name: 'Where does your story begin?' })).toHaveCount(0);
  await expect(page.locator('.place-card .place-meta')).toContainText('hexes away');
  await expect(page.locator('.world-band')).toContainText('Invented Inn (home)');

  // Away from home, Places says where home is, and the way back needs no rolls.
  await page.getByRole('button', { name: 'Go to The Far Tower' }).click();
  await page.getByRole('button', { name: /Just go/ }).click();
  await page.getByRole('button', { name: /Leave/ }).first().click().catch(() => {});
  await openTab(page, 'Places');
  await expect(page.locator('.world-band')).toContainText('home Invented Inn');
  await expect(page.locator('.home-line')).toContainText('hexes away');
  await page.getByRole('button', { name: 'Just go home' }).click();
  await expect(page.locator('.world-band')).toContainText('Invented Inn (home)');
});

test('a company already on the map is still asked where home is, and can change it', async ({ page }) => {
  const pack = JSON.parse(PACK);
  pack.maps[0].havens = [
    { name: 'Invented Inn', x: 0.15, y: 0.25, recommended: true },
    { name: 'Second Hall', x: 0.5, y: 0.5 },
  ];
  await createHero(page, 'Idis');
  await importFile(page, { name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) });
  await expect(page.getByText(/Imported/)).toBeVisible();
  await openTab(page, 'Places');
  // Going somewhere first puts the company on the map before it has a home.
  await page.getByRole('button', { name: 'Go to The Far Tower' }).click();
  await page.getByRole('button', { name: /Leave The Far Tower/ }).click();
  await openTab(page, 'Places');

  await expect(page.getByRole('heading', { name: 'Where is home?' })).toBeVisible();
  await page.getByRole('button', { name: /Invented Inn/ }).click();
  await expect(page.locator('.world-band')).toContainText('home Invented Inn'); // chosen, but not moved

  await page.getByRole('button', { name: 'Change home…' }).click();
  await page.getByRole('button', { name: /Second Hall/ }).click();
  await expect(page.locator('.home-line')).toContainText('Home: Second Hall');
  await expect(page.locator('.world-band')).toContainText('home Second Hall');
});
