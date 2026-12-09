import { expect, test, type Page } from '@playwright/test';
import { createHero, openDice, openTab } from './helpers.ts';

// Dice the player rolls at the table are entered face by face, shown back,
// and recorded only when the player says so: a mis-tap can be taken back,
// and a roll given up leaves nothing behind.

async function whoRolls(page: Page, mode: 'player-rolls' | 'hybrid') {
  await openTab(page, 'Setup');
  await page.getByLabel('Who rolls').selectOption(mode);
  await openTab(page, 'Company');
  await openDice(page);
}

/** Taps a Feat die, then Success dice from `faces` until every die is in. */
async function enter(page: Page, feat: string, faces: number[]) {
  const panel = page.locator('.roll-panel-main');
  const name = feat === 'Rune' ? 'Gandalf rune' : feat === 'Eye' ? 'Eye of Sauron' : `Feat die ${feat}`;
  await panel.getByRole('button', { name, exact: true }).click();
  for (const f of faces) {
    const pick = panel.getByRole('button', { name: `Success die ${f}`, exact: true });
    if (!(await pick.isVisible())) break;
    await pick.click();
  }
}

test('physical dice are reviewed, corrected or given up before anything is recorded', async ({ page }) => {
  await createHero(page, 'Idis');
  await whoRolls(page, 'player-rolls');
  const panel = page.locator('.roll-panel-main');
  const rolls = async () => {
    await openTab(page, 'Chronicle');
    const n = await page.getByText(/Idis rolled/).count();
    await openTab(page, 'Company');
    await openDice(page);
    return n;
  };

  // Every die in: shown back with what it reads as, and nothing recorded yet.
  await panel.locator('.roll-cta').click();
  await enter(page, '8', [4, 2, 2, 2, 2, 2]);
  const record = panel.getByRole('button', { name: 'Record this roll' });
  await expect(record).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Take back Feat die 8' })).toBeVisible();
  const preview = panel.locator('.roll-preview');
  const before = await preview.textContent();
  await panel.screenshot({ path: `e2e/screenshots/physical-review-${test.info().project.name}.png` });
  expect(before).toMatch(/That reads as (Success|Failure|Great success|Extraordinary success): \d+ against TN \d+/);

  // A mis-tapped die taken back and entered again: the reading follows.
  await panel.getByRole('button', { name: 'Take back Success die 4' }).click();
  await expect(record).toHaveCount(0);
  await panel.getByRole('button', { name: 'Success die 1', exact: true }).click();
  await expect(record).toBeVisible();
  await expect(preview).not.toHaveText(before!);

  // Given up: back to the start, nothing in the Red Book.
  await panel.getByRole('button', { name: 'Cancel this roll' }).click();
  await expect(panel.locator('.roll-cta')).toBeVisible();
  expect(await rolls()).toBe(0);

  // Recorded: once, however the page is left afterwards.
  await panel.locator('.roll-cta').click();
  await enter(page, 'Rune', [6, 6, 6, 6, 6, 6]);
  await expect(panel.locator('.roll-preview')).toContainText('the rune is a success whatever the total');
  await panel.getByRole('button', { name: 'Record this roll' }).click();
  await expect(panel.locator('.roll-verdict')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Record this roll' })).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.sheet')).toBeVisible();
  expect(await rolls()).toBe(1);
});

test('hybrid: the app\'s Success dice stay as rolled while the Feat die is corrected', async ({ page }) => {
  await createHero(page, 'Idis');
  await whoRolls(page, 'hybrid');
  const panel = page.locator('.roll-panel-main');
  await panel.locator('.roll-cta').click();
  const appDice = panel.locator('.roll-entered .die-chip.success');
  const rolled = await appDice.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  await panel.getByRole('button', { name: 'Feat die 3', exact: true }).click();
  await panel.getByRole('button', { name: 'Take back Feat die 3' }).click();
  await panel.getByRole('button', { name: 'Feat die 10', exact: true }).click();
  // The app rolled once: the same Success dice, and none of them can be taken back.
  expect(await appDice.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(rolled);
  await expect(panel.getByRole('button', { name: /Take back Success die/ })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Record this roll' }).click();
  await expect(panel.locator('.roll-verdict')).toBeVisible();
});
