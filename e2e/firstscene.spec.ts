import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { openTab } from './helpers.ts';

// The quick start's first scene: no packs, a situation, a choice in plain
// words, a roll (the app's or the player's own dice), what came of it, an
// optional question to the Oracle, and where to go next — all saved.
const CULTURES = fileURLToPath(new URL('../examples/culture-pack.example.json', import.meta.url));

async function quickStart(page: Page, name = 'Wren') {
  await page.goto('/');
  await page.getByLabel('Name your hero').fill(name);
  await page.getByRole('button', { name: 'Start playing →' }).click();
  const scene = page.getByRole('region', { name: 'Your first scene' });
  await expect(scene).toContainText('A Cart in the Ford');
  return scene;
}

test('a first scene with no packs: choose, roll, see what came of it, ask the Oracle, and find it all in the Red Book', async ({ page }) => {
  const scene = await quickStart(page);
  await expect(page.locator('.sheet-sample')).toContainText('Sample hero');
  await page.screenshot({ path: `e2e/screenshots/firstscene-${test.info().project.name}.png`, fullPage: true });

  await scene.getByRole('button', { name: /Wade in and heave the wheel free/ }).click();
  await expect(scene).toContainText('roll Athletics');
  await scene.locator('.roll-cta').click();
  await expect(scene.locator('.roll-verdict')).toBeVisible();
  // Either way the story goes on, and says what it cost.
  const won = (await scene.locator('.roll-verdict').textContent())!.includes('uccess');
  await expect(scene).toContainText(won ? 'comes free' : 'soaked and bruised');
  await expect(scene).toContainText(won ? 'A success.' : 'loses 2 Endurance');

  // The Oracle, with the scene's question ready; only a logged answer is kept.
  await scene.screenshot({ path: `e2e/screenshots/firstscene-after-${test.info().project.name}.png` });
  await expect(scene.getByLabel(/Question/)).toHaveValue('Is the village over the hill safe tonight?');
  await scene.getByRole('button', { name: '🔮 Ask' }).click();
  await scene.getByLabel(/Interpretation/).fill('The carter seems sure of it.');
  await scene.getByRole('button', { name: 'Log it' }).click();
  await scene.getByRole('button', { name: 'Finish the scene' }).click();
  await expect(scene).toContainText('That was a scene');

  // A reload keeps the scene where it was, and the hero labelled a sample.
  await page.reload();
  await expect(page.locator('.sheet-sample')).toContainText('Sample hero');
  await expect(scene).toContainText('That was a scene');

  await scene.getByRole('button', { name: 'Read The Red Book' }).click();
  const book = page.locator('main');
  await expect(book).toContainText('A Cart in the Ford. Late in the afternoon');
  await expect(book).toContainText(/Wren rolled Athletics/);
  await expect(book).toContainText(won ? 'comes free' : 'soaked and bruised');
  await expect(book).toContainText('The carter seems sure of it.');
  await expect(book).toContainText('That was a scene');

  // Closed, it stays closed.
  await openTab(page, 'Company');
  await scene.getByRole('button', { name: 'Close' }).click();
  await expect(scene).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.sheet')).toBeVisible();
  await expect(scene).toHaveCount(0);
});

test('the scene with the player\'s own dice: a failure costs Endurance once, and the story goes on', async ({ page }) => {
  const scene = await quickStart(page);
  await openTab(page, 'Setup');
  await page.getByLabel('Who rolls').selectOption('player-rolls');
  await openTab(page, 'Company');

  await scene.getByRole('button', { name: /Do something else/ }).click();
  await scene.getByLabel(/What does Wren do/).fill('I lever the wheel with a branch');
  await scene.getByLabel('The skill it needs').selectOption('Craft');
  await scene.getByRole('button', { name: 'Roll for it' }).click();
  await expect(scene).toContainText('I lever the wheel with a branch: roll Craft');
  await scene.locator('.roll-cta').click();
  await scene.getByRole('button', { name: 'Feat die 1', exact: true }).click();
  for (;;) {
    const die = scene.getByRole('button', { name: 'Success die 1', exact: true });
    if (!(await die.isVisible())) break;
    await die.click();
  }
  await scene.getByRole('button', { name: 'Record this roll' }).click();
  await expect(scene).toContainText('What you try does not work');
  await expect(scene).toContainText('Wren loses 2 Endurance');
  await expect(page.locator('.sheet')).toContainText('22');

  // A reload neither rolls again nor takes Endurance twice.
  await page.reload();
  await expect(scene).toContainText('What you try does not work');
  await expect(scene.locator('.roll-cta')).toHaveCount(0);
  await openTab(page, 'Chronicle');
  await expect(page.getByText('Wren: endurance 24 → 22')).toHaveCount(1);
});

test('an experienced player leaves the scene at once and has the sheet', async ({ page }) => {
  const scene = await quickStart(page);
  await scene.getByRole('button', { name: 'Leave this scene' }).click();
  await expect(scene).toHaveCount(0);
  await expect(page.locator('.sheet')).toContainText('Wren');
  await page.reload();
  await expect(page.locator('.sheet')).toBeVisible();
  await expect(scene).toHaveCount(0);
});

test('at the end, making your own hero asks for the culture pack, right there', async ({ page }) => {
  const scene = await quickStart(page);
  await scene.getByRole('button', { name: /Talk the carter/ }).click();
  await scene.locator('.roll-cta').click();
  await scene.getByRole('button', { name: 'Finish the scene' }).click();
  await expect(scene).toContainText('Lagalag can\'t include the publisher\'s text');
  await scene.getByLabel('Load your culture pack').setInputFiles(CULTURES);
  await scene.getByRole('button', { name: 'Make your own hero →' }).click();
  await expect(page.locator('.make')).toBeVisible();
});

test('the welcome screen offers all three ways in, and says what the book\'s way needs', async ({ page }) => {
  await page.goto('/');
  const paths = page.getByRole('region', { name: 'Ways to begin' });
  await expect(paths.getByRole('heading')).toHaveText(['Try a first scene', 'Make your hero, step by step', 'Bring a hero you have']);
  await expect(paths.getByRole('button', { name: 'Make your hero →' })).toBeDisabled();
  await expect(paths).toContainText('culture pack');
  await expect(paths.getByLabel('Load packs')).toBeAttached();
  await page.screenshot({ path: `e2e/screenshots/welcome-${test.info().project.name}.png`, fullPage: true });
});
