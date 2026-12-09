import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createHero, openTab } from './helpers.ts';

// The app says it works offline: once it has been opened online, a browser
// with no network starts it cold, plays, and saves a backup. Only the
// production build has the service worker, so this runs where the suite
// runs against it (CI=1, as the deploy does).
const LANDMARKS = fileURLToPath(new URL('../examples/landmark-pack.example.json', import.meta.url));

test.skip(!process.env.CI, 'The service worker is only in the production build: run with CI=1.');

test('opened once online, the app starts and plays with the network off', async ({ page, context }) => {
  test.setTimeout(90_000);
  // Online: the first visit installs the service worker and its cache.
  await createHero(page, 'Wren');
  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles(LANDMARKS);
  await expect(page.getByRole('button', { name: 'Go to The Drowned Mill' })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.close();

  // Offline, and a cold start in a new tab.
  await context.setOffline(true);
  const off = await context.newPage();
  const failed: string[] = [];
  off.on('requestfailed', (r) => failed.push(r.url()));
  await off.goto('/');
  // Alone it starts in a fraction of a second; parallel workers on a busy
  // machine have taken it to several seconds.
  await expect(off.locator('.sheet')).toContainText('Wren', { timeout: 30_000 });

  // A roll, a landmark from the loaded pack, the Red Book, a backup.
  await off.getByRole('button', { name: 'Roll dice', exact: true }).click();
  await off.locator('.roll-cta').click();
  await expect(off.locator('.roll-verdict')).toBeVisible();
  await openTab(off, 'Places');
  await off.getByRole('button', { name: 'Go to The Drowned Mill' }).click();
  await expect(off.getByText('The Mill-yard').first()).toBeVisible();
  await openTab(off, 'Setup');
  const [download] = await Promise.all([off.waitForEvent('download'), off.getByRole('button', { name: 'Save a backup' }).click()]);
  const backup = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8')));
  expect(backup.chronicle.company[0].name).toBe('Wren');

  // Reopened, still offline: the roll is there once.
  await off.reload();
  await expect(off.locator('.sheet')).toBeVisible();
  await openTab(off, 'Chronicle');
  await expect(off.getByText(/Wren rolled/)).toHaveCount(1);
  // Nothing the app needs was fetched from the network and lost.
  expect(failed.filter((u) => new URL(u).origin === new URL(off.url()).origin)).toEqual([]);
});
