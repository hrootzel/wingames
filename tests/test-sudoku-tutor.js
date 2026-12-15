import { test, expect } from '@playwright/test';

test('Tutor progresses through eliminations without playing a move', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/sudoku.html');
  await page.evaluate(() => {
    const board = Array.from('680534002950862003243791800304009500106350000598040030862973100419005300735410009', Number);
    const solution = Array.from('681534792957862413243791856374289561126357984598146237862973145419625378735418629', Number);
    localStorage.sudoku_save_extreme = JSON.stringify({
      diff: 'extreme', board, solution, puzzle: board, fixed: board.map(Boolean), notes: Array(81).fill(0),
    });
  });
  await page.click('[data-diff="extreme"]');
  await page.click('#modal-no');
  async function action(name) {
    await page.click('#settings-toggle');
    await page.click(`[data-action="${name}"]`);
  }
  const saved = () => page.evaluate(() => localStorage.sudoku_save_extreme);
  const original = await saved();
  const board = page.locator('#board');
  const mobileBounds = await board.boundingBox();
  for (const name of ['Locked Candidates', 'Locked Candidates', 'X-Wing', 'Two-String Kite', 'XY-Wing']) {
    await action('tutor');
    await expect(page.locator('#tutor-name')).toHaveText(name);
    expect(await board.boundingBox()).toEqual(mobileBounds);
  }
  expect(await saved()).toBe(original);
  await expect(page.locator('.tutor-key')).toHaveCount(1);
  await expect(page.locator('.tutor-support')).toHaveCount(3);
  await expect(page.locator('.tutor-target')).toHaveText('');
  await action('theme');
  await page.setViewportSize({ width: 1280, height: 800 });
  const desktopBounds = await board.boundingBox();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const pulse = await page.locator('.tutor-target').evaluate(el => getComputedStyle(el, '::after').animationName);
  expect(pulse).toBe('none');
  await page.click('[data-tool="pencil"]');
  await page.click('[data-digit="3"]');
  await expect(page.locator('#tutor')).toBeVisible();
  await page.click('.tutor-target');
  await expect(page.locator('#tutor')).toBeHidden();
  expect(await board.boundingBox()).toEqual(desktopBounds);
  await expect(page.locator('.tutor-support')).toHaveCount(0);
  await action('tutor');
  await expect(page.locator('#tutor-name')).toHaveText('Naked Single');
  expect(await board.boundingBox()).toEqual(desktopBounds);
  await expect(page.locator('.tutor-target .value')).toHaveText('');
  await page.click('[data-tool="undo"]');
  await expect(page.locator('#tutor')).toBeHidden();
  await action('tutor');
  await expect(page.locator('#tutor-name')).toHaveText('Locked Candidates');
  await action('hint');
  await page.click('#modal-yes');
  await expect(page.locator('#tutor')).toBeHidden();
  await expect(page.locator('.revealed')).toHaveCount(1);
});
