import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createHero, importFile, openTab } from './helpers.ts';

// A campaign part-way through — packs loaded, a landmark visit and a tale
// chapter under way, a fight begun, rolls in the Red Book — saved to a
// backup and restored into a browser that has never seen it. Then a bad
// backup is refused without touching what is there. Invented examples only.
const LANDMARKS = fileURLToPath(new URL('../examples/landmark-pack.example.json', import.meta.url));
const TALE = fileURLToPath(new URL('../examples/tale-pack.example.json', import.meta.url));

test('a backup brings the whole campaign back in a fresh browser, and a bad one changes nothing', async ({ page, browser }) => {
  test.setTimeout(90_000);
  await createHero(page, 'Wren');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles(LANDMARKS);
  await importFile(page, TALE);
  await expect(page.getByText(/1 tale\b/)).toBeVisible();

  // The tale begun, the mill reached: chapter 2, and a visit under way.
  await openTab(page, 'Places');
  await page.locator('.tale-panel').getByRole('button', { name: /Begin The Lamplighter's Errand/ }).click();
  await page.getByRole('button', { name: 'Go to The Drowned Mill' }).click();
  await page.locator('.tale-aside').getByRole('button', { name: 'Go on with the tale' }).click();
  await expect(page.locator('.tale-aside')).toContainText('The Empty Store');

  // A roll in the Red Book, and a fight begun.
  await openTab(page, 'Company');
  await page.getByRole('button', { name: 'Roll dice', exact: true }).click();
  await page.locator('.roll-cta').click();
  await expect(page.locator('.roll-verdict')).toBeVisible();
  await openTab(page, 'Combat');
  await page.getByLabel('Name this fight').fill('Rats in the mill');
  await page.getByText('A foe from a stat block').click();
  await page.getByLabel('Name', { exact: true }).fill('Invented Rat');
  await page.getByLabel('Attack name').fill('Bite');
  await page.getByRole('button', { name: 'Add this foe' }).click();
  await page.getByLabel('Opening volleys').fill('0');
  await page.getByRole('button', { name: 'Begin the fight' }).click();
  await expect(page.locator('.battle-head h2')).toHaveText('Rats in the mill');

  await openTab(page, 'Setup');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup' }).click()]);
  const text = await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));

  // A browser that has never seen this campaign.
  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto('/');
  other.once('dialog', (d) => void d.accept());
  await other.getByLabel('Restore a backup').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  // A whole campaign, packs and all, can take a while on a busy machine.
  await expect(other.getByText('Everything restored from your backup file.')).toBeVisible({ timeout: 20_000 });

  const checkCampaign = async () => {
    await expect(other.locator('.roster-tab')).toHaveText(['Wren']);
    await openTab(other, 'Places');
    await expect(other.locator('.tale-aside')).toContainText('The Empty Store');
    await expect(other.getByText('The Mill-yard').first()).toBeVisible();
    await openTab(other, 'Combat');
    await expect(other.locator('.battle-head h2')).toHaveText('Rats in the mill');
    await expect(other.locator('.combatant.foe-side')).toContainText('Invented Rat');
    await openTab(other, 'Chronicle');
    await expect(other.getByText(/Wren rolled/)).toHaveCount(1);
    await openTab(other, 'Company');
  };
  await checkCampaign();

  // A backup with a broken part: refused, and nothing on the device changes.
  const broken = JSON.parse(text);
  broken.chronicle.company = [];
  broken.landmarks.push({ id: 'broken', name: 'A landmark with nothing in it' });
  await openTab(other, 'Setup');
  other.once('dialog', (d) => void d.accept());
  await other.getByLabel('Load a file').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(broken)) });
  await expect(other.locator('.toast, [role="alert"]').first()).toBeVisible();
  await expect(other.getByText('Everything restored from your backup file.')).toHaveCount(0);
  await other.reload();
  await expect(other.locator('.sheet')).toBeVisible();
  await checkCampaign();
  await fresh.close();
});
