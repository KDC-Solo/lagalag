import { expect, test } from '@playwright/test';
import { createHero, openTab } from './helpers.ts';

// A practice fight teaches a beginner on the real Battle screen, with a
// coach, and leaves the campaign untouched.
test('a practice fight teaches step by step, and saves nothing', async ({ page }) => {
  await createHero(page, 'Idis');
  await openTab(page, 'Combat');
  await page.getByRole('button', { name: 'Practise with a coach' }).click();

  // Lessons first, one idea a page.
  await expect(page.getByRole('heading', { name: 'A fight in a few words' })).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next →' }).click();
  await page.getByRole('button', { name: 'Start the practice fight' }).click();

  // The coach follows the fight: first the volley.
  const coach = page.getByRole('complementary', { name: 'Coach' });
  await expect(coach.getByRole('heading', { name: 'The opening volley' })).toBeVisible();
  await expect(coach).toContainText('1 of 6 learned');
  await expect(page.getByText('Bandit (practice)').first()).toBeVisible();

  // Letting the volley pass brings the bandit's shot, then the stances.
  await page.getByRole('button', { name: /Something else/ }).click();
  await page.getByPlaceholder('I drag Bilbo out of the fight').fill('Idis ducks behind a stone.');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(coach.getByRole('heading', { name: /Being shot at|Choosing a stance/ })).toBeVisible();

  // Leaving throws it all away: the Battle tab is as it was.
  await coach.getByRole('button', { name: 'Leave the practice' }).click();
  await expect(page.getByRole('heading', { name: 'To arms' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'A practice fight' })).toHaveCount(0);
});
