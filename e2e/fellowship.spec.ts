import { expect, test } from '@playwright/test';
import { createHero, openTab } from './helpers.ts';

// The Fellowship tab shows itself only when the company can rest: after an
// adventure, with nothing under way, and not again until the next one.
const PACK = JSON.stringify({
  format: 'wayfarer-export',
  schemaVersion: 16,
  landmarks: [
    {
      id: 'invented-cairn',
      name: 'The Invented Cairn',
      landDanger: 'border',
      rumour: 'A heap of stones on a hill.',
      startLocation: 'top',
      locations: [{ id: 'top', name: 'The Hilltop', arrival: 'Wind, and grey stones.', exits: [] }],
    },
  ],
});

test('the Fellowship tab appears after an adventure, rests the company, and goes again', async ({ page }) => {
  await createHero(page, 'Idis');
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await expect(nav.getByRole('button', { name: 'Fellowship', exact: true })).toHaveCount(0);

  await openTab(page, 'Places');
  await page.getByLabel('Load a landmark pack').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await page.getByRole('button', { name: 'Go to The Invented Cairn' }).click();
  await expect(nav.getByRole('button', { name: 'Fellowship', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /Leave The Invented Cairn/ }).click();

  await expect(page.locator('.world-phase')).toContainText('Adventuring Phase · Between places');
  await openTab(page, 'Fellowship');
  await expect(page.getByText(/That rest is the Fellowship Phase/)).toBeVisible();
  await page.getByRole('button', { name: 'Rest: begin the Fellowship Phase' }).click();
  await expect(page.locator('.world-phase')).toContainText('Fellowship Phase · Resting between adventures');

  // Walk the hero's turn: two prompts and two recovery steps.
  const turn = page.locator('.roll-panel').first();
  for (let i = 0; i < 6; i++) {
    const finish = page.getByRole('button', { name: 'Finish phase' });
    if (await finish.isVisible()) break;
    await turn.getByRole('button', { name: /^(Continue|Apply)/ }).first().click();
    await page.waitForTimeout(300);
  }
  // Experience: count what happened, add the points, spend them on a rank.
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'One more: Complete a meaningful journey' }).click();
  await page.getByRole('button', { name: 'Add 8 Skill and 0 Adventure points' }).click();
  await expect(page.locator('.xp-pools')).toContainText('8 Skill points');
  // Only what 8 points can buy is offered: a skill from rank 1 to 2 (core p.119).
  const affordable = page.locator('.xp-row:not(.blocked)');
  await expect(affordable.first()).toContainText('Raise to 2 · 8');
  const skill = (await affordable.first().locator('.xp-name').textContent())!;
  await affordable.first().getByRole('button').click();
  await expect(page.locator('.xp-pools')).toContainText('0 Skill points');
  await expect(page.locator('.xp-row', { hasText: skill })).toContainText('Already raised during this rest');
  await page.getByRole('button', { name: 'Finish phase' }).click();
  await page.getByRole('button', { name: /Save & done/ }).click();
  await expect(page.locator('.world-phase')).toContainText('Adventuring Phase · Between places');

  // Rested: the tab goes once the player moves on, until the next adventure.
  await openTab(page, 'Places');
  await expect(nav.getByRole('button', { name: 'Fellowship', exact: true })).toHaveCount(0);
});
