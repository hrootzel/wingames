import { test, expect } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

for (const name of ['plop_plop', 'puzzle_puncher', 'pill_popper']) {
  test(name + ' touch gestures, simultaneous controls and cancellation', async ({ page }) => {
    // Inspect the running module without exposing game state in production.
    await page.route('**/' + name + '.js', async route => {
      const response = await route.fetch();
      const body = await response.text() + '\nwindow.pairTest = { game, canvas, view };';
      await route.fulfill({ response, body });
    });
    await page.goto('/' + name + '.html');
    const canvas = page.locator('.pair-play canvas');
    await expect(canvas).toBeVisible();
    // A horizontal capsule needs one free row above it to rotate.
    await page.waitForFunction(() => {
      const active = window.pairTest.game.active;
      return active && (active.aRow == null || active.aRow < 15);
    });
    const state = () => page.evaluate(() => {
      const { game, canvas, view } = window.pairTest;
      const piece = game.active;
      return {
        col: piece?.axisCol ?? piece?.pivotCol ?? piece?.aCol,
        orient: piece?.orient,
        cell: view.cellSize * canvas.getBoundingClientRect().width / canvas.width,
        ...game.input.held,
      };
    });
    const client = await page.context().newCDPSession(page);
    const touch = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', {
      type: 'touch' + type, touchPoints,
    });
    const center = async (locator, id = 1) => {
      const box = await locator.boundingBox();
      return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const button = action => page.locator('[data-action="' + action + '"]');
    const origin = await center(canvas);
    const start = await state();

    await canvas.tap();
    await expect.poll(state).toMatchObject({ orient: 1 });
    await button('ccw').tap();
    await expect.poll(state).toMatchObject({ orient: 0 });

    await touch('Start', origin);
    await touch('Move', { ...origin, x: origin.x + start.cell });
    await touch('End');
    await expect.poll(state).toMatchObject({ col: start.col + 1, orient: 0 });

    await touch('Start', origin);
    await touch('Move', { ...origin, y: origin.y + start.cell * 1.5 });
    await expect.poll(state).toMatchObject({ down: true });
    await touch('Cancel');
    await expect.poll(state).toMatchObject({ down: false });

    const left = await center(button('left'));
    const turn = await center(button('cw'), 2);
    await touch('Start', left);
    await touch('Start', left, turn);
    await expect.poll(state).toMatchObject({ left: true, orient: 1 });
    await touch('End');
    await expect.poll(state).toMatchObject({ left: false });

    await page.evaluate(() => { window.previousPair = window.pairTest.game.active; });
    await button('hardDrop').tap();
    await page.waitForFunction(() => window.previousPair !== window.pairTest.game.active);
    await page.locator('#pause').tap();
    await expect(page.locator('.pair-break')).toBeVisible();
    await page.locator('.pair-resume').tap();
    await expect(page.locator('.pair-break')).toBeHidden();

    for (const [width, height] of [[320, 568], [844, 390], [768, 1024], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      await expect(canvas).toBeInViewport({ ratio: 0.99 });
      for (const control of await page.locator('[data-action]').all()) {
        await expect(control).toBeInViewport({ ratio: 0.99 });
        const box = await control.boundingBox();
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
    }
  });
}

test('Blocks scales custom boards and releases touches on immediate respawn', async ({ page }) => {
  await page.route('**/blocks.js', async route => {
    const response = await route.fetch();
    const body = await response.text() + '\nwindow.blocksTest = { state, input, view, CATALOG_BY_ID };';
    await route.fulfill({ response, body });
  });
  await page.goto('/blocks.html');
  const canvas = page.locator('.pair-play canvas');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('width', '360');
  await expect(canvas).toHaveAttribute('height', '660');
  await expect(page.locator('#preview-canvas')).toBeHidden();

  // Use an asymmetric piece so clockwise and counterclockwise are distinguishable.
  await page.evaluate(() => {
    const { state, CATALOG_BY_ID } = window.blocksTest;
    Object.assign(state.active, CATALOG_BY_ID.T4, { x: 4, y: 2, rot: 0 });
  });
  const active = () => page.evaluate(() => {
    const { state, input } = window.blocksTest;
    return { x: state.active.x, rot: state.active.rot, pieces: state.pieces, ...input.held };
  });
  await canvas.tap();
  await expect.poll(active).toMatchObject({ rot: 3 });
  await page.locator('[data-action="ccw"]').tap();
  await expect.poll(active).toMatchObject({ rot: 0 });

  const client = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', {
    type: 'touch' + type, touchPoints,
  });
  const button = async (action, id) => {
    const box = await page.locator('[data-action="' + action + '"]').boundingBox();
    return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const left = await button('left', 1);
  await send('Start', left);
  await expect.poll(active).toMatchObject({ x: 3, left: true });
  await send('Start', left, await button('hardDrop', 2));
  await expect.poll(active).toMatchObject({ pieces: 1, left: false });
  await send('End');

  for (const [width, height, cols, rows] of [[844, 390, 24, 12], [768, 1024, 6, 40], [320, 568, 24, 40]]) {
    await page.setViewportSize({ width, height });
    await page.locator('#settings-toggle').tap();
    await page.locator('#gridW').fill(String(cols));
    await page.locator('#gridH').fill(String(rows));
    await page.locator('#optPreview').check();
    await page.locator('#settings-apply').tap();
    await expect(page.locator('#preview-canvas')).toBeVisible();
    await expect(canvas).toBeInViewport({ ratio: 0.99 });
    const box = await canvas.boundingBox();
    expect(box.width / box.height).toBeCloseTo(Math.max(8, cols) / rows, 2);
    await expect(page.locator('[data-action="hardDrop"]')).toBeInViewport({ ratio: 0.99 });
  }

  const box = await canvas.boundingBox();
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
  const before = await active();
  await send('Start', start);
  await send('Move', { ...start, x: start.x + 7 });
  expect((await active()).x).toBe(before.x);
  await send('Move', { ...start, x: start.x + 16 });
  await send('End');
  await expect.poll(active).toMatchObject({ x: before.x + 1, rot: 0 });
});
