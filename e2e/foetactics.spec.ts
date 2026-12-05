import { expect, test } from '@playwright/test';
import { createHero, importFile, openTab } from './helpers.ts';

// The foes' choices, made by the app at the chosen difficulty. An invented
// foe; the abilities' names are game terms, their wording our own.
const PACK = JSON.stringify({
  format: 'lagalag',
  schemaVersion: 16,
  bestiary: [
    {
      id: 'b1', name: 'Invented Gloomstalker', attributeLevel: 4, endurance: 16, might: 1, hate: 4, parry: 2, armour: 2,
      attacks: [{ name: 'Fangs', rating: 3, damage: 5, injury: 16, special: 'Pierce' }],
      fellAbilities: 'Sly, Grim. Fierce: a die and a better roll. Denizen of the Dark: better unseen. Odd Habit: something only you can play.',
    },
  ],
});

test('foes spend Hate by the book on their own, and the difficulty can change mid-fight', async ({ page }) => {
  await createHero(page, 'Wren');
  await importFile(page, { name: 'foes.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await openTab(page, 'Combat');
  await page.getByLabel('Foes from your bestiary').selectOption({ label: 'Invented Gloomstalker' });
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByLabel('Opening volleys').fill('0');
  await page.getByRole('button', { name: 'Begin the fight' }).click();

  // The card says which abilities the app plays.
  const card = page.locator('.combatant.foe-side');
  await card.getByText(/What it can do · the app plays 2 of 3/).click();
  await expect(card.locator('.fell-list .is-yours')).toContainText('Odd Habit');

  // By the book, no checkbox: it spends Hate on Fierce by itself.
  await page.getByRole('button', { name: /^Open/ }).click();
  await page.getByRole('button', { name: 'Fight!' }).click();
  await page.getByRole('button', { name: /^Something else/ }).click();
  await page.getByLabel('What do you do?').fill('I hold my ground');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(/spends 1 Hate \(Fierce/)).toBeVisible();
  await expect(page.getByText(/Its roll is Favoured \(Fierce\)/)).toBeVisible();
  await expect(page.getByText('By the book: it spends 1 of its 4 Hate.')).toBeVisible();

  // Gentle: it holds back. The darkness, marked, still favours it.
  await page.getByText(/Foes fight: By the book/).click();
  await page.getByRole('radio', { name: /Gentle/ }).click();
  await expect(page.getByText('Gentle: it keeps its 4 Hate.')).toBeVisible();
  await expect(page.getByText(/Its roll is Favoured/)).toHaveCount(0);
  // The fight is saved before the box shows ticked, so click and wait.
  await page.getByLabel('It is dark').click();
  await page.locator('.battle').screenshot({ path: `e2e/screenshots/foe-tactics-${test.info().project.name}.png` });
  await expect(page.getByLabel('It is dark')).toBeChecked();
  await expect(page.getByText(/Its roll is Favoured \(the dark is its home\)/)).toBeVisible();

  // The choice is saved with the fight.
  await page.reload();
  await openTab(page, 'Combat');
  await expect(page.getByText(/Foes fight: Gentle/)).toBeVisible();
});
