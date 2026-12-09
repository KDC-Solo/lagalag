import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createHero, importFile, openTab } from './helpers.ts';

// A journey with no map pack: the player reads the way off their own paper
// map (hexes and lands), and the Road runs it by its usual rules, through a
// reload, to an arrival that can go straight into the landmark.
const LANDMARKS = fileURLToPath(new URL('../examples/landmark-pack.example.json', import.meta.url));

async function walk(page: Page) {
  for (let i = 0; i < 60; i++) {
    if (await page.getByRole('heading', { name: "Journey's end" }).isVisible()) return;
    const event = page.getByRole('button', { name: 'Roll for the event' });
    const well = page.getByRole('button', { name: 'It went well' });
    if (await event.isVisible()) await event.click();
    else if (await well.isVisible()) await well.click();
    else await page.locator('.roll-cta').first().click();
    await page.waitForTimeout(150);
  }
}

test('a journey from the paper map: counted by hand, walked by the rules, and straight into the landmark', async ({ page }) => {
  test.setTimeout(120_000);
  await createHero(page, 'Wren');
  await page.getByRole('button', { name: 'Leave this scene' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export character' }).click()]);
  const file = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8')));
  await importFile(page, { name: 'odo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...file, hero: { ...file.hero, name: 'Odo' } })) });
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles(LANDMARKS);

  // No map pack: the Road offers to load one, or to read the way off paper.
  await openTab(page, 'Journey');
  await expect(page.getByLabel('Load your map pack')).toBeAttached();
  await page.getByLabel('Setting out from').fill('The Invented Inn');
  await page.getByLabel('Going to').selectOption({ label: 'The Drowned Mill' });
  await page.getByLabel('Stretch 1: hexes').fill('2');
  await page.getByLabel('Stretch 1: land').selectOption('border');
  await page.getByRole('button', { name: 'Add a stretch in other land' }).click();
  await page.getByLabel('Stretch 2: hexes').fill('3');
  await page.getByLabel('Stretch 2: land').selectOption('wild');
  await expect(page.locator('.road-facts').first()).toContainText('5 hexes, about 100 miles');
  await page.screenshot({ path: `e2e/screenshots/paperroad-plan-${test.info().project.name}.png`, fullPage: true });
  await expect(page.getByLabel('Odo: Guide').or(page.getByLabel('Wren: Guide')).first()).toBeVisible();
  await page.getByRole('button', { name: 'Set out for The Drowned Mill' }).click();
  await expect(page.locator('.world-phase')).toContainText('On the road to The Drowned Mill');
  await expect(page.getByRole('img', { name: /0 of 5 hexes from The Invented Inn to The Drowned Mill/ })).toBeVisible();

  // Under way, a reload keeps the journey where it was.
  await page.reload();
  await expect(page.locator('.sheet')).toBeVisible();
  await openTab(page, 'Journey');
  await expect(page.getByRole('heading', { name: 'To The Drowned Mill' })).toBeVisible();

  await page.screenshot({ path: `e2e/screenshots/paperroad-walk-${test.info().project.name}.png` });
  await walk(page);
  await expect(page.getByRole('heading', { name: "Journey's end" })).toBeVisible();
  await page.locator('.roll-cta').first().click();
  await page.locator('.roll-cta').first().click();
  await page.getByRole('button', { name: 'Arrive, and go in at The Drowned Mill' }).click();

  // Places opens on the visit itself, begun with the arrival.
  await expect(page.getByText('She looks up as you come near')).toBeVisible();
  await openTab(page, 'Journey');
  await expect(page.getByLabel('Setting out from')).toHaveValue('The Drowned Mill');
  await openTab(page, 'Chronicle');
  await expect(page.getByText(/The company sets out from The Invented Inn for The Drowned Mill: 5 hexes/)).toBeVisible();
  await expect(page.getByText(/The company arrives at The Drowned Mill/)).toHaveCount(1);
  await expect(page.getByText(/The company comes to The Drowned Mill/)).toHaveCount(1);
});
