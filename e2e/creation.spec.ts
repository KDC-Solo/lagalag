import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// The beginner's path: load a culture pack from the welcome screen, then
// make a hero in the book's order. Uses the invented example pack — real
// cultures come from the player's own books and never enter the repo.
const EXAMPLE_PACK = fileURLToPath(new URL('../examples/culture-pack.example.json', import.meta.url));

test('a new player loads cultures first, then is walked through creation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'The road goes ever on.' })).toBeVisible();

  // Nothing to make a hero from yet: the step waits on the pack.
  await expect(page.getByRole('button', { name: 'Make your hero →' })).toBeDisabled();
  await page.getByLabel('Load a culture pack').setInputFiles(EXAMPLE_PACK);

  // Loading cultures before any hero exists goes straight into creation.
  const make = page.locator('.make');
  await expect(make.getByRole('heading', { name: 'Make a hero' })).toBeVisible();

  // 1 — Culture, with its blessing explained.
  await make.getByRole('button', { name: /Lantern-folk of the Example Vale/ }).click();
  await expect(make.locator('.make-rule-name', { hasText: 'Steady Flame' })).toBeVisible();
  await make.getByRole('button', { name: 'Then their measure →' }).click();

  // 2 — Attributes; derived stats are worked out from the culture's bases.
  await make.getByRole('button', { name: 'Row 1: Strength 4, Heart 5, Wits 5' }).click();
  await expect(make.locator('.make-derived')).toContainText('Endurance 23'); // 4 + 19
  await expect(make.locator('.make-derived')).toContainText('Hope 14'); // 5 + 9
  await expect(make.locator('.make-derived')).toContainText('Parry 16'); // 5 + 11
  // Solo play: TN is 18 minus the attribute.
  await expect(make.locator('.make-derived')).toContainText('Strength 14');
  await make.getByRole('button', { name: 'Then their skills →' }).click();

  // 3 — Skills: one Favoured pick.
  await make.getByRole('button', { name: 'Craft', exact: true }).click();
  await make.getByRole('button', { name: 'Then how they fight →' }).click();

  // 4 — Combat proficiencies: a family picked once isn't offered again.
  await make.getByRole('button', { name: 'Axes', exact: true }).first().click();
  const anyOther = make.locator('div').filter({ hasText: /^Any one other, at rank 1/ });
  await expect(anyOther.getByRole('button', { name: 'Axes', exact: true })).toHaveCount(0);
  await anyOther.getByRole('button', { name: 'Bows', exact: true }).click();
  await make.getByRole('button', { name: 'Then what marks them →' }).click();

  // 5 — Distinctive features.
  await make.getByRole('button', { name: 'Patient', exact: true }).click();
  await make.getByRole('button', { name: 'Steady', exact: true }).click();
  await make.getByRole('button', { name: 'Then their name →' }).click();

  // 6 — Name from the culture's lists, given + family.
  await make.getByText('Given names').click();
  await make.getByRole('button', { name: 'Dusk', exact: true }).click();
  await make.getByText('Family names').click();
  await make.getByRole('button', { name: 'Oilpot', exact: true }).click();
  await expect(make.getByLabel('Name')).toHaveValue('Dusk Oilpot');
  await make.getByLabel('Age').fill('30');
  await make.getByRole('button', { name: 'Then why they left home →' }).click();

  // 7 — Calling, its two Favoured skills and its feature's sub-choice.
  await expect(make.getByRole('button', { name: 'Take to the road' })).toBeDisabled();
  await make.getByRole('button', { name: /^Lamplighter/ }).click();
  await make.getByRole('button', { name: 'Travel', exact: true }).click();
  await make.getByRole('button', { name: 'Awareness', exact: true }).click();
  await make.getByRole('button', { name: 'Owls', exact: true }).click();
  await expect(make.getByText('Ready. They can take to the road.')).toBeVisible();
  await make.getByRole('button', { name: 'Take to the road' }).click();

  // The sheet carries what creation decided, including the blessing.
  const sheet = page.locator('.sheet');
  await expect(sheet).toContainText('Dusk Oilpot');
  await expect(sheet).toContainText('Lantern-folk of the Example Vale · Lamplighter · age 30 · Common');
  await expect(sheet.locator('.sheet-lore')).toContainText('Steady Flame');
  await expect(sheet.locator('.sheet-lore')).toContainText('The Guttering');
  await expect(sheet.getByRole('button', { name: 'Set Craft to rank 3' })).toHaveAttribute('aria-pressed', 'true');
});

test('the quick start still gets a player rolling without a pack', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Name your hero').fill('Idis');
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await expect(page.locator('.sheet')).toBeVisible();
});

test('starting a new campaign returns to the welcome screen with cultures kept', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Load a culture pack').setInputFiles(EXAMPLE_PACK);
  await page.locator('.make').getByRole('button', { name: 'Back' }).click();
  await page.getByLabel('Name your hero').fill('Temp');
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await expect(page.locator('.sheet')).toBeVisible();

  // Reachable from the Company page while the other tabs are gated.
  await page.getByRole('button', { name: 'Start a new campaign…' }).click();
  await page.getByRole('button', { name: 'Clear campaign, keep my content' }).click();

  await expect(page.getByRole('heading', { name: 'The road goes ever on.' })).toBeVisible();
  await expect(page.getByText('1 culture loaded')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make your hero →' })).toBeEnabled();
});
