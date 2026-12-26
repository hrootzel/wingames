import { test, expect } from '@playwright/test';

test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

async function setup(page, local = true) {
  await page.addInitScript(() => {
    let seed = 91;
    const rolls = [3, 3, 6, 2, 2, 1];
    Math.random = () => rolls.length ? (rolls.shift() - 0.5) / 6 :
      (seed = Math.imul(16807, seed) >>> 0) / 4294967296;
  });
  await page.goto('/index.html');
  await page.getByText('Play Backgammon', { exact: true }).tap();
  if (local) {
    await page.locator('#options').tap();
    await page.selectOption('#opponent', 'local');
    await page.getByText('Start New Game').tap();
  }
  await page.locator('#action').tap();
  await expect(page.locator('#dice .die')).toHaveCount(2);
  await expect(page.locator('#status')).toContainText('Ivory opens');
}

test('opening ties, touch, undo, drag, doubling and scoring', async ({ page }) => {
  await setup(page);
  const action = page.locator('#action');
  const double = page.locator('#double');
  const point = n => page.locator('.place[data-place="' + n + '"]');
  await point(13).tap();
  await point(7).tap();
  await expect(page.locator('#ivory .pips-left')).toHaveText('161 pips');
  await page.locator('#undo').tap();
  await expect(page.locator('#ivory .pips-left')).toHaveText('167 pips');
  await point(13).dragTo(point(7));
  await expect(page.locator('#ivory .pips-left')).toHaveText('161 pips');
  await point(7).tap();
  await point(5).tap();
  await action.tap();
  await double.tap();
  await expect(action).toHaveText('Take');
  await action.tap();
  await expect(page.locator('#cube')).toHaveText('2× Ivory');
  await expect(double).toBeDisabled();
  await action.tap();
  await point(1).tap();
  await point(3).tap();
  await point(3).tap();
  await point(4).tap();
  await action.tap();
  await double.tap();
  await double.tap();
  await expect(page.locator('#ivory .score')).toHaveText('2 pts');
  await expect(action).toHaveText('Next Game');
  await action.tap();
  await expect(page.locator('#cube')).toHaveText('1× Cube');
  await expect(page.locator('#ivory .score')).toHaveText('2 pts');
});

test('computer takes a turn and returns control', async ({ page }) => {
  await setup(page, false);
  await page.evaluate(() => {
    while (!document.querySelector('#hint').disabled) {
      document.querySelector('#hint').click();
      document.querySelector('.target').click();
    }
    document.querySelector('#action').click();
  });
  await expect(page.locator('#action')).toHaveText('Computer…');
  await expect(page.locator('#action')).toHaveText('Roll dice', { timeout: 6000 });
  await expect(page.locator('#red .pips-left')).toHaveText('164 pips');
});

test('points and controls fit small phones through desktop', async ({ page }) => {
  await setup(page);
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const fits = await page.evaluate(() => {
      const lane = document.querySelector('.lane').getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector('#action').getBoundingClientRect().bottom <= innerHeight &&
        [...document.querySelectorAll('.stack .disc')].every(el => {
          const r = el.getBoundingClientRect();
          return r.width > 15 && (r.bottom <= lane.top + 1 || r.top >= lane.bottom - 1);
        });
    });
    expect(fits, width + 'px').toBe(true);
  }
});

test('two players can reach bear-off and start the next game', async ({ page }) => {
  await setup(page);
  const result = await page.evaluate(() => {
    const get = selector => document.querySelector(selector);
    let hit = false;
    for (let step = 0; step < 1600; step++) {
      if (get('#action').textContent === 'Next Game') return { hit, status: get('#status').textContent };
      if (get('#hint').disabled) get('#action').click();
      else {
        get('#hint').click();
        const to = get('#status').textContent.match(/→ (\d+|Off)/)[1];
        get('.target[data-place="' + (to === 'Off' ? 0 : to) + '"]').click();
        if (get('.bar .disc')) hit = true;
      }
    }
    return null;
  });
  expect(result.hit).toBe(true);
  expect(result.status).toContain('wins');
  await page.locator('#action').tap();
  await expect(page.locator('#action')).toHaveText('Opening roll');
});
