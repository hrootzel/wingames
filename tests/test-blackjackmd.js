import { test, expect } from '@playwright/test';

test.use({ hasTouch: true });

// Control the shoe in the browser while leaving the game and settlement code intact.
async function loadTable(page, values) {
  await page.route('**/blackjackmd_engine.js', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('return shoe;', `
      const values = ${JSON.stringify(values)};
      values.forEach((value, i) => shoe[shoe.length - 1 - i].value = value);
      return shoe;`);
    await route.fulfill({ response, body });
  });
  await page.goto('/blackjackmd.html');
  await page.locator('#options').tap();
  await page.locator('#instant').check();
  await page.locator('#options-close').tap();
}

test('chips, direct bets, repeat, half dollars and session recovery', async ({ page }) => {
  await loadTable(page, [9, 8, 1, 10, 10, 1, 10, 6]);
  await page.locator('#clear').tap();
  await expect(page.locator('#deal')).toBeDisabled();
  await page.locator('#chips [value="5"]').tap();
  await page.locator('#deal').tap();
  await expect(page.locator('#bank')).toHaveText('$1,007.50');
  await page.locator('#new-round').tap();
  await page.locator('#clear').tap();
  await page.locator('#repeat').tap();
  await expect(page.locator('#bet')).toHaveValue('5');
  await page.locator('#bet').fill('1008');
  await expect(page.locator('#deal')).toBeDisabled();
  await page.locator('#bet').fill('1007');
  await page.locator('#deal').tap();
  await expect(page.locator('#bank')).toHaveText('$0.50');
  await page.locator('#restart').tap();
  await expect(page.locator('#bank')).toHaveText('$1,000');
});

test('hint and trainer track assistance, isolate shortcuts and clear advice', async ({ page }) => {
  await loadTable(page, [6, 10, 1, 7, 3, 10, 9, 9, 10, 10]);
  await page.locator('#options').tap();
  await page.locator('#trainer').check();
  await page.locator('#options-close').tap();
  await page.keyboard.press('d');
  await expect(page.locator('#bet')).toBeDisabled();
  await page.locator('#hint').tap();
  await expect(page.locator('#double')).toHaveClass(/suggested/);
  await page.locator('#hint').tap();
  await expect(page.locator('.suggested')).toHaveCount(0);
  await page.keyboard.press('h');
  await expect(page.locator('#review')).toBeVisible();
  await page.keyboard.press('s');
  await expect(page.locator('#review')).toBeVisible();
  await page.locator('#review [value=suggested]').tap();
  await expect(page.locator('#net')).toHaveText('+$20');
  await page.locator('#deal').tap();
  await page.keyboard.press('s');
  await page.locator('nav [data-open=stats]').tap();
  await expect(page.locator('#results')).toContainText('Assisted100.0% (1/1)');
  await expect(page.locator('#results')).toContainText('Unassisted100.0% (1/1)');
});

test('four hands, moving focus and next-round settings on touch screens', async ({ page }) => {
  await loadTable(page, [10, 7, 8, 8, 8, 8, 8, 8, 8, 8, 6, 10, 8]);
  await page.locator('#deal').tap();
  await page.locator('#options').tap();
  await page.locator('#opt-european').check();
  await page.locator('#options-close').tap();
  await expect(page.locator('#dealer-hand .card')).toHaveCount(2);
  for (let i = 0; i < 3; i++) await page.locator('#split').tap();
  await expect(page.locator('#split')).toBeDisabled();
  await expect(page.locator('#wager')).toHaveText('$40');
  for (const [width, height] of [[320,568],[390,844],[844,390],[568,320],[768,1024],[1366,768]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(140);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const bounds = await page.locator('#hit').boundingBox();
    expect(bounds.y + bounds.height, String(width)).toBeLessThanOrEqual(height);
  }
  for (let i = 0; i < 4; i++) {
    await expect(page.locator('.seat.active')).toContainText('Hand ' + (i + 1));
    await page.locator('#stand').tap();
  }
  await expect(page.locator('#net')).toHaveText('-$40');
  await page.locator('#deal').tap();
  await expect(page.locator('#dealer-hand .card')).toHaveCount(1);
});

test('animated dealer turn blocks duplicate decisions and settles once', async ({ page }) => {
  await loadTable(page, [6, 4, 10, 8, 3, 10]);
  await page.locator('#options').tap();
  await page.locator('#instant').uncheck();
  await page.locator('#options-close').tap();
  await page.locator('#deal').tap();
  await page.locator('#stand').tap();
  await page.keyboard.press('h');
  await page.keyboard.press('d');
  await expect(page.locator('#dealer-hand .card')).toHaveCount(4);
  await expect(page.locator('#bank')).toHaveText('$1,010');
  await expect(page.locator('#net')).toHaveText('+$10');
});
