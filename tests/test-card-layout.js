import { test, expect } from '@playwright/test';

const games = {
  solitaire: ['#tableau .card', 28, 7],
  spider: ['#tableau .card', 54, 10],
  freecell: ['#tableau .card', 52, 8],
  golf: ['#tableau .card', 35, 7],
  pyramid: ['#pyramid .card', 28],
  tripeaks: ['#peaks .card', 28],
  memory: ['.memory-slot', 16],
  videopoker: ['#cards .card', 5],
  blackjackmd: ['#dealer-hand .card', 2],
};

test.use({ isMobile: true, hasTouch: true });

for (const [game, [selector, count, columns]] of Object.entries(games)) {
  test(game + ' preserves its board across rotations and resizing', async ({ page }, info) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/' + game + '.html');
    if (game === 'blackjackmd' || game === 'videopoker') await page.locator('#deal').tap();
    const cards = page.locator(selector);
    await expect(cards).toHaveCount(count);
    const picker = page.getByRole('combobox', { name: 'Deck', exact: true });
    const labels = () => cards.evaluateAll(nodes => nodes.map(node =>
      node.querySelector('.card-content')?.getAttribute('aria-label') ?? 'back'));
    const original = await labels();
    const settings = page.locator('#options, #settings-toggle');
    if (await settings.count()) await settings.tap();
    await expect(picker).toHaveValue('geometric');
    for (const style of ['classic', 'geometric']) {
      await picker.selectOption(style);
      expect(await labels()).toEqual(original);
      await expect(page.locator('.card:not([data-deck="' + style + '"])')).toHaveCount(0);
    }
    if (await settings.count()) await page.locator('#options-close, #settings-apply').tap();
    for (const [width, height] of [[390, 844], [844, 390], [320, 568], [768, 1024], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250); // Allow the debounced ResizeObserver to settle.
      const result = await cards.evaluateAll(nodes => {
        const rects = nodes.map(n => n.getBoundingClientRect());
        const cols = [...document.querySelectorAll('.tableau-col')];
        return {
          width: innerWidth,
          scroll: document.documentElement.scrollWidth,
          left: Math.min(...rects.map(r => r.left)),
          right: Math.max(...rects.map(r => r.right)),
          cardWidth: rects[0].width,
          columns: new Set(cols.map(n => n.offsetLeft)).size,
          readable: cols.every(col => [...col.children].every((card, i, stack) => {
            const next = stack[i + 1];
            const corner = card.querySelector('.corner.top');
            return !next || (next.offsetTop > card.offsetTop &&
              (!corner || corner.getBoundingClientRect().bottom <= next.getBoundingClientRect().top + 0.1));
          })),
        };
      });
      expect(result.width).toBe(width);
      expect(result.scroll).toBe(width);
      expect(result.left).toBeGreaterThanOrEqual(0);
      expect(result.right).toBeLessThanOrEqual(width);
      expect(result.readable).toBe(true);
      if (columns) expect(result.columns).toBe(columns);
      if (width === 1920) expect(result.cardWidth).toBeGreaterThan(95);
      await info.attach(game + '-' + width, { body: await page.screenshot(), contentType: 'image/png' });
    }
    expect(errors).toEqual([]);
  });
}

test('pip symmetry, readable corners and three modes at the actual card width', async ({ page }) => {
  await page.goto('/tests/card_renderer.test.html');
  await expect(page.locator('#results .fail')).toHaveCount(0);
  await page.addStyleTag({ url: '/style.css' });
  const failures = await page.evaluate(async () => {
    const { CardRenderer, SUITS } = await import('/card_renderer.js');
    const renderer = new CardRenderer();
    const failures = [];
    const center = r => [r.x + r.width / 2, r.y + r.height / 2];
    for (const width of [28, 47, 48, 72, 95, 96, 124]) {
      for (let value = 1; value <= 13; value++) {
        const el = renderer.createCardElement({ suit: SUITS[value % 4], value, faceUp: true });
        el.style.cssText = 'width:' + width + 'px;height:' + width * 120 / 88 + 'px';
        document.body.append(el);
        const [cx, cy] = center(el.getBoundingClientRect());
        const face = el.querySelector('.face-label');
        const pips = [...el.querySelectorAll('.pip')].map(n => n.getBoundingClientRect()).filter(r => r.width);
        const top = el.querySelector('.corner.top').getBoundingClientRect();
        const bottom = el.querySelector('.corner.bottom').getBoundingClientRect();
        const label = width + 'px rank ' + value;
        if (face) {
          const art = face.querySelector('svg');
          const halves = art.querySelectorAll(':scope > g');
          const bounds = art.getBoundingClientRect();
          if (halves.length !== 2 || halves[1].getAttribute('transform') !== 'rotate(180 50 62)' ||
              halves[0].innerHTML !== halves[1].innerHTML) failures.push(label + ' portrait');
          if (!bounds.width || bounds.top < top.bottom || bounds.bottom > bottom.top) {
            failures.push(label + ' portrait clearance');
          }
          const seal = face.querySelector('.court-seal');
          if (Boolean(seal.clientWidth) !== (width >= 48)) failures.push(label + ' seal');
        } else if (width < 48) {
          if (pips.length || !el.querySelector('.compact-suit').clientWidth) failures.push(label);
        } else {
          if (pips.length !== value) failures.push(label);
          for (const pip of pips) {
            const [x, y] = center(pip);
            if (pip.top < top.bottom || pip.bottom > bottom.top) failures.push(label + ' corner');
            if (!pips.some(r => Math.abs(center(r)[0] + x - 2 * cx) < 0.1 &&
              Math.abs(center(r)[1] - y) < 0.1)) failures.push(label + ' asymmetric');
          }
          if ([1, 3, 5, 9].includes(value) && !pips.some(r =>
            Math.hypot(center(r)[0] - cx, center(r)[1] - cy) < 0.1)) failures.push(label + ' center');
        }
        el.remove();
      }
    }
    return failures;
  });
  expect(failures).toEqual([]);
});

test('Memory resets pending matches and sizes the chosen grid', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/memory.html');
  await page.locator('#grid-size').selectOption('24');
  const slots = page.locator('.memory-slot');
  const labels = await slots.evaluateAll(nodes => nodes.map(n => n.querySelector('.card-content').ariaLabel));
  await slots.first().tap();
  await slots.nth(labels.indexOf(labels[0], 1)).tap();
  await page.locator('#new-game').tap();
  await page.waitForTimeout(750);
  await expect(page.locator('#pairs')).toHaveText('0');
  await expect(page.locator('.matched')).toHaveCount(0);
  for (const [layout, columns] of [['horizontal', 6], ['vertical', 4]]) {
    await page.locator('#orientation').selectOption(layout);
    expect(await slots.evaluateAll(nodes => new Set(nodes.map(n => n.offsetLeft)).size)).toBe(columns);
    expect(await slots.evaluateAll(nodes => nodes.every(n => {
      const r = n.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth;
    }))).toBe(true);
  }
});

test('FreeCell presets resize cards and a tap still moves a card after rotation', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/freecell.html');
  const card = page.locator('.tableau-col:first-child .card:last-child');
  await page.locator('#options').tap();
  for (const [size, base] of [['sm', 72], ['md', 88], ['lg', 104]]) {
    await page.locator('#opt-card-size').selectOption(size);
    expect((await card.boundingBox()).width).toBeCloseTo(base * 1080 / 768, 0);
  }
  await page.locator('#options-close').tap();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  const label = await card.locator('.card-content').getAttribute('aria-label');
  await card.tap();
  await page.locator('.freecell-slot').first().tap();
  await expect(page.locator('#freecells .card-content')).toHaveAttribute('aria-label', label);
  await page.locator('#undo').tap();
  await expect(card.locator('.card-content')).toHaveAttribute('aria-label', label);
});

// Supply Fisher-Yates draws for a chosen prefix of ranks, keeping every card unique.
async function dealRanks(page, ranks) {
  await page.addInitScript(order => {
    const deck = Array.from({ length: 52 }, (_, i) => i % 13 + 1);
    const draws = order.map(rank => {
      const index = deck.indexOf(rank);
      const draw = (index + 0.5) / deck.length;
      if (index < 0) throw new Error('Invalid test deal');
      deck[index] = deck[deck.length - 1];
      deck.pop();
      return draw;
    });
    Math.random = () => draws.shift() ?? 0.99999;
  }, ranks);
}

test('Pyramid preserves the victory message after the last removal', async ({ page }) => {
  const pairs = [1, 12, 2, 11, 3, 10, 4, 9, 5, 8, 6, 7];
  await dealRanks(page, [13, 13, ...pairs, ...pairs, 1, 12]);
  await page.goto('/pyramid.html');
  await page.evaluate(() => {
    while (document.querySelector('#pyramid .card')) {
      const remaining = document.querySelectorAll('#pyramid .card');
      remaining[remaining.length - 1].click();
      remaining[remaining.length - 2]?.click();
      if (document.querySelectorAll('#pyramid .card').length >= remaining.length) break;
    }
  });
  await expect(page.locator('#status')).toContainText('cleared the pyramid');
  await expect(page.locator('#flip-stock')).toBeDisabled();
});

test('Pyramid checks for a loss after the final draw', async ({ page }) => {
  // Leave only low ranks exposed, with an ace as the last stock card.
  const high = [7, 8, 9, 10, 11, 12, 13];
  const base = [1, 2, 3, 4, 5, 6, 2];
  const stock = [1, 1, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, ...high];
  await dealRanks(page, [...high, ...high, ...high, ...base, ...stock]);
  await page.goto('/pyramid.html');
  await page.evaluate(() => {
    for (let i = 0; i < 23; i++) document.querySelector('#flip-stock').click();
  });
  await expect(page.locator('#status')).toContainText('Game over');
});

test('TriPeaks distinguishes a blocked waste from an exhausted stock', async ({ page }) => {
  await dealRanks(page, []);
  await page.goto('/tripeaks.html');
  await page.locator('#flip-stock').tap();
  await expect(page.locator('#status')).toContainText('Draw again');
  await expect(page.locator('#flip-stock')).toBeEnabled();
});

test('deck choice updates a live deal, survives navigation and falls back safely', async ({ page }) => {
  await page.goto('/freecell.html');
  await expect(page.locator('#tableau .court-seal')).toHaveCount(12);
  await page.locator('#options').tap();
  await page.locator('#deck-style').selectOption('classic');
  await expect(page.locator('#tableau .court-letter')).toHaveCount(12);
  await expect(page.locator('#tableau .court-seal')).toHaveCount(0);
  await page.goto('/memory.html');
  await expect(page.locator('#deck-style')).toHaveValue('classic');
  await expect(page.locator('.card-back').first()).toHaveCSS('background-image', /repeating-linear-gradient/);
  await page.evaluate(() => localStorage.setItem('wingames.deck', 'retired'));
  await page.reload();
  await expect(page.locator('#deck-style')).toHaveValue('geometric');
});
