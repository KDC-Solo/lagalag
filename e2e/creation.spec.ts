import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// The beginner's path: load a culture pack from the welcome screen, then
// make a hero in the book's order. Uses the invented example pack — real
// cultures come from the player's own books and never enter the repo.
const EXAMPLE_PACK = fileURLToPath(new URL('../examples/culture-pack.example.json', import.meta.url));
const DOT_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('a new player loads cultures first, then is walked through creation', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'The road goes ever on.' })).toBeVisible();

  // Nothing to make a hero from yet: the step waits on the pack.
  await expect(page.getByRole('button', { name: 'Make your hero →' })).toBeDisabled();
  await page.getByLabel('Load packs').setInputFiles(EXAMPLE_PACK);

  // Loading cultures before any hero exists goes straight into creation.
  const make = page.locator('.make');
  await expect(make.getByRole('heading', { name: 'Make a hero' })).toBeVisible();

  // The sheet fills in as the choices are made: beside the steps on a
  // wide screen, a page of its own on a phone.
  const draft = page.getByRole('complementary', { name: 'Your sheet so far' });
  if (!isMobile) await expect(draft).toContainText('Your sheet starts filling in');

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

  // The sheet now shows what that row makes. It teaches as the real one
  // does, but nothing on it changes: that waits for the finished hero.
  if (isMobile) await make.getByRole('button', { name: 'See your sheet' }).click();
  await expect(draft.getByRole('button', { name: 'Strength: Target Number 14, rating 4' })).toBeVisible();
  await expect(draft.locator('.pool.tone-endurance .pool-now')).toHaveText('23');
  await expect(draft.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await expect(draft.getByRole('img', { name: 'Lore: rank 1', exact: true })).toBeVisible();
  await draft.getByRole('button', { name: 'Hope 14 of 14' }).click();
  const hopeNote = page.getByRole('dialog', { name: 'Hope 14 of 14' });
  await expect(hopeNote).toContainText('Once your hero takes to the road');
  await expect(hopeNote.getByRole('button', { name: 'Increase Hope' })).toHaveCount(0);
  await hopeNote.getByRole('button', { name: 'Done' }).click();
  if (isMobile) {
    await draft.getByRole('button', { name: 'Back to the steps' }).click();
    await expect(draft).toBeHidden();
  }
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

  // 5 — Distinctive features, each with its description.
  await expect(make.getByRole('button', { name: /^Patient/ })).toContainText('An invented description of patient.');
  await make.getByRole('button', { name: /^Patient/ }).click();
  await make.getByRole('button', { name: /^Steady/ }).click();
  await make.getByRole('button', { name: 'Then their name →' }).click();

  // 6 — Name from the culture's lists, given + family.
  await make.getByText('Given names').click();
  await make.getByRole('button', { name: 'Dusk', exact: true }).click();
  await make.getByText('Family names').click();
  await make.getByRole('button', { name: 'Oilpot', exact: true }).click();
  await expect(make.getByLabel('Name')).toHaveValue('Dusk Oilpot');
  await make.getByLabel('Age').fill('30');
  // A portrait of the player's own, chosen here, comes with the hero.
  await make.getByLabel('Portrait picture').setInputFiles({ name: 'dusk.png', mimeType: 'image/png', buffer: DOT_PNG });
  await page.getByRole('dialog', { name: 'Frame the portrait' }).getByRole('button', { name: 'Use this framing' }).click();
  await expect(make.getByRole('img', { name: 'Dusk Oilpot: portrait' })).toBeVisible();
  await make.getByRole('button', { name: 'Then why they left home →' }).click();

  // 7 — Calling, its two Favoured skills and its feature's sub-choice.
  await expect(make.getByRole('button', { name: 'Take to the road' })).toBeDisabled();
  await make.getByRole('button', { name: /^Lamplighter/ }).click();
  await make.getByRole('button', { name: 'Travel', exact: true }).click();
  await make.getByRole('button', { name: 'Awareness', exact: true }).click();
  await make.getByRole('button', { name: 'Owls', exact: true }).click();
  await make.getByRole('button', { name: 'Then what they learned before →' }).click();

  // 8 — Previous Experience: each rank paid separately, never below the culture's.
  const points = make.locator('.make-points');
  await expect(points).toContainText('6 of 6 points left');
  await expect(make.getByRole('button', { name: 'Lower Craft' })).toBeDisabled();
  await make.getByRole('button', { name: 'Raise Lore' }).click(); // 1 → 2 costs 2
  await expect(points).toContainText('4 of 6 points left');
  // The example's weapon-skill table only buys up to rank 2, which Axes already has.
  await expect(make.getByRole('button', { name: 'Raise Axes' })).toContainText('max');
  await expect(make.getByRole('button', { name: 'Raise Axes' })).toBeDisabled();
  await make.getByRole('button', { name: /Leave 4 unspent/ }).click();

  // 9 — Gear: one weapon per weapon skill, Standard of Living limits, items.
  await expect(make.getByRole('button', { name: /^Great Lantern-pole/ })).toHaveCount(0); // forbidden to this culture
  await make.getByRole('button', { name: /^Hatchet/ }).click();
  await make.getByRole('button', { name: /^Sling/ }).click();
  await expect(make.getByRole('button', { name: /^Brass Plate/ })).toBeDisabled(); // needs Prosperous
  await make.getByRole('button', { name: /^Quilted Coat/ }).click();
  await make.getByRole('button', { name: /^Pot-lid/ }).click();
  await expect(make.getByText(/You carry Load 8, Protection 1d, Parry 17 with your shield/)).toBeVisible();
  await make.getByText('Ideas from the book').click();
  await make.getByRole('button', { name: 'A spare wick (Craft)' }).click();
  await expect(make.getByLabel('Useful item 1', { exact: true })).toHaveValue('A spare wick');
  await make.getByRole('button', { name: 'Done packing →' }).click();
  // (By class: on a phone the closed sheet is out of the accessibility tree.)
  await expect(page.locator('.make-sheet .gear-table')).toContainText('Hatchet');
  await expect(page.locator('.make-sheet .sheet-name')).toHaveText('Dusk Oilpot');

  // 10 — A Virtue (with the pick its effect needs) and a Reward on a weapon.
  await make.getByRole('button', { name: /^Keen Sense/ }).click();
  await make.getByRole('button', { name: 'Wits', exact: true }).click();
  await make.getByRole('button', { name: /^Heavy Head/ }).click();
  // A Reward with a piece it fits must go on one: not ready until it does.
  await expect(make.getByText(/Choose the piece of gear that gets Heavy Head/)).toBeVisible();
  await expect(make.getByText('Ready. They can take to the road.')).toHaveCount(0);
  await expect(make.getByRole('button', { name: 'Take to the road' })).toBeDisabled();
  await make.getByLabel('Item for reward 1').selectOption({ label: 'Hatchet' });

  await expect(make.getByText('Ready. They can take to the road.')).toBeVisible();
  await make.getByRole('button', { name: 'Take to the road' }).click();

  // The sheet carries what creation decided, including the blessing.
  const sheet = page.locator('.sheet');
  await expect(sheet).toContainText('Dusk Oilpot');
  await expect(sheet.getByLabel('Picture of Dusk Oilpot: show it whole')).toBeVisible();
  const fields = sheet.locator('.sheet-fields');
  for (const text of ['Lantern-folk of the Example Vale', 'Lamplighter', '30', 'Common', 'Steady Flame', 'The Guttering']) {
    await expect(fields).toContainText(text);
  }
  // A rule copied at creation opens on a tap, rather than sitting on the page.
  await sheet.getByRole('button', { name: 'Blessing: Steady Flame' }).click();
  await expect(page.getByRole('dialog', { name: 'Blessing: Steady Flame' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Set Craft to rank 3' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByRole('button', { name: 'Set Lore to rank 2' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet).toContainText('Parry 17');
  await expect(sheet).toContainText('A spare wick (Craft)');
  await expect(sheet).toContainText('Mount: An old mule (Vigour 1)');
  await expect(sheet.locator('.gear-table tr', { hasText: 'Hatchet (Heavy Head)' })).toContainText('5');
  await expect(sheet.locator('.sheet-growth')).toContainText('Keen Sense');
  await expect(sheet.locator('.sheet-attr-note')).toHaveText('−1 from a Virtue');
  // Wits 5 alone: 18 − 5 = 13, lowered by the Virtue to 12, printed under Wits and over its skills.
  await expect(sheet.locator('.skill-column-head').nth(2)).toContainText('TN 12');
});

test('a hero variant changes the steps it touches and lands on the sheet', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Load packs').setInputFiles(EXAMPLE_PACK);
  const make = page.locator('.make');
  await make.getByRole('button', { name: /Lantern-folk of the Example Vale/ }).click();
  await make.getByRole('button', { name: /^Lamp-warden/ }).click();
  await expect(make.locator('.make-variant p', { hasText: 'As a Lamp-warden you get:' })).toContainText('12 Previous Experience points');

  await make.getByRole('button', { name: 'Then their measure →' }).click();
  await make.getByRole('button', { name: /^Row 2/ }).click();
  await make.getByRole('button', { name: 'Then their skills →' }).click();
  await make.getByRole('button', { name: 'Craft', exact: true }).first().click();
  // The extra Favoured skill can be any skill, except the one already taken.
  await expect(make.getByRole('button', { name: 'Craft', exact: true })).toHaveCount(1);
  await make.getByRole('button', { name: 'Riddle', exact: true }).click();
  await make.getByRole('button', { name: 'Then how they fight →' }).click();
  await make.getByRole('button', { name: 'Spears', exact: true }).first().click();
  await make.locator('div').filter({ hasText: /^Any one other, at rank 1/ }).getByRole('button', { name: 'Swords', exact: true }).click();
  await make.getByRole('button', { name: 'Then what marks them →' }).click();
  await make.getByRole('button', { name: /^Kindly/ }).click();
  await make.getByRole('button', { name: /^Watchful/ }).click();
  await make.getByRole('button', { name: 'Then their name →' }).click();
  await make.getByLabel('Name').fill('Wick');
  await make.getByRole('button', { name: 'Then why they left home →' }).click();
  await make.getByRole('button', { name: /^Lamplighter/ }).click();
  await make.getByRole('button', { name: 'Travel', exact: true }).click();
  await make.getByRole('button', { name: 'Enhearten', exact: true }).click();
  await make.getByRole('button', { name: 'Bats', exact: true }).click();
  await make.getByRole('button', { name: 'Then what they learned before →' }).click();
  await expect(make.locator('.make-points')).toContainText('12 of 12 points left');
  await make.getByRole('button', { name: /Leave 12 unspent/ }).click();
  await make.getByRole('button', { name: 'Done packing →' }).click();

  // Wisdom 2 opens the culture's own Virtues; at least one must be Common.
  await make.getByRole('button', { name: /^Second Wick/ }).click();
  await make.getByRole('button', { name: /^Old Tricks/ }).click();
  await make.getByRole('button', { name: /^Heavy Head/ }).first().click();
  await make.getByRole('button', { name: /^Padded/ }).nth(1).click();
  await expect(make.getByText('Ready. They can take to the road.')).toBeVisible();
  await make.getByRole('button', { name: 'Take to the road' }).click();

  const sheet = page.locator('.sheet');
  await sheet.getByRole('button', { name: 'Lamp-warden' }).click();
  await expect(page.getByRole('dialog', { name: 'Lamp-warden' })).toContainText('Never Dark');
  await page.keyboard.press('Escape');
  await expect(sheet.getByRole('button', { name: 'Set Valour to rank 2' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.locator('.sheet-growth')).toContainText('Second Wick');
  // Row 2 Heart 4 + Hope base 9, +1 from the Cultural Virtue.
  await expect(sheet.locator('.sheet-pools')).toContainText('14');
});

test('the quick start still gets a player rolling without a pack', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Name your hero').fill('Idis');
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await expect(page.locator('.sheet')).toBeVisible();
});

test('starting a new campaign returns to the welcome screen with cultures kept', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Load packs').setInputFiles(EXAMPLE_PACK);
  await page.locator('.make').getByRole('button', { name: 'Back' }).click();
  await page.getByLabel('Name your hero').fill('Temp');
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await expect(page.locator('.sheet')).toBeVisible();

  // Starting over lives in Setup, in its own tab.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Setup' }).click();
  await page.getByRole('button', { name: 'Start a new campaign…' }).click();
  await page.getByRole('button', { name: 'Clear campaign, keep my content' }).click();

  await expect(page.getByRole('heading', { name: 'The road goes ever on.' })).toBeVisible();
  await expect(page.locator('.welcome-loaded')).toContainText('Loaded: 1 culture');
  await expect(page.getByRole('button', { name: 'Make your hero →' })).toBeEnabled();
});

test('a fresh browser loads every kind of pack from the welcome screen, several at once', async ({ page }) => {
  // No hero yet means no tabs and so no Setup: the welcome screen is the
  // only door, so it takes any pack, not just cultures.
  const example = (name: string) => fileURLToPath(new URL(`../examples/${name}.example.json`, import.meta.url));
  await page.goto('/');
  await page.getByLabel('Load packs').setInputFiles([example('landmark-pack'), example('patron-pack'), example('tale-pack')]);
  await expect(page.getByText(/Imported — .*patrons.*tale/)).toBeVisible();
  const loaded = page.locator('.welcome-loaded');
  await expect(loaded).toContainText('patron');
  await expect(loaded).toContainText('1 tale');
  await expect(loaded).toContainText('No cultures yet');
  await expect(page.getByRole('button', { name: 'Make your hero →' })).toBeDisabled();

  // Cultures arriving opens creation, as before; the rest stays loaded.
  await page.getByLabel('Load packs').setInputFiles(EXAMPLE_PACK);
  await page.locator('.make').getByRole('button', { name: 'Back' }).click();
  await expect(loaded).toContainText('1 culture');
  await expect(loaded).not.toContainText('No cultures yet');
  await expect(page.getByText('Load more packs…')).toBeVisible();
});
