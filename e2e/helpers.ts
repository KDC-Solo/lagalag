import { expect, type Page } from '@playwright/test';

/**
 * Mirrors FOCUS_ON_CREATION in src/ui/Nav.tsx. While the
 * character-creation pass is in flight the other features are gated out
 * of the app, so the specs that exercise them are parked rather than
 * deleted — flip both together when the features come back.
 */
export const FOCUS_ON_CREATION = true;

/** The roll panel folds away on the Company tab: open it if it is closed. */
export async function openDice(page: Page) {
  const open = page.getByRole('button', { name: 'Roll dice', exact: true });
  const panel = page.locator('.roll-panel-main');
  await expect(open.or(panel).first()).toBeVisible();
  if (await open.isVisible()) await open.click();
  await expect(panel).toBeVisible();
}

/** The activation path itself: name, one click, playable. */
export async function createHero(page: Page, name = 'Idis') {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'The road goes ever on.' })).toBeVisible();
  await page.getByLabel('Name your hero').fill(name);
  await page.getByRole('button', { name: 'Start playing →' }).click();
  await expect(page.locator('.sheet')).toBeVisible();
}

/** The "I have my character sheet" path, for tests that need exact stats. */
export async function createHeroFromSheet(page: Page, name = 'Idis') {
  await page.goto('/');
  await page.getByRole('button', { name: 'Enter your character sheet' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Heart').fill('5');
  await page.getByLabel('Endurance').fill('24');
  await page.getByLabel('Hope').fill('12');
  await page.getByRole('button', { name: 'Add to company' }).click();
  await expect(page.locator('.sheet')).toBeVisible();
}

export async function openTab(page: Page, label: string) {
  if (FOCUS_ON_CREATION && !['Company', 'Places', 'Journey', 'Oracle', 'Combat', 'Fellowship', 'Chronicle', 'Setup'].includes(label)) {
    throw new Error(`Tab "${label}" is gated while character creation is the focus.`);
  }
  // The tabs speak in the book's voice; specs keep the plain names.
  const shown: Record<string, string> = {
    Company: 'The Company',
    Oracle: 'The Oracle',
    Journey: 'The Road',
    Combat: 'Battle',
    Chronicle: 'The Red Book',
  };
  // Wait for the tabs rather than skip them: after a reload or a slow
  // save they can take a moment, and a silent skip left the test on the
  // wrong page, failing later somewhere that had nothing to do with it.
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await expect(nav).toBeVisible({ timeout: 15_000 });
  // A tab with something under way carries a dot ("Battle ●").
  const name = (shown[label] ?? label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tab = nav.getByRole('button', { name: new RegExp(`^${name}( ●)?$`) });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-current', 'page');
}

/**
 * Pick a table by name. Two traps this avoids: table order comes from
 * IndexedDB key order (random UUIDs) so indexes are meaningless, and
 * substring matching would let "Fortune Table" also match "Ill-Fortune
 * Table" — whichever happened to sort first.
 */
export async function selectTable(page: Page, name: string) {
  const select = page.locator('.roll-panel').filter({ hasText: 'Roll on a table' }).getByLabel('Table');
  const value = await select.evaluate(
    (el, wanted) =>
      Array.from((el as HTMLSelectElement).options).find(
        (o) => o.textContent?.trim().startsWith(`${wanted} (`),
      )?.value ?? '',
    name,
  );
  if (!value) throw new Error(`No table option named "${name}"`);
  await select.selectOption(value);
}

/** Loads a file (pack, backup or character) the way a player does: Setup → Load a file. */
export async function importFile(page: Page, file: Parameters<import('@playwright/test').Locator['setInputFiles']>[0]) {
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Setup' }).click();
  await page.getByLabel('Load a file').setInputFiles(file);
}
