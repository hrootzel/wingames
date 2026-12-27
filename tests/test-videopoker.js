import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Leave the deck ordered for a king-high straight flush on the first deal.
  await page.addInitScript(() => { Math.random = () => 0.99999; });
  await page.goto('/videopoker.html');
});

test('trainer, hints, and session stats keep the player in control', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#trainer').check();
  await page.locator('#instant').check();
  await page.locator('#options-close').click();
  const deal = page.locator('#deal');
  await deal.click();
  await page.keyboard.press('1');
  await deal.click();
  await expect(page.locator('#warning')).toBeVisible();
  await page.getByText('Show Hint', { exact: true }).click();
  await expect(page.locator('.hinted')).toHaveCount(5);
  await expect(page.locator('.held')).toHaveCount(1);
  await page.locator('#hint').click();
  await expect(page.locator('.hinted')).toHaveCount(0);
  await expect(page.locator('.held')).toHaveCount(1);
  for (const key of '2345') await page.keyboard.press(key);
  await deal.click();
  await expect(page.locator('#credits')).toHaveText('295');
  await expect(page.locator('#hint')).toBeDisabled();
  await page.getByRole('button', { name: 'Session stats' }).click();
  await expect(page.locator('#results')).toContainText('Optimal holds100.0%');
  await page.keyboard.press('Escape');
  await deal.click();
  await deal.click();
  await page.getByText('Draw Anyway').click();
  await expect(deal).toHaveText('Deal');
  await page.getByRole('button', { name: 'Session stats' }).click();
  await expect(page.locator('#results')).toContainText('Optimal holds50.0%');
  await page.keyboard.press('Escape');
  await page.locator('#new-game').click();
  await expect(page.locator('#credits')).toHaveText('50');
  await page.getByRole('button', { name: 'Session stats' }).click();
  await expect(page.locator('#results')).toContainText('Hands played0');
});

test('touch holds, pay table examples and resuming after a win', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
  await page.addInitScript(() => { Math.random = () => 0.99999; });
  await page.goto('/videopoker.html');
  await page.locator('#deal').tap();
  await page.locator('.pay-heading').tap();
  await page.getByRole('button', { name: 'Full House' }).tap();
  await expect(page.locator('#example span')).toHaveText('Full House');
  await page.locator('#full-table form button').tap();
  await page.locator('#cards button').first().tap();
  await expect(page.locator('.held')).toHaveCount(1);
  await page.locator('#deal').tap();
  await expect(page.locator('#deal')).toHaveText('Deal');
  await expect(page.locator('#win')).toHaveText('30');
  await page.locator('#deal').tap();
  await expect(page.locator('#credits')).toHaveText('70');
  await expect(page.locator('.held')).toHaveCount(0);
  await page.close();
});

test('a royal flush pays once and the next hand clears the celebration', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Swap the ace of spades for the nine without relying on the number
  // of random samples used by audio or animation.
  await page.route('**/videopoker.js', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('shuffle(state.deck);',
      '[state.deck[39], state.deck[47]] = [state.deck[47], state.deck[39]];');
    await route.fulfill({ response, body });
  });
  await page.reload();
  const deal = page.locator('#deal');
  await deal.click();
  await expect(page.locator('#hand-name')).toHaveText('Royal Flush');
  for (const key of '12345') await page.keyboard.press(key);
  await deal.click();
  await expect(page.locator('#status')).toContainText('Jackpot');
  await expect(page.locator('.spark').first()).toBeAttached();
  await deal.click();
  await expect(page.locator('.spark')).toHaveCount(0);
  await expect(page.locator('#credits')).toHaveText('4040');
  await expect(page.locator('#win')).toHaveText('0');
});
