import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createHero, importFile, openTab } from './helpers.ts';

// A company of five read at a glance, and the hero who acts chosen where the
// roll is, at a landmark, without going back to the Company tab.
const LANDMARKS = fileURLToPath(new URL('../examples/landmark-pack.example.json', import.meta.url));

test('five heroes at a glance; the one who tries is picked at the landmark itself', async ({ page }) => {
  test.setTimeout(90_000);
  await createHero(page, 'Ottarr');
  await page.getByRole('button', { name: 'Leave this scene' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export character' }).click()]);
  const file = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8')));
  const as = (name: string, lore: number) => ({
    name: `${name}.json`, mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...file, hero: { ...file.hero, name, skills: { ...file.hero.skills, Lore: lore } } })),
  });
  await importFile(page, [as('Invented Sage', 3), as('Second', 0), as('Third', 1), as('Fourth', 1)]);
  await openTab(page, 'Company');

  // One row a hero, with their numbers and how they are; a name opens the sheet.
  const glance = page.locator('.company-glance');
  await expect(glance.locator('tbody tr')).toHaveCount(5);
  await expect(glance.locator('tbody tr').first()).toContainText('24/24');
  await expect(glance.locator('tbody tr').first()).toContainText('Well');
  await glance.screenshot({ path: `e2e/screenshots/glance-${test.info().project.name}.png` });
  await glance.getByRole('button', { name: 'Third' }).click();
  await expect(page.locator('.sheet h3')).toHaveText('Third');

  // At the mill, the old tales want Lore: each hero shows their rank, and the best is marked.
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles(LANDMARKS);
  await page.getByRole('button', { name: 'Go to The Drowned Mill' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /old tales of the vale/ }).click();
  const who = page.getByRole('group', { name: 'Who tries?' });
  await expect(who.getByRole('button')).toHaveCount(5);
  await expect(who.getByRole('button', { name: /Invented Sage/ })).toContainText('Lore 3 · best');
  await expect(who.getByRole('button', { name: /Third/ })).toHaveAttribute('aria-pressed', 'true');
  await who.screenshot({ path: `e2e/screenshots/actor-${test.info().project.name}.png` });
  await who.getByRole('button', { name: /Invented Sage/ }).click();
  await expect(page.locator('.visit-try .roll-panel-main h3')).toHaveText('Roll for Invented Sage');
  await page.locator('.visit-try .roll-cta').click();
  await expect(who).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue' }).click();
  await openTab(page, 'Chronicle');
  await expect(page.getByText(/Invented Sage rolled Lore/)).toHaveCount(1);
});
