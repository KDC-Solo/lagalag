import { expect, test, type Page } from '@playwright/test';
import { createHero, importFile, openTab } from './helpers.ts';

// Nothing the company has not earned may reach the page: not in its text,
// not in accessible names or tooltips (the whole document is searched), not
// on the map, not in the Red Book or its Markdown. A synthetic landmark and
// tale carry marker words; each must stay out of sight until play earns it.

const SECRET = {
  hollow: 'Zorvex',      // a place's name, until the company goes there
  hollowText: 'Quillam', // what is seen on arriving there
  clue: 'Brannoch',      // a reveal, until a roll earns it
  stair: 'Tessaly',      // the way to the hidden place, until the clue opens it
  chapter2: 'Mordwick',  // the tale's second chapter, until the first ends by play
  chapter3: 'Pellinor',  // the third, until the second is told as done
} as const;

const PACK = JSON.stringify({
  format: 'lagalag',
  schemaVersion: 17,
  landmarks: [{
    id: 'invented-keep', name: 'The Invented Keep', landDanger: 'border', rumour: 'An old keep on a hill.',
    startLocation: 'gate',
    locations: [
      { id: 'gate', name: 'The Gate Field', arrival: 'Grass and fallen stones.', position: { x: 0.3, y: 0.5 },
        exits: [{ to: 'hollow', label: `Go down the ${SECRET.stair} stair`, requires: { flags: ['knows-stair'] } }] },
      { id: 'hollow', name: `The ${SECRET.hollow} Hollow`, arrival: `${SECRET.hollowText} water drips in the dark.`, position: { x: 0.7, y: 0.5 },
        exits: [{ to: 'gate', label: 'Climb back up', requires: {} }] },
    ],
    reveals: [{ id: 'clue', location: 'gate', prompt: 'The gate-stones are carved; someone might read them.', skills: ['Lore'],
      text: `The carving names ${SECRET.clue}, and shows a stair under the field.`, setsFlag: 'knows-stair', requires: {} }],
  }],
  tales: [{
    name: 'An Invented Errand', about: 'Three short invented chapters.', sourceReference: 'Invented for the spoiler test',
    chapters: [
      { id: 'one', title: 'To the Keep', opening: 'Go and look.', goal: 'Go to the Invented Keep.', landmark: 'invented-keep',
        until: { kind: 'arrive', landmark: 'invented-keep' }, closing: 'You are there.', next: 'two' },
      { id: 'two', title: `The ${SECRET.chapter2} Matter`, opening: `${SECRET.chapter2} is mentioned.`, goal: 'Think it over.',
        // A flag no scene sets: only telling the chapter as done moves the tale on.
        until: { kind: 'flag', landmark: 'invented-keep', flag: 'never-set' }, closing: 'Done thinking.', next: 'three' },
      { id: 'three', title: `The ${SECRET.chapter3} End`, opening: `${SECRET.chapter3} waits.`, goal: `Find ${SECRET.chapter3}.`,
        until: { kind: 'ready' }, closing: 'The end.' },
    ],
  }],
});

/** The whole document, every tab: text, attributes, accessible names, SVG. */
async function shown(page: Page): Promise<string> {
  let all = '';
  for (const tab of ['Company', 'Places', 'Journey', 'Chronicle', 'Places']) {
    await openTab(page, tab);
    all += await page.evaluate(() => document.documentElement.outerHTML);
  }
  return all;
}

async function expectHidden(page: Page, ...keys: (keyof typeof SECRET)[]) {
  const html = await shown(page);
  for (const k of keys) expect(html, `${k} leaked`).not.toContain(SECRET[k]);
}

async function markdown(page: Page): Promise<string> {
  await openTab(page, 'Chronicle');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export Markdown' }).click()]);
  return (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
}

/** Read the gate-stones with the given Feat die face, Success dice all `pip`. */
async function readStones(page: Page, feat: string, pip: number) {
  await page.getByRole('button', { name: /gate-stones are carved/ }).click();
  const roll = page.locator('.roll-cta');
  if (await roll.isVisible()) await roll.click();
  await page.getByRole('button', { name: feat === 'Rune' ? 'Gandalf rune' : `Feat die ${feat}`, exact: true }).click();
  for (;;) {
    const die = page.getByRole('button', { name: `Success die ${pip}`, exact: true });
    if (!(await die.isVisible())) break;
    await die.click();
  }
  await page.getByRole('button', { name: 'Record this roll' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
}

test('hidden places, clues and chapters stay out of every view until play earns them', async ({ page }) => {
  test.setTimeout(120_000);
  await createHero(page, 'Wren');
  await openTab(page, 'Setup');
  await page.getByLabel('Who rolls').selectOption('player-rolls');
  await importFile(page, { name: 'keep.json', mimeType: 'application/json', buffer: Buffer.from(PACK) });
  await expect(page.getByText(/1 landmark/)).toBeVisible();
  await expectHidden(page, ...(Object.keys(SECRET) as (keyof typeof SECRET)[]));

  // The tale shows its first chapter only.
  await openTab(page, 'Places');
  await page.locator('.tale-panel').getByRole('button', { name: /Begin An Invented Errand/ }).click();
  await expect(page.locator('.tale-panel')).toContainText('Go to the Invented Keep.');
  await expectHidden(page, ...(Object.keys(SECRET) as (keyof typeof SECRET)[]));

  // Arriving ends chapter one by itself: chapter two shows, three does not.
  await page.getByRole('button', { name: 'Go to The Invented Keep' }).click();
  const aside = page.locator('.tale-aside');
  await aside.getByRole('button', { name: 'Go on with the tale' }).click();
  await expect(aside).toContainText(`The ${SECRET.chapter2} Matter`);
  await expectHidden(page, 'hollow', 'hollowText', 'clue', 'stair', 'chapter3');

  // A failed reading keeps the clue, the stair and the hollow locked.
  await openTab(page, 'Places');
  await readStones(page, '1', 1);
  await expectHidden(page, 'hollow', 'hollowText', 'clue', 'stair', 'chapter3');
  const before = await markdown(page);
  for (const k of ['hollow', 'clue', 'stair', 'chapter3'] as const) expect(before).not.toContain(SECRET[k]);

  // A success reveals the clue and opens the stair, but not what is below.
  await openTab(page, 'Places');
  await readStones(page, 'Rune', 6);
  await expect(page.getByText(SECRET.clue)).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(SECRET.stair) })).toBeVisible();
  await expectHidden(page, 'hollow', 'hollowText', 'chapter3');

  // Going down shows the hollow; the reload keeps all of it.
  await openTab(page, 'Places');
  await page.getByRole('button', { name: new RegExp(SECRET.stair) }).click();
  await expect(page.locator('.visit-arrival')).toContainText(SECRET.hollowText);
  await page.reload();
  await expect(page.locator('.sheet')).toBeVisible();
  await openTab(page, 'Places');
  await expect(page.locator('.places-head h2')).toContainText(SECRET.hollow);
  await expectHidden(page, 'chapter3');

  // Chapter two is told as done by hand: only then chapter three.
  await openTab(page, 'Places');
  await aside.locator('summary').first().click();
  await aside.getByText("Can't do this, or did it another way?").click();
  await aside.getByRole('button', { name: 'Tell this chapter as done' }).click();
  await aside.getByRole('button', { name: 'Go on with the tale' }).click();
  await expect(aside).toContainText(`The ${SECRET.chapter3} End`);
});

