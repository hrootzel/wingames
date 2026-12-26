import { test, expect } from '@playwright/test';

test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

test('menu, computer reply, switching styles and persistence', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => .99999; });
  await page.goto('/index.html');
  await page.getByText('Play Dominoes', { exact: true }).tap();
  await expect(page.locator('#hand .tile')).toHaveCount(7);
  await page.locator('.rack-tile').nth(2).tap();
  await page.locator('#choices .primary').tap();
  await expect(page.locator('#train .tile')).toHaveCount(2);
  await expect(page.locator('#status')).toContainText('Computer played');
  await page.locator('#matador').tap();
  await page.getByText('Keep playing').tap();
  await expect(page.locator('#train .tile')).toHaveCount(2);
  await page.locator('#matador').tap();
  await page.locator('#restart button[value=start]').tap();
  await expect(page.locator('#train .tile')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#matador')).toHaveAttribute('aria-pressed', 'true');
});

test('pass-and-play hides both hands, Matador allows either orientation on a blank', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => .99999; });
  await page.goto('/dominoes.html');
  await page.locator('#options').tap();
  await page.selectOption('#opponent', 'local');
  await page.selectOption('#mode', 'matador');
  await page.getByText('Start New Game').tap();
  const reveal = page.getByText('Show my tiles');
  await reveal.tap();
  await page.locator('.rack-tile').first().tap();
  await page.locator('#choices .primary').tap();
  await expect(page.locator('.rack-tile')).toHaveCount(0);
  await reveal.tap();
  await expect(page.locator('.rack-tile:enabled')).toHaveCount(1);
  await page.locator('.rack-tile:enabled').tap();
  await expect(page.locator('#choices button')).toHaveCount(4);
  await page.getByRole('button', { name: 'Play on B, leaving 1' }).tap();
  await expect(page.locator('.rack-tile')).toHaveCount(0);
  await reveal.tap();
  await expect(page.locator('.rack-tile:enabled')).toHaveCount(1);
  await expect(page.locator('.rack-tile:enabled')).toHaveAttribute('aria-label', 'Tile 0–6');
  await expect(page.locator('#train .tile').last()).toHaveAttribute('aria-label', '6–1');
});

test('a full traditional round supports navigating a long straight chain and scores the remaining hand', async ({ page }, info) => {
  // Euler trail through the double-six set. Draw twelve extras on turns 2-13
  // so play continues to the maximum 25 tiles before one hand empties.
  const trail = [0,6,6,5,5,4,4,6,3,5,2,4,3,3,2,2,6,1,5,0,4,1,3,0,2,1,1,0,0];
  const tiles = trail.slice(1).map((b, i) => [trail[i], b].sort().join('–'));
  await page.addInitScript(order => {
    localStorage.setItem('wingames.dominoes', JSON.stringify({ opponent: 'local' }));
    const target = [0,2,4,6,8,10,12, 1,3,5,7,9,11,13, 26,27,24,25,22,23,20,21,18,19,16,17,14,15];
    const deck = [];
    for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) deck.push(a + '–' + b);
    Math.random = () => {
      if (deck.length < 2) return .5;
      const index = deck.indexOf(order[target[deck.length - 1]]);
      const r = (index + .5) / deck.length;
      deck[index] = deck.at(-1);
      deck.pop();
      return r;
    };
  }, tiles);
  await page.goto('/dominoes.html');
  await page.evaluate(order => {
    const q = s => document.querySelector(s);
    for (let i = 0; i < 25; i++) {
      q('#choices .primary').click();
      if (i > 0 && i <= 12) q('#draw').click();
      q('[aria-label="Tile ' + order[i] + '"]').click();
      q(i ? '#choices [data-end="1"]' : '#choices .primary').click();
    }
  }, tiles);
  await expect(page.locator('#train .tile')).toHaveCount(25);
  await expect(page.locator('#status')).toContainText('Player 1 +2');
  await expect(page.locator('#train svg')).toHaveCount(0);
  await page.locator('#show-a').tap();
  const board = await page.locator('#board').boundingBox();
  const a = page.locator('.marker[data-end="0"]');
  const b = page.locator('.marker[data-end="1"]');
  expect((await a.boundingBox()).x).toBeGreaterThan(board.x);
  expect((await b.boundingBox()).x).toBeGreaterThan(board.x + board.width);
  await page.locator('#show-b').tap();
  expect((await a.boundingBox()).x).toBeLessThan(board.x);
  expect((await b.boundingBox()).x + 32).toBeLessThan(board.x + board.width);
  await page.locator('#fit').tap();
  for (const [width, height] of [[320,568], [390,844], [844,390], [1366,768], [1920,1080]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    await page.screenshot({ path: info.outputPath('dominoes-' + width + '.png') });
    const fits = await page.evaluate(() => {
      const table = document.querySelector('#board').getBoundingClientRect();
      const pieces = [...document.querySelectorAll('#train .tile, #train .marker')].map(e => e.getBoundingClientRect());
      const center = pieces[0].top + pieces[0].height / 2;
      return document.documentElement.scrollWidth <= innerWidth && pieces.every((r, i) =>
        Math.abs(r.top + r.height / 2 - center) < 0.1 &&
        r.left >= table.left - 0.1 && r.top >= table.top - 0.1 &&
        r.right <= table.right + 0.1 && r.bottom <= table.bottom + 0.1 &&
        pieces.slice(0, i).every(s => s.right <= r.left || r.right <= s.left || s.bottom <= r.top || r.bottom <= s.top));
    });
    expect(fits, width + 'px').toBe(true);
  }
  await page.getByText('Next Round', {exact:true}).tap();
  await expect(page.locator('#round')).toHaveText('Round 2');
  await expect(page.locator('#status')).toContainText('Player 2');
});

async function openBoard(page) {
  await page.addInitScript(() => {
    localStorage.setItem('wingames.dominoes', JSON.stringify({ opponent: 'local' }));
    Math.random = () => .99999;
  });
  await page.goto('/dominoes.html');
  await page.getByText('Show my tiles').click();
  await page.locator('.rack-tile').nth(1).click();
  await page.locator('#choices .primary').click();
  await page.getByText('Show my tiles').click();
  await page.locator('.rack-tile').first().click();
}

test('pinch zoom anchors the midpoint and continues as a single-finger pan', async ({ page }) => {
  await openBoard(page);
  const client = await page.context().newCDPSession(page);
  const touch = (type, touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tile = page.locator('#train .tile');
  const before = await tile.boundingBox();
  const x = before.x + before.width / 2;
  const y = before.y + before.height / 2;
  const hand = await page.locator('#hand').boundingBox();
  await touch('touchStart', [{ x: x - 42, y, id: 1 }, { x: x + 42, y, id: 2 }]);
  await touch('touchMove', [{ x: x - 84, y, id: 1 }, { x: x + 84, y, id: 2 }]);
  await expect.poll(async () => (await tile.boundingBox()).width).toBeCloseTo(before.width * 2, 0);
  const zoomed = await tile.boundingBox();
  expect(zoomed.x + zoomed.width / 2).toBeCloseTo(x, 0);
  await touch('touchEnd', []);
  await touch('touchStart', [{ x, y, id: 3 }]);
  await touch('touchMove', [{ x: x + 25, y: y - 21, id: 3 }]);
  await touch('touchEnd', []);
  const after = await tile.boundingBox();
  expect(after.x - zoomed.x).toBeCloseTo(25, 0);
  expect(after.y - zoomed.y).toBeCloseTo(-21, 0);
  expect(await page.locator('#hand').boundingBox()).toEqual(hand);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.locator('#fit').tap();
  await page.locator('#train .marker:enabled').tap();
  await expect(page.locator('#train .tile')).toHaveCount(2);
});

test.describe('desktop mat', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1100, height: 800 } });
  test('wheel anchors the cursor and marker drags do not play tiles', async ({ page }) => {
    await openBoard(page);
    const tile = page.locator('#train .tile');
    const before = await tile.boundingBox();
    const x = before.x + 18;
    await page.mouse.move(x, before.y + 12);
    await page.mouse.wheel(0, -160);
    await expect.poll(async () => (await tile.boundingBox()).width).toBeGreaterThan(before.width);
    const zoomed = await tile.boundingBox();
    expect((x - zoomed.x) / zoomed.width).toBeCloseTo(18 / before.width, 2);
    await page.mouse.wheel(0, 160);
    await expect.poll(async () => (await tile.boundingBox()).width).toBeCloseTo(before.width, 0);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.locator('#zoom-in').click();
    expect((await tile.boundingBox()).width).toBeGreaterThan(before.width);
    await page.locator('#zoom-out').click();
    expect((await tile.boundingBox()).width).toBeCloseTo(before.width, 0);
    const marker = page.locator('.marker:enabled');
    const box = await marker.boundingBox();
    await page.mouse.move(box.x + 16, box.y + 16);
    await page.mouse.down();
    await page.mouse.move(box.x + 106, box.y + 56, { steps: 5 });
    await page.mouse.up();
    await expect(tile).toHaveCount(1);
    const after = await tile.boundingBox();
    expect(after.x - before.x).toBeCloseTo(90, 0);
    expect(after.y - before.y).toBeCloseTo(40, 0);
    await marker.click();
    await expect(tile).toHaveCount(2);
  });
});
