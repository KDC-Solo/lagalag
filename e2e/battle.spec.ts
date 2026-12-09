import { expect, test, type Page } from '@playwright/test';
import { createHero, openTab } from './helpers.ts';

// A full round of battle as the core rules run it. The dice are random, so
// the test follows whichever way they fall and checks what must hold.

async function setUpFight(page: Page, volleys: number) {
  await createHero(page, 'Idis');
  // The quick-start hero has no weapons: give them a sword on the sheet.
  await openTab(page, 'Combat');
  await page.getByLabel('Name this fight').fill('Ambush at the ford');
  await page.getByText('A foe from a stat block').click();
  await page.getByLabel('Name', { exact: true }).fill('Test Orc');
  await page.getByLabel('Attack name').fill('Jagged Blade');
  await page.getByRole('button', { name: 'Add this foe' }).click();
  await page.getByLabel('Opening volleys').fill(String(volleys));
  await page.getByRole('button', { name: 'Begin the fight' }).click();
}

test('a round: stance, the hero acts, the foe attacks, the next round', async ({ page }) => {
  await setUpFight(page, 0);
  await expect(page.locator('.battle-head h2')).toHaveText('Ambush at the ford');
  await expect(page.locator('.combatant.foe-side')).toContainText('Test Orc');

  // Stances are explained, and Skirmish is offered to a lone hero.
  await expect(page.getByRole('button', { name: /^Skirmish/ })).toBeVisible();
  await page.getByRole('button', { name: /^Forward/ }).click();
  await page.getByRole('button', { name: 'Fight!' }).click();

  // No weapon on a quick-start hero: the sheet is pointed to, and the
  // turn can still be spent.
  await expect(page.getByText(/You carry no weapon/)).toBeVisible();
  await page.getByRole('button', { name: /^Something else/ }).click();
  await page.getByLabel('What do you do?').fill('I shout a challenge');
  await page.getByRole('button', { name: 'Done' }).click();

  // The foe's attack: dice, TN from the hero's Parry, Forward's extra die.
  await expect(page.getByText(/Test Orc attacks Idis/)).toBeVisible();
  await expect(page.getByText('+1d: you fight Forward')).toBeVisible();
  await page.getByRole('button', { name: 'Roll its attack' }).click();
  await expect(page.locator('.roll-dice')).toBeVisible();

  // Follow the dice wherever they go, until the round ends.
  const next = page.getByRole('button', { name: 'Next round' });
  // Bounded by time, not by a count of tries: on a busy machine a try can
  // land while the panel is still changing, and eight of them ran out.
  const until = Date.now() + 45_000;
  while (Date.now() < until && !(await next.isVisible().catch(() => false))) {
    const step = page
      .getByRole('button', { name: /^Take the blow/ })
      .or(page.locator('.roll-cta'))
      .or(page.getByRole('button', { name: 'Continue' }));
    await step.first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(200);
  }
  await page.getByRole('button', { name: 'Next round' }).click();
  await expect(page.getByText(/Round 2\./)).toBeVisible();

  // Everything went into the fight's record.
  await expect(page.locator('.battle-log')).toContainText('Round 1: Idis fights Forward');
  await expect(page.locator('.battle-log')).toContainText('I shout a challenge');

  // A fight survives a reload.
  await page.reload();
  await openTab(page, 'Combat');
  await expect(page.getByText(/Round 2\./)).toBeVisible();

  // And can end the way the story says.
  await page.getByText('End the fight another way').click();
  await page.getByLabel('How did it end?').fill('The Orc flees');
  await page.getByRole('button', { name: 'End the fight' }).click();
  await expect(page.getByText('The fight is over: The Orc flees.')).toBeVisible();
});

test('opening volleys come before the lines meet', async ({ page }) => {
  await setUpFight(page, 1);
  await expect(page.locator('.battle-head')).toContainText('Opening volley');
  await expect(page.getByText(/an opening volley/)).toBeVisible();
});

test('a hero attacks with their weapon, the TN and dice explained', async ({ page }) => {
  await createHero(page, 'Idis');
  // Load a sword into the library, then onto the sheet with a weapon skill.
  await openTab(page, 'Oracle');
  await page.setInputFiles('.roll-panel:has-text("Manage tables") input[type="file"]', {
    name: 'gear.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'lagalag',
        schemaVersion: 15,
        weapons: [{ id: 'w1', name: 'Testblade', damage: 4, injury: '16', load: 2, proficiency: 'Swords', notes: '', sourceReference: 'mine' }],
      }),
    ),
  });
  await openTab(page, 'Company');
  const sheet = page.locator('.sheet');
  await sheet.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByLabel('New combat proficiency').fill('Swords');
  await sheet.getByRole('button', { name: 'Add combat proficiency' }).click();
  await sheet.getByLabel('Choose weapons').selectOption({ label: 'Testblade (4/16)' });
  await sheet.getByRole('button', { name: 'Add weapons' }).click();
  await sheet.getByRole('button', { name: 'Done editing' }).click();

  await openTab(page, 'Combat');
  await page.getByText('A foe from a stat block').click();
  await page.getByLabel('Name', { exact: true }).fill('Test Orc');
  await page.getByLabel('Parry').fill('2');
  await page.getByRole('button', { name: 'Add this foe' }).click();
  await page.getByLabel('Opening volleys').fill('0');
  await page.getByRole('button', { name: 'Begin the fight' }).click();
  await page.getByRole('button', { name: 'Fight!' }).click();

  await page.getByRole('button', { name: /^Attack/ }).click();
  // Quick-start Strength 4, alone: 18 − 4 = 14, plus the Orc's Parry 2.
  await expect(page.getByText(/against TN 16: your Strength TN 14 plus Test Orc's Parry 2/)).toBeVisible();
  await page.locator('.roll-cta').click();
  const strike = page.getByRole('button', { name: 'Strike' });
  const miss = page.getByText('You miss Test Orc.');
  await expect(strike.or(miss)).toBeVisible();
  if (await strike.isVisible()) {
    await strike.click();
    const cont = page.getByRole('button', { name: 'Continue' });
    if (await cont.isVisible().catch(() => false)) await cont.click();
    await expect(page.locator('.battle-log')).toContainText('hits Test Orc with Testblade');
  } else {
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.locator('.battle-log')).toContainText('attacks Test Orc with Testblade and misses');
  }
});
