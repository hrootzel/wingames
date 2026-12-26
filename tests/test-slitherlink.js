import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('launch, tap, mark, undo, redo and resume per puzzle', async ({ page }) => {
  await page.goto('/index.html');
  await page.getByText('Play Slitherlink', { exact: true }).tap();
  const edge = page.locator('.edge').first();
  await edge.tap();
  await expect(edge).toHaveClass(/line/);
  await edge.tap();
  await expect(edge).toHaveClass(/cross/);
  await page.locator('#btn-check').tap();
  await expect(edge).toHaveClass(/error/);
  await page.locator('#btn-undo').tap();
  await expect(edge).toHaveClass(/line/);
  await page.locator('#btn-redo').tap();
  await expect(edge).toHaveClass(/cross/);
  await page.locator('#btn-new').tap();
  await expect(page.locator('#puzzle-select')).toHaveValue('2');
  await expect(page.locator('.edge.cross')).toHaveCount(0);
  await page.selectOption('#puzzle-select', '1');
  await page.reload();
  await expect(edge).toHaveClass(/cross/);
  await page.locator('#btn-reset').tap();
  await expect(edge).toHaveClass(/blank/);
  await page.locator('#cross').tap();
  await edge.tap();
  await expect(edge).toHaveClass(/cross/);
  await page.locator('#erase').tap();
  await edge.tap();
  await expect(edge).toHaveClass(/blank/);
});

test('touch drawing supports turns and a whole stroke undoes at once', async ({ page }) => {
  await page.goto('/slitherlink.html');
  const session = await page.context().newCDPSession(page);
  const dots = await page.locator('#surface circle').evaluateAll(nodes => nodes.map(node => {
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }));
  const send = (type, dot) => session.send('Input.dispatchTouchEvent', { type, touchPoints: dot ? [dot] : [] });
  await send('touchStart', dots[0]);
  await send('touchMove', dots[2]);
  await send('touchMove', dots[8]);
  await send('touchEnd');
  await expect(page.locator('#lines')).toHaveText('3');
  await page.locator('#btn-undo').tap();
  await expect(page.locator('#lines')).toHaveText('0');
  await page.locator('#btn-redo').tap();
  await expect(page.locator('#lines')).toHaveText('3');
});

test('keyboard and right click work alongside settings and light theme', async ({ page }) => {
  await page.goto('/slitherlink.html');
  const first = page.locator('.edge').first();
  await first.click({ button: 'right' });
  await expect(first).toHaveClass(/cross/);
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(page.locator('.edge').nth(1)).toHaveClass(/line/);
  await page.keyboard.press('r');
  await page.keyboard.press('x');
  await expect(page.locator('.edge').nth(31)).toHaveClass(/cross/);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.edge').nth(31)).toHaveClass(/blank/);
  await page.locator('#settings-toggle').tap();
  await page.locator('#settings-theme').tap();
  await page.uncheck('#opt-grid');
  await page.locator('#settings-apply').tap();
  await expect(page.locator('#surface')).not.toHaveClass(/grid/);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('#surface')).not.toHaveClass(/grid/);
});

test('hint previews before applying, then completes, replays and advances', async ({ page }) => {
  await page.goto('/slitherlink.html');
  const hint = page.locator('#btn-hint');
  await hint.tap();
  await expect(page.locator('.edge.hint')).toHaveCount(1);
  await expect(page.locator('#lines')).toHaveText('0');
  await hint.tap();
  await expect(page.locator('#lines')).toHaveText('1');
  async function finish() {
    await page.evaluate(() => {
      const button = document.querySelector('#btn-hint');
      for (let i = 0; i < 120 && !button.disabled; i++) button.click();
    });
    await expect(page.locator('#win-modal')).toBeVisible();
  }
  await finish();
  await page.locator('#win-replay').tap();
  await expect(page.locator('#lines')).toHaveText('0');
  await finish();
  await page.locator('#win-next').tap();
  await expect(page.locator('#puzzle-select')).toHaveValue('2');
});

test('all difficulty levels fit on phones, tablets and desktop', async ({ page }) => {
  await page.goto('/slitherlink.html');
  for (const [level, n] of [['easy', 5], ['medium', 7], ['hard', 9], ['extreme', 10]]) {
    await page.selectOption('#diff-select', level);
    await expect(page.locator('.edge')).toHaveCount(2 * n * (n + 1));
    await expect(page.locator('#puzzle-select option')).toHaveCount(20);
    for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1366, 768], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      const fits = await page.evaluate(() => {
        const r = document.querySelector('#surface').getBoundingClientRect();
        return document.documentElement.scrollWidth <= innerWidth && r.width >= 250 &&
          r.bottom <= innerHeight && Math.abs(r.width - r.height) < 1;
      });
      expect(fits, level + ' at ' + width).toBe(true);
    }
  }
});

test('generate, share a seed without marks, resume, reset and return to the pack', async ({ page, browser }) => {
  await page.goto('/slitherlink.html');
  await page.locator('#btn-generate').tap();
  await page.selectOption('#gen-size', '15');
  await page.selectOption('#gen-level', 'medium');
  await page.fill('#gen-seed', '12345');
  await page.locator('#gen-start').tap();
  await expect(page.locator('#generator')).toBeHidden();
  await expect(page.locator('.edge')).toHaveCount(480);
  await expect(page.locator('#puzzle-select')).toHaveValue('sl2-medium-15-12345');
  const clues = await page.locator('#surface text').allTextContents();
  await page.locator('#btn-zoom').tap();
  await expect(page.locator('#viewport')).toHaveClass(/zoomed/);
  await page.locator('.edge').first().tap();
  await expect(page.locator('#lines')).toHaveText('1');
  await page.locator('#btn-zoom').tap();
  await page.reload();
  await expect(page.locator('#lines')).toHaveText('1');
  await expect(page.locator('#btn-share')).toBeVisible();
  expect(page.url()).toContain('#sl2-medium-15-12345');
  const friend = await browser.newPage();
  try {
    await friend.goto(page.url());
    await expect(friend.locator('.edge')).toHaveCount(480);
    expect(await friend.locator('#surface text').allTextContents()).toEqual(clues);
    await expect(friend.locator('#lines')).toHaveText('0');
  } finally {
    await friend.close();
  }
  await page.selectOption('#puzzle-select', '1');
  await expect(page.locator('.edge')).toHaveCount(112);
  await page.selectOption('#puzzle-select', 'sl2-medium-15-12345');
  await expect(page.locator('#lines')).toHaveText('1');
  await page.locator('#btn-reset').tap();
  await expect(page.locator('#lines')).toHaveText('0');
  expect(await page.locator('#surface text').allTextContents()).toEqual(clues);
  await page.locator('#btn-new').tap();
  await expect(page.locator('#puzzle-select')).not.toHaveValue('sl2-medium-15-12345');
  await expect(page.locator('#puzzle-select')).toHaveValue(/^sl2-medium-15-/);
  await expect(page.locator('.edge')).toHaveCount(480);
});

test('invalid seeds and cancelling a running worker leave the current puzzle intact', async ({ page }) => {
  await page.goto('/slitherlink.html');
  await page.locator('.edge').first().tap();
  await page.locator('#btn-generate').tap();
  await page.fill('#gen-seed', '0');
  await page.locator('#gen-start').tap();
  await expect(page.locator('#gen-status')).toContainText('between');
  await page.fill('#gen-seed', '42');
  await page.evaluate(() => {
    document.querySelector('#gen-start').click();
    document.querySelector('#gen-cancel').click();
  });
  await expect(page.locator('#generator')).toBeHidden();
  await expect(page.locator('#lines')).toHaveText('1');
  await page.locator('#btn-generate').tap();
  await page.selectOption('#gen-level', 'extreme');
  await page.locator('#gen-start').tap();
  await expect(page.locator('#puzzle-select')).toHaveValue(/^sl2-extreme-5-/);
  await expect(page.locator('.edge')).toHaveCount(60);
});

test('legacy sl1 links reproduce their original clues and save separately', async ({ page }) => {
  await page.goto('/slitherlink.html#sl1-easy-5-12345');
  await expect(page.locator('#puzzle-select')).toHaveValue('sl1-easy-5-12345');
  const values = await page.locator('#surface text').allTextContents();
  expect(values.map(v => v || '.').join('')).toBe('0122.22.023111322313.222.');
  await page.locator('.edge').first().tap();
  await page.goto('/slitherlink.html#sl2-easy-5-12345');
  await expect(page.locator('#puzzle-select')).toHaveValue('sl2-easy-5-12345');
  await expect(page.locator('#lines')).toHaveText('0');
  await page.selectOption('#puzzle-select', 'sl1-easy-5-12345');
  await expect(page.locator('#lines')).toHaveText('1');
});
