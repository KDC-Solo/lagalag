import { expect, test } from '@playwright/test';
import { createHero, importFile, openTab } from './helpers.ts';

// Phone (390 × 844) and tablet (768 × 1024), as the audit of 85668c8 checked
// them: every section reachable with its name whole, a fifth hero picked,
// a physical roll entered, the dice drawer closed by its one close button
// (focus coming back), and the next battle action in reach — with no
// sideways scroll of the page.

for (const [width, height] of [[390, 844], [768, 1024]] as const) {
  test(`at ${width} × ${height}: sections, five heroes, own dice, the drawer and battle`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await createHero(page, 'Ottarr');
    await page.getByRole('button', { name: 'Leave this scene' }).click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export character' }).click()]);
    const file = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8')));
    const as = (name: string) => ({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...file, hero: { ...file.hero, name } })) });
    await importFile(page, ['A Long-Named Second Hero', 'Third', 'Fourth', 'Fifth'].map(as));

    // Every tab is in sight with its whole name, before any is touched (on a
    // phone too: a sideways strip hid the last ones past the edge), and opens.
    const nav = page.getByRole('navigation', { name: 'Sections' });
    const navBox = (await nav.boundingBox())!;
    for (const tab of await nav.getByRole('button').all()) {
      await expect(tab).toBeInViewport({ ratio: 1 });
      const box = (await tab.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(navBox.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(navBox.x + navBox.width + 1);
    }
    expect((await nav.boundingBox())!.height).toBeLessThan(width < 640 ? 100 : 60); // two lines at most on a phone
    for (const tab of await nav.getByRole('button').all()) {
      await tab.click();
      await expect(tab).toHaveAttribute('aria-current', 'page');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await expect(page.getByRole('group', { name: 'Text size' }).getByRole('button', { name: 'Larger text' })).toBeInViewport();

    // The fifth hero, picked from the tabs.
    await openTab(page, 'Company');
    await page.locator('.roster-tab', { hasText: 'Fifth' }).click();
    await expect(page.locator('.sheet h3')).toHaveText('Fifth');

    // A physical roll in the drawer, then the drawer's one close button.
    await openTab(page, 'Setup');
    await page.getByLabel('Who rolls').selectOption('player-rolls');
    await openTab(page, 'Company');
    await page.getByRole('button', { name: 'Roll dice', exact: true }).click();
    const drawer = page.getByRole('complementary', { name: 'Dice' });
    await drawer.locator('.roll-cta').click();
    await drawer.getByRole('button', { name: 'Feat die 7', exact: true }).click();
    for (;;) {
      const die = drawer.getByRole('button', { name: 'Success die 3', exact: true });
      if (!(await die.isVisible())) break;
      await die.click();
    }
    await expect(drawer.getByRole('button', { name: 'Record this roll' })).toBeInViewport();
    await drawer.getByRole('button', { name: 'Record this roll' }).click();
    await expect(page.getByRole('button', { name: 'Put the dice away' })).toHaveCount(1);
    await page.getByRole('button', { name: 'Put the dice away' }).click();
    await expect(drawer).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Roll dice', exact: true })).toBeFocused();

    // Escape closes it too.
    await page.getByRole('button', { name: 'Roll dice', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);

    // A battle of five: the first action is in reach.
    await openTab(page, 'Combat');
    await page.getByLabel('Name this fight').fill('Five at the ford');
    await page.getByText('A foe from a stat block').click();
    await page.getByLabel('Name', { exact: true }).fill('Test Orc');
    await page.getByLabel('Attack name').fill('Jagged Blade');
    await page.getByRole('button', { name: 'Add this foe' }).click();
    await page.getByLabel('Opening volleys').fill('0');
    await page.getByRole('button', { name: 'Begin the fight' }).click();
    await expect(page.locator('.combatant.hero-side')).toHaveCount(5);
    const fight = page.getByRole('button', { name: 'Fight!' });
    await fight.scrollIntoViewIfNeeded();
    await expect(fight).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `e2e/screenshots/responsive-battle-${width}.png` });
  });
}
