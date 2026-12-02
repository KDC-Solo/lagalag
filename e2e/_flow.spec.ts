import { test, expect } from '@playwright/test';
test('what you see after naming a hero', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto('/');
  await page.getByLabel('Name your hero').fill('Beran of Bree');
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await expect(page.locator('.sheet')).toBeVisible();
  await page.mouse.move(0,0); await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/flow-landing.png', fullPage: true });
});
