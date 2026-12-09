import { expect, test } from '@playwright/test';
import { createHero, openTab } from './helpers.ts';

// When the browser refuses to save (its storage for the site is full), the
// player is told, and what was saved before stays as it was: the chronicle
// and its log entry are kept together or not at all.

test('a save the browser refuses is reported, and nothing half-saved is kept', async ({ page }) => {
  await createHero(page, 'Wren');
  // From now on the browser refuses to add to the log, as a full disk would.
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    (window as unknown as { restoreAdd: () => void }).restoreAdd = () => {
      IDBObjectStore.prototype.add = add;
    };
    IDBObjectStore.prototype.add = function () {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    };
  });

  await page.getByRole('button', { name: 'Roll dice', exact: true }).click();
  await page.locator('.roll-cta').click();
  await expect(page.locator('.toast-error')).toContainText("That change was not saved: this browser's storage for Lagalag is full");

  // The roll and the chronicle change that went with it were both left out.
  await page.evaluate(() => (window as unknown as { restoreAdd: () => void }).restoreAdd());
  await page.reload();
  await expect(page.locator('.sheet')).toBeVisible();
  await openTab(page, 'Chronicle');
  await expect(page.getByText(/Wren rolled/)).toHaveCount(0);
  await expect(page.getByText('Wren joined the company')).toBeVisible();
});
