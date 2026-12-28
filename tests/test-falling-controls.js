import { test, expect } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

for (const name of ['blocks', 'plop_plop', 'puzzle_puncher', 'pill_popper']) {
  test(name + ' uses spare width for previews beside a full-height board', async ({ page }) => {
    if (name === 'blocks') {
      await page.addInitScript(() => localStorage.setItem('blocks.showPreview', 'true'));
    }
    await page.goto('/' + name + '.html');
    const previews = page.locator('.pair-next canvas');
    await expect(previews).toHaveCount(name === 'puzzle_puncher' ? 2 : 1);
    const canvas = page.locator('.pair-play canvas');
    for (const [width, height, side] of [[320, 568, false], [800, 1100, true],
      [844, 390, true], [390, 844, false]]) {
      await page.setViewportSize({ width, height });
      // Let the resize observer settle after rotating between two sidebar layouts.
      await expect(async () => {
        const board = await canvas.boundingBox();
        const panel = await page.locator('.pair-next').boundingBox();
        if (side) {
          expect(board.height).toBeGreaterThan(height * .95);
          const gap = panel.x - board.x - board.width;
          expect(gap).toBeGreaterThanOrEqual(0);
          expect(gap).toBeLessThan(16);
          expect(panel.y + panel.height / 2).toBeLessThan(height * .4);
        } else {
          expect(panel.y + panel.height).toBeLessThanOrEqual(board.y);
        }
      }).toPass({ timeout: 2000 });
      for (const preview of await previews.all()) {
        await expect(preview).toBeInViewport({ ratio: 0.99 });
        const box = await preview.boundingBox();
        if (!side) expect(box.x).toBeGreaterThan(width / 2);
        expect(Math.max(box.width, box.height)).toBeGreaterThanOrEqual(width === 320 ? 75 : 95);
      }
    }
  });
}

for (const name of ['plop_plop', 'puzzle_puncher', 'pill_popper']) {
  test(name + ' Option A gestures, Option B split controls, multi-touch and settings', async ({ page }) => {
    // Inspect the running module without exposing game state in production.
    await page.route('**/' + name + '.js', async route => {
      const response = await route.fetch();
      const body = await response.text() + '\nwindow.pairTest = { game, canvas, view };';
      await route.fulfill({ response, body });
    });
    await page.goto('/' + name + '.html');
    const canvas = page.locator('.pair-play canvas');
    await expect(canvas).toBeVisible();
    await expect(page.locator('[data-action]')).toHaveCount(0);
    // A horizontal capsule needs one free row above it to rotate.
    await page.waitForFunction(() => {
      const active = window.pairTest.game.active;
      return active && (active.aRow == null || active.aRow < 15);
    });
    const state = () => page.evaluate(() => {
      const { game, canvas, view } = window.pairTest;
      const piece = game.active;
      const rawCell = view.cellSize * canvas.getBoundingClientRect().height / canvas.height;
      return {
        col: piece?.axisCol ?? piece?.pivotCol ?? piece?.aCol,
        orient: piece?.orient,
        stride: Math.max(22, Math.min(42, rawCell)),
        ...game.input.held,
      };
    });
    const client = await page.context().newCDPSession(page);
    const touch = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', {
      type: 'touch' + type, touchPoints,
    });
    const box = await canvas.boundingBox();
    const midX = box.x + box.width / 2;
    const midY = box.y + box.height / 2;
    const leftPt = { id: 1, x: midX - 80, y: midY };
    const rightPt = { id: 1, x: midX + 80, y: midY };
    const start = await state();

    // Option A (default): tap right half = CW, tap left half = CCW.
    await touch('Start', rightPt);
    await touch('End');
    await expect.poll(state).toMatchObject({ orient: 1 });

    await touch('Start', leftPt);
    await touch('End');
    await expect.poll(state).toMatchObject({ orient: 0 });

    // Horizontal drag with hysteresis: step right, minor reverse wobble stays put, deliberate reverse moves back.
    const dragOrigin = { id: 1, x: midX, y: midY };
    await touch('Start', dragOrigin);
    await touch('Move', { ...dragOrigin, x: dragOrigin.x + start.stride * 0.65 });
    await expect.poll(state).toMatchObject({ col: start.col + 1, orient: 0 });
    await touch('Move', { ...dragOrigin, x: dragOrigin.x + start.stride * 0.3 });
    await expect.poll(state).toMatchObject({ col: start.col + 1 });
    await touch('Move', { ...dragOrigin, x: dragOrigin.x - start.stride * 0.3 });
    await expect.poll(state).toMatchObject({ col: start.col });

    // Simultaneous multi-touch: keep Finger 1 dragging while Finger 2 taps right half to rotate CW.
    const finger1 = { ...dragOrigin, x: dragOrigin.x - start.stride * 0.3 };
    const finger2 = { id: 2, x: midX + 80, y: midY };
    await touch('Start', finger1, finger2);
    await touch('End', finger2);
    await expect.poll(state).toMatchObject({ col: start.col, orient: 1 });
    await touch('End');

    // Pull down & hold = soft drop; holding briefly then lifting releases soft drop WITHOUT hard dropping.
    await page.evaluate(() => { window.previousPair = window.pairTest.game.active; });
    await touch('Start', dragOrigin);
    await touch('Move', { ...dragOrigin, y: dragOrigin.y + start.stride * 1.1 });
    await expect.poll(state).toMatchObject({ down: true });
    await page.waitForTimeout(140);
    await touch('End');
    await expect.poll(state).toMatchObject({ down: false });
    expect(await page.evaluate(() => window.previousPair === window.pairTest.game.active)).toBe(true);

    // Fast downward flick = hard drop.
    await page.evaluate(() => { window.previousPair = window.pairTest.game.active; });
    await touch('Start', dragOrigin);
    await touch('Move', { ...dragOrigin, y: dragOrigin.y + start.stride * 2.2 });
    await touch('End');
    await page.waitForFunction(() => window.previousPair !== window.pairTest.game.active);

    // Wait for next piece to be in a rotatable row.
    await page.waitForFunction(() => {
      const active = window.pairTest.game.active;
      return active && (active.aRow == null || active.aRow < 15);
    });

    // Switch to Option B (split) via Settings modal.
    await page.locator('#settings-toggle').tap();
    await expect(page.locator('#touch-mode')).toHaveValue('gestures');
    await page.locator('#touch-mode').selectOption('split');
    await page.locator('#settings-apply').tap();
    await expect(page.locator('#settings-modal')).toBeHidden();

    const splitStart = await state();
    // Left half slides horizontally and pulls down for soft drop without hard dropping.
    const leftThumb = { id: 1, x: midX - 80, y: midY };
    await touch('Start', leftThumb);
    await touch('Move', { ...leftThumb, x: leftThumb.x + splitStart.stride * 0.65 });
    await expect.poll(state).toMatchObject({ col: splitStart.col + 1 });

    // Right half flick right = CW while left thumb is still active!
    const leftHeld = { ...leftThumb, x: leftThumb.x + splitStart.stride * 0.65 };
    const rightThumb = { id: 2, x: midX + 80, y: midY };
    await touch('Start', leftHeld, rightThumb);
    await touch('Move', leftHeld, { ...rightThumb, x: rightThumb.x + splitStart.stride });
    await expect.poll(state).toMatchObject({ col: splitStart.col + 1, orient: 1 });
    await touch('End', { ...rightThumb, x: rightThumb.x + splitStart.stride });
    await touch('End');

    // Right half flick left = CCW.
    await touch('Start', { id: 2, x: midX + 80, y: midY });
    await touch('Move', { id: 2, x: midX + 80 - splitStart.stride, y: midY });
    await touch('End');
    await expect.poll(state).toMatchObject({ orient: 0 });

    // Right half quick tap = CW.
    await touch('Start', { id: 2, x: midX + 80, y: midY });
    await touch('End');
    await expect.poll(state).toMatchObject({ orient: 1 });

    // Right half flick down = hard drop.
    await page.evaluate(() => { window.previousPair = window.pairTest.game.active; });
    await touch('Start', { id: 2, x: midX + 80, y: midY });
    await touch('Move', { id: 2, x: midX + 80, y: midY + splitStart.stride * 1.2 });
    await touch('End');
    await page.waitForFunction(() => window.previousPair !== window.pairTest.game.active);

    // Pause / Resume modal works.
    await page.locator('#pause').tap();
    await expect(page.locator('.pair-break')).toBeVisible();
    await page.locator('.pair-resume').tap();
    await expect(page.locator('.pair-break')).toBeHidden();

    // Board stays fully inside the viewport across phone & tablet orientations.
    for (const [width, height] of [[320, 568], [844, 390], [768, 1024], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      await expect(canvas).toBeInViewport({ ratio: 0.99 });
    }
  });
}

test('Blocks scales custom boards, preserves game on touch-mode toggle, and handles wall/flick gestures', async ({ page }) => {
  await page.route('**/blocks.js', async route => {
    const response = await route.fetch();
    const body = await response.text() + '\nwindow.blocksTest = { state, input, view, CATALOG_BY_ID };';
    await route.fulfill({ response, body });
  });
  await page.goto('/blocks.html');
  const canvas = page.locator('.pair-play canvas');
  await expect(canvas).toBeVisible();
  await expect(page.locator('[data-action]')).toHaveCount(0);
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

  const client = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', {
    type: 'touch' + type, touchPoints,
  });
  const box = await canvas.boundingBox();
  const midX = box.x + box.width / 2;
  const midY = box.y + box.height / 2;

  // Option A default: tap right half = CW (rot 3), tap left half = CCW (rot 0).
  await send('Start', { id: 1, x: midX + 60, y: midY });
  await send('End');
  await expect.poll(active).toMatchObject({ rot: 3 });

  await send('Start', { id: 1, x: midX - 60, y: midY });
  await send('End');
  await expect.poll(active).toMatchObject({ rot: 0 });

  // Fast downward flick hard-drops the piece.
  await send('Start', { id: 1, x: midX, y: midY });
  await send('Move', { id: 1, x: midX, y: midY + 90 });
  await send('End');
  await expect.poll(active).toMatchObject({ pieces: 1, down: false });

  // Changing only Touch Controls in Settings persists without resetting the board.
  await page.locator('#settings-toggle').tap();
  await expect(page.locator('#touch-mode')).toHaveValue('gestures');
  await page.locator('#touch-mode').selectOption('split');
  await page.locator('#settings-apply').tap();
  await expect.poll(active).toMatchObject({ pieces: 1 });

  await page.reload();
  await page.locator('#settings-toggle').tap();
  await expect(page.locator('#touch-mode')).toHaveValue('split');
  await page.locator('#touch-mode').selectOption('gestures');
  await page.locator('#settings-apply').tap();

  // Custom dense boards scale cleanly across orientations.
  for (const [width, height, cols, rows] of [[844, 390, 24, 12], [768, 1024, 6, 40], [320, 568, 24, 40]]) {
    await page.setViewportSize({ width, height });
    await page.locator('#settings-toggle').tap();
    await page.locator('#gridW').fill(String(cols));
    await page.locator('#gridH').fill(String(rows));
    await page.locator('#optPreview').check();
    await page.locator('#settings-apply').tap();
    await expect(page.locator('#preview-canvas')).toBeVisible();
    await expect(canvas).toBeInViewport({ ratio: 0.99 });
    const cbox = await canvas.boundingBox();
    expect(cbox.width / cbox.height).toBeCloseTo(Math.max(8, cols) / rows, 2);
  }

  // On a dense 24x40 board, stride clamps to >= 22px so tiny wobbles don't jitter.
  const denseBox = await canvas.boundingBox();
  const start = { x: denseBox.x + denseBox.width / 2, y: denseBox.y + denseBox.height / 2, id: 1 };
  const before = await active();
  await send('Start', start);
  await send('Move', { ...start, x: start.x + 9 });
  expect((await active()).x).toBe(before.x);
  await send('Move', { ...start, x: start.x + 22 });
  await send('End');
  await expect.poll(active).toMatchObject({ x: before.x + 1, rot: before.rot });
});
