import { test, expect } from '@playwright/test';

async function resumePuzzle(page, noteOverrides = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/sudoku.html');
  await page.evaluate(overrides => {
    const board = Array.from('680534002950862003243791800304009500106350000598040030862973100419005300735410009', Number);
    const solution = Array.from('681534792957862413243791856374289561126357984598146237862973145419625378735418629', Number);
    localStorage.sudoku_save_extreme = JSON.stringify({
      diff: 'extreme', board, solution, puzzle: board, fixed: board.map(Boolean),
      notes: board.map((value, i) => value ? 0 : (overrides[i] ?? 511)),
    });
  }, noteOverrides);
  await page.click('[data-diff="extreme"]');
  await page.click('#modal-no');
}

test('Tutor skips deductions already recorded in a saved puzzle', async ({ page }) => {
  const mask = (...digits) => digits.reduce((total, d) => total | (1 << (d - 1)), 0);
  await resumePuzzle(page, { 34: mask(2, 6, 7, 8), 70: mask(6, 7, 8), 48: mask(1, 2) });
  const original = await page.evaluate(() => localStorage.sudoku_save_extreme);
  await page.click('#settings-toggle');
  await page.click('[data-action="tutor"]');
  await expect(page.locator('#tutor-name')).toHaveText('X-Wing');
  await expect(page.locator('.tutor-target')).toHaveCount(2);
  for (const i of [53, 79]) {
    await expect(page.locator(`.tutor-target[data-i="${i}"] .notes`)).toHaveText('6');
  }
  await expect(page.locator('[data-i="48"] .notes')).toHaveText('');
  await page.click('#tutor-prompt');
  await expect(page.locator('#tutor')).toBeHidden();
  await expect(page.locator('.tutor-target, .tutor-support, .tutor-context')).toHaveCount(0);
  await expect(page.locator('[data-i="48"] .notes')).toHaveText('12');
  expect(await page.evaluate(() => localStorage.sudoku_save_extreme)).toBe(original);
});

test('Tutor progresses through eliminations without playing a move', async ({ page }) => {
  await resumePuzzle(page);
  async function action(name) {
    await page.click('#settings-toggle');
    await page.click(`[data-action="${name}"]`);
  }
  const saved = () => page.evaluate(() => localStorage.sudoku_save_extreme);
  const original = await saved();
  const board = page.locator('#board');
  const mobileBounds = await board.boundingBox();
  const notes = i => page.locator(`[data-i="${i}"] .notes`);
  await expect(notes(6)).toHaveText('123456789');
  const steps = ['Locked Candidates', 'Locked Candidates', 'X-Wing', 'Two-String Kite', 'XY-Wing'];
  for (const [index, name] of steps.entries()) {
    await action('tutor');
    await expect(page.locator('#tutor-name')).toHaveText(name);
    expect(await board.boundingBox()).toEqual(mobileBounds);
    if (index === 0) {
      await expect(notes(6)).toHaveText('');
      await expect(notes(7)).toHaveText('1');
      await expect(notes(16)).toHaveText('1');
      await expect(notes(34)).toHaveText('1');
      await expect(notes(37)).toHaveText('123456789');
    }
  }
  expect(await saved()).toBe(original);
  await expect(page.locator('.tutor-key')).toHaveCount(1);
  await expect(page.locator('.tutor-support')).toHaveCount(3);
  await expect(page.locator('.tutor-target .value')).toHaveText('');
  await expect(notes(37)).toHaveText('7');
  await expect(notes(31)).toHaveText('28');
  await expect(notes(34)).toHaveText('');
  await page.setViewportSize({ width: 1280, height: 800 });
  const desktopBounds = await board.boundingBox();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const pulse = await page.locator('.tutor-target').evaluate(el => getComputedStyle(el, '::after').animationName);
  expect(pulse).toBe('none');
  await page.click('#screen-game h1');
  await expect(page.locator('#tutor')).toBeHidden();
  expect(await board.boundingBox()).toEqual(desktopBounds);
  expect(await saved()).toBe(original);
  await action('theme');
  await page.click('[data-tool="pencil"]');
  await page.click('[data-digit="3"]');
  await page.click('[data-i="37"]');
  await expect(page.locator('#tutor')).toBeHidden();
  expect(await board.boundingBox()).toEqual(desktopBounds);
  await expect(page.locator('.tutor-support')).toHaveCount(0);
  await expect(notes(31)).toHaveText('123456789');
  await expect(notes(37)).toHaveText('12456789');
  await action('tutor');
  await expect(page.locator('#tutor-name')).toHaveText('Naked Single');
  await expect(notes(37)).toHaveText('');
  expect(await board.boundingBox()).toEqual(desktopBounds);
  await expect(page.locator('.tutor-target .value')).toHaveText('');
  await page.click('[data-tool="undo"]');
  await expect(page.locator('#tutor')).toBeHidden();
  await expect(notes(37)).toHaveText('123456789');
  await action('tutor');
  await expect(page.locator('#tutor-name')).toHaveText('Locked Candidates');
  await action('hint');
  await page.click('#modal-yes');
  await expect(page.locator('#tutor')).toBeHidden();
  await expect(page.locator('.revealed')).toHaveCount(1);
});
