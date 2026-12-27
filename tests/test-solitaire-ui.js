import { test, expect } from '@playwright/test';

test.use({ hasTouch: true });

test('solitaire help and controls stay accessible at phone widths', async ({ page }) => {
  for (const game of ['solitaire', 'yukon', 'russian', 'spider', 'freecell', 'golf', 'tripeaks', 'pyramid']) {
    await page.goto('/' + game + '.html');
    for (const [width, height] of [[320, 568], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      await page.getByRole('button', { name: 'How to play' }).tap();
      await expect(page.locator('#instructions')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('#how-to-play')).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), game).toBe(width);
      for (const button of await page.locator('.bottom-controls button').all()) {
        expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
      }
    }
  }
});

test('Undo respects open dialogs and uses the existing draw history', async ({ page }) => {
  await page.goto('/solitaire.html');
  await page.locator('#stock').tap();
  const waste = page.locator('#waste .card');
  await expect(waste).toHaveCount(3);
  await page.getByRole('button', { name: 'How to play' }).tap();
  await page.keyboard.press('Control+z');
  await expect(waste).toHaveCount(3);
  await page.locator('#how-to-play button').tap();
  await page.keyboard.press('Control+z');
  await expect(waste).toHaveCount(0);
  await expect(page.locator('#undo')).toBeDisabled();
});
