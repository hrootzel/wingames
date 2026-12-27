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
      for (const button of await page.locator('.bottom-controls button:visible').all()) {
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

const games = ['solitaire', 'yukon', 'russian', 'freecell', 'spider', 'golf', 'tripeaks', 'pyramid'];
for (const game of games) {
  test(game + ' saves the board and history, restarts and isolates hints', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      Math.random = () => 0.99999;
      localStorage.setItem('wingames.solitaire.instant', 'true');
    });
    await page.goto('/' + game + '.html');
    const board = () => page.locator('.board .card').evaluateAll(cards =>
      cards.map(card => [card.dataset.cardId, card.classList.contains('face-down'), card.parentElement.className]));
    const initial = await board();
    await page.locator('#hint').tap();
    await expect(page.locator('#hint-text')).toBeVisible();
    await expect(page.locator('#hint-text')).not.toBeEmpty();
    await page.keyboard.press('h');
    await expect(page.locator('#hint-text')).toBeHidden();
    expect(await board()).toEqual(initial);
    if (['yukon', 'russian'].includes(game)) {
      await page.locator('.tableau-col').first().locator('.card').tap();
      await page.locator('.foundation').first().tap();
    } else if (game === 'freecell') {
      await page.locator('.tableau-col:first-child .card:last-child').tap();
      await page.locator('.freecell-slot').first().tap();
    } else {
      await page.locator('#stock').tap();
    }
    await expect(page.locator('#undo')).toBeEnabled();
    const moved = await board();
    expect(moved).not.toEqual(initial);
    await page.reload();
    expect(await board()).toEqual(moved);
    await page.keyboard.press('Control+z');
    expect(await board()).toEqual(initial);
    await page.reload();
    await page.keyboard.press('Control+Shift+z');
    expect(await board()).toEqual(moved);
    await page.locator('#new-game').tap();
    await page.locator('#confirm-deal [value=cancel]').tap();
    expect(await board()).toEqual(moved);
    await page.locator('#restart-deal').tap();
    await page.locator('#confirm-deal [value=ok]').tap();
    await expect(page.locator('#undo')).toBeDisabled();
    expect(await board()).toEqual(initial);
    await page.locator('#records').tap();
    await expect(page.locator('#records-modal dl')).toContainText('Hints used1');
    expect(errors).toEqual([]);
  });
}

test('multiple moves, branch after undo and one abandonment', async ({ page }) => {
  await page.goto('/solitaire.html');
  for (let i = 0; i < 4; i++) await page.locator('#stock').tap();
  await expect(page.locator('.stock-count')).toHaveText('12');
  for (let i = 0; i < 3; i++) await page.locator('#undo').tap();
  await expect(page.locator('.stock-count')).toHaveText('21');
  await page.locator('#redo').tap();
  await expect(page.locator('.stock-count')).toHaveText('18');
  await page.locator('#stock').tap();
  await expect(page.locator('#redo')).toBeDisabled();
  await page.locator('#new-game').tap();
  await page.locator('#confirm-deal [value=ok]').tap();
  await expect(page.locator('#undo')).toBeDisabled();
  await page.locator('#records').tap();
  await expect(page.locator('#records-modal dl')).toContainText('Deals played1');
});
