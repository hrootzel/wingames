import { test, expect } from '@playwright/test';

test.use({ isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

test('Mahjong fits every layout before and after rotation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/mahjong.html');
  const layouts = await page.locator('#layout-select option').evaluateAll(options =>
    options.map(option => option.value));
  for (const layout of layouts) {
    await page.evaluate(value => localStorage.setItem('mj.layout', value), layout);
    await page.reload();
    for (const [width, height] of [[320, 568], [568, 320], [768, 1024], [1024, 768], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => {
        const canvas = document.querySelector('#mahjong-canvas');
        const rect = canvas.getBoundingClientRect();
        const wrap = canvas.parentElement.getBoundingClientRect();
        const controls = document.querySelector('.controls').getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 &&
          rect.left >= wrap.left && rect.right <= wrap.right &&
          rect.top >= wrap.top && rect.bottom <= wrap.bottom &&
          wrap.top >= 0 && wrap.bottom <= innerHeight &&
          controls.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth &&
          Math.abs(canvas.width - rect.width * devicePixelRatio) <= 1 &&
          Math.abs(canvas.height - rect.height * devicePixelRatio) <= 1;
      }), layout + ' at ' + width + 'x' + height).toBe(true);
    }
  }
});

test('touch and click find the same outer tile after rotation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mahjong.html');
  const canvas = page.locator('#mahjong-canvas');
  // The standard layout has a free tile at the middle of its right edge.
  async function rightTile() {
    const { width, height } = await canvas.boundingBox();
    return { x: width * 0.95, y: height / 2 };
  }
  await canvas.tap({ position: await rightTile() });
  await expect(page.locator('#status')).toHaveText('Select a matching free tile.');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await canvas.boundingBox()).width).toBeGreaterThan(390);
  await canvas.click({ position: await rightTile() });
  await expect(page.locator('#status')).toHaveText('Selection cleared.');
});
