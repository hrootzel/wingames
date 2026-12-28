import { test, expect } from '@playwright/test';

const games = {
  solitaire: ['#tableau .card', 28, 7],
  yukon: ['#tableau .card', 52, 7],
  russian: ['#tableau .card', 52, 7],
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

for (const game of ['solitaire', 'yukon', 'russian', 'freecell', 'spider']) {
  test(game + ' keeps the page scrolled when selecting a card', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 605 });
    await page.goto('/' + game + '.html');
    const card = page.locator('.tableau-col').last().locator('.card').last();
    await expect(card).toBeVisible();
    const before = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      return window.scrollY;
    });
    expect(before).toBeGreaterThan(0);
    await card.tap();
    await expect(card).toHaveClass(/selected/);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });
}

for (const [game, [selector, count, columns]] of Object.entries(games)) {
  test(game + ' keeps cards in place when the status wraps', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/' + game + '.html');
    const positions = await page.locator('#status').evaluate(status => {
      const board = document.querySelector('.board');
      status.textContent = 'Ready';
      const before = board.getBoundingClientRect().top;
      status.textContent = 'A longer status message that wraps onto a second line.';
      return [before, board.getBoundingClientRect().top];
    });
    expect(positions[1]).toBe(positions[0]);
  });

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
    const settings = page.getByRole('button', { name: 'Settings' });
    await settings.tap();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await expect(picker).toHaveValue('geometric');
    for (const style of ['classic', 'masques', 'geometric']) {
      await picker.selectOption(style);
      expect(await labels()).toEqual(original);
      await expect(page.locator('.card:not([data-deck="' + style + '"])')).toHaveCount(0);
    }
    await page.locator('#options-close').tap();
    await expect(page.locator('#options-modal')).toBeHidden();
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

test('suit paths fit inside their SVG viewports in every deck', async ({ page }) => {
  await page.goto('/tests/card_renderer.test.html');
  const clipped = await page.evaluate(async () => {
    const { CardRenderer, SUITS } = await import('/card_renderer.js');
    const { DECKS } = await import('/card_decks.js');
    const failures = [];
    for (const deck of Object.keys(DECKS)) {
      const renderer = new CardRenderer({ deck });
      for (const suit of SUITS) {
        const svg = renderer.suitIcon(suit, 'pip');
        document.body.append(svg);
        const box = svg.viewBox.baseVal;
        const ink = svg.getBBox();
        if (ink.x < box.x || ink.y < box.y ||
            ink.x + ink.width > box.x + box.width ||
            ink.y + ink.height > box.y + box.height) failures.push({ deck, suit });
        svg.remove();
      }
    }
    return failures;
  });
  expect(clipped).toEqual([]);
});

test('Masques renders a distinct two-way inline portrait for every court card', async ({ page }) => {
  await page.goto('/tests/card_renderer.test.html');
  const portraits = await page.evaluate(async () => {
    const { CardRenderer, SUITS } = await import('/card_renderer.js');
    const renderer = new CardRenderer({ deck: 'masques' });
    const artwork = new Set();
    for (const suit of SUITS) {
      for (const value of [11, 12, 13]) {
        const el = renderer.createCardElement({ suit, value, faceUp: true });
        const [upper, lower] = el.querySelectorAll('.face-label svg > g');
        if (lower.getAttribute('transform') !== 'rotate(180 102 140)' ||
            upper.innerHTML !== lower.innerHTML) throw new Error(`Invalid portrait for ${value} ${suit}`);
        artwork.add(upper.innerHTML);
      }
    }
    return artwork.size;
  });
  expect(portraits).toBe(12);
});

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
  await page.locator('#options').tap();
  await page.locator('#grid-size').selectOption('24');
  await page.getByRole('button', { name: 'Start New Game' }).tap();
  const slots = page.locator('.memory-slot');
  const labels = await slots.evaluateAll(nodes => nodes.map(n => n.querySelector('.card-content').ariaLabel));
  await slots.first().tap();
  await slots.nth(labels.indexOf(labels[0], 1)).tap();
  await page.locator('#new-game').tap();
  await page.waitForTimeout(750);
  await expect(page.locator('#pairs')).toHaveText('0');
  await expect(page.locator('.matched')).toHaveCount(0);
  for (const [layout, columns] of [['horizontal', 6], ['vertical', 4]]) {
    await page.locator('#options').tap();
    await page.locator('#orientation').selectOption(layout);
    await page.locator('#options-close').tap();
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

test('Pyramid respects Show valid moves while selecting pyramid and waste cards', async ({ page }) => {
  const covered = [7, 8, 9, 10, 11, 12, 13];
  await dealRanks(page, [...covered, ...covered, ...covered, 1, 12, 2, 3, 4, 5, 13, 11]);
  await page.goto('/pyramid.html');
  const base = page.locator('#pyramid .card[data-r="6"]');
  const waste = page.locator('#waste .card');
  const hints = page.locator('.card.playable');
  async function setHints(enabled) {
    await page.locator('#options').click();
    await page.locator('#opt-show-hints').setChecked(enabled);
    await page.locator('#options-close').click();
  }

  await base.nth(0).click();
  await expect(hints).toHaveCount(0);
  await base.nth(2).click();
  await expect(hints).toHaveCount(0);
  await setHints(true);
  await expect(base.nth(2)).toHaveClass(/selected/);
  await expect(hints).toHaveCount(1);
  await expect(waste).toHaveClass(/playable/);
  await base.nth(2).click();
  await expect(hints).toHaveCount(5);
  await waste.click();
  await expect(hints).toHaveCount(1);
  await expect(base.nth(2)).toHaveClass(/playable/);
  await setHints(false);
  await expect(hints).toHaveCount(0);
  await expect(waste).toHaveClass(/selected/);
  await base.nth(2).click();
  await expect(waste).toHaveCount(0);
});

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

test('Klondike stages rule edits, charges once per Vegas deal and keeps appearance changes live', async ({ page }) => {
  await page.goto('/solitaire.html');
  await page.locator('#stock').tap();
  const waste = page.locator('#waste .card');
  await expect(waste).toHaveCount(3);
  await page.locator('#options').tap();
  await expect(page.locator('#keep-vegas')).toBeDisabled();
  await page.selectOption('#draw-mode', '1');
  await page.selectOption('#score-mode', 'vegas');
  await page.selectOption('#deck-style', 'classic');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(waste).toHaveCount(3);
  await expect(page.locator('#undo')).toBeEnabled();
  await expect(page.locator('#status')).toContainText('Draw 3 | Standard');
  await page.locator('#options').tap();
  await expect(page.locator('#draw-mode')).toHaveValue('3');
  await expect(page.locator('#deck-style')).toHaveValue('classic');
  await page.selectOption('#draw-mode', '1');
  await page.selectOption('#score-mode', 'vegas');
  await page.check('#keep-vegas');
  await page.getByRole('button', { name: 'Start New Game' }).tap();
  await expect(page.locator('#score')).toHaveText('-52');
  await page.locator('#stock').tap();
  await expect(waste).toHaveCount(1);
  await page.locator('#new-game').tap();
  await page.locator('#confirm-deal [value=ok]').tap();
  await expect(page.locator('#score')).toHaveText('-104');
  await page.reload();
  await expect(page.locator('#status')).toContainText('Draw 1 | Vegas');
});

test('Klondike recycles a three-card draw in the original order', async ({ page }) => {
  await dealRanks(page, []);
  await page.goto('/solitaire.html');
  const draw = () => page.locator('#stock').tap();
  const ranks = () => page.locator('#waste .corner.top').allTextContents();
  await draw();
  expect(await ranks()).toEqual(['K', 'Q', 'J']);
  for (let i = 0; i < 8; i++) await draw();
  await expect(page.locator('#waste .card')).toHaveCount(0);
  await draw();
  expect(await ranks()).toEqual(['K', 'Q', 'J']);
});

for (const [game, from, to] of [['solitaire', 4, 1], ['spider', 0, 2]]) {
  test(game + ' supports tapping an occupied destination and dragging after undo', async ({ page }) => {
    await dealRanks(page, []);
    await page.goto('/' + game + '.html');
    const source = page.locator('.tableau-col').nth(from).locator('.card:last-child');
    const target = page.locator('.tableau-col').nth(to).locator('.card:last-child');
    const label = await source.locator('.card-content').getAttribute('aria-label');
    await source.tap();
    await target.tap();
    await expect(target.locator('.card-content')).toHaveAttribute('aria-label', label);
    await page.locator('#undo').tap();
    await source.dragTo(target);
    await expect(target.locator('.card-content')).toHaveAttribute('aria-label', label);
  });
}

test('Blackjack settings isolate keyboard shortcuts and defer rule changes', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.99999; });
  await page.goto('/blackjackmd.html');
  await page.locator('#deal').tap();
  await page.locator('#options').tap();
  await page.check('#opt-european');
  await page.keyboard.press('h');
  await page.keyboard.press('s');
  await expect(page.locator('#player-hands .card')).toHaveCount(2);
  await page.mouse.click(5, 5);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('#stand')).toBeEnabled();
  await page.locator('#stand').tap();
  await page.locator('#deal').tap();
  await expect(page.locator('#dealer-hand .card')).toHaveCount(1);
});

test('Klondike follows a manually placed ace and preserves Undo on an empty auto move', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('wingames.klondike', JSON.stringify({ 'draw-mode': '1' }));
    // Leave the ace of clubs on the tableau and put its two on top of stock.
    let first = true;
    Math.random = () => {
      if (!first) return 0.99999;
      first = false;
      return 1.5 / 52;
    };
  });
  await page.goto('/solitaire.html');
  const foundation = page.locator('.foundation').last();
  await page.locator('.tableau-col').first().locator('.card').tap();
  await foundation.tap();
  await expect(foundation.locator('.corner.top')).toHaveText('A');
  await page.locator('#stock').tap();
  await page.locator('#waste .card').tap();
  await foundation.tap();
  await expect(foundation.locator('.corner.top')).toHaveText('2');
  await page.locator('#undo').tap();
  await page.locator('#auto-move').tap();
  // Both the waste two and the exposed three belong on the same ace.
  await expect(foundation.locator('.corner.top')).toHaveText('3');
  await page.locator('#auto-move').tap();
  await page.locator('#undo').tap();
  await expect(foundation.locator('.corner.top')).toHaveText('A');
});

test('FreeCell honors the supermove toggle for taps and protects a pending deal mode', async ({ page }) => {
  await page.goto('/freecell.html');
  await page.locator('#select-game').tap();
  await page.locator('#select-game-input').fill('6');
  await page.locator('#select-game-ok').tap();
  const columns = page.locator('.tableau-col');
  const six = columns.nth(1).locator('.card:last-child');
  const seven = columns.nth(4).locator('.card:last-child');
  await six.tap();
  await seven.tap();
  await expect(seven.locator('.corner.top')).toHaveText('6');
  await page.locator('#options').tap();
  await page.selectOption('#opt-deal-mode', 'random');
  await page.uncheck('#opt-supermove');
  await expect(page.locator('#opt-disable-cap')).toBeDisabled();
  await expect(page.locator('#opt-deal-mode')).toHaveValue('random');
  await page.locator('#options-close').tap();
  await expect(page.locator('#deal-number')).toHaveText('6');
  await columns.nth(4).locator('.card:nth-last-child(2)').tap({ position: { x: 8, y: 6 } });
  await expect(page.locator('.card.selected')).toHaveCount(0);
});

test('Golf keeps the current hole on dismissal and applies changed rules together', async ({ page }) => {
  await page.goto('/golf.html');
  await page.locator('#stock').tap();
  const remaining = await page.locator('.stock-count').textContent();
  await page.locator('#options').tap();
  await page.check('#opt-start-empty');
  await page.selectOption('#opt-holes', '9');
  await page.keyboard.press('Escape');
  await expect(page.locator('.stock-count')).toHaveText(remaining);
  await page.locator('#options').tap();
  await expect(page.locator('#opt-start-empty')).not.toBeChecked();
  await page.check('#opt-start-empty');
  await page.selectOption('#opt-holes', '9');
  await page.getByRole('button', { name: 'Start New Game' }).tap();
  await expect(page.locator('#waste .card')).toHaveCount(0);
  await expect(page.locator('#hole-row')).toBeVisible();
});

// The first face-up group in column two starts with 3 clubs. Put 4 diamonds,
// 4 clubs and 4 spades on columns three through five to distinguish the rules.
for (const game of ['yukon', 'russian']) {
  test(game + ' deals 52, moves unordered groups, flips and undoes', async ({ page }) => {
    await page.addInitScript(() => {
      const swaps = { 35: 16, 39: 3, 43: 42 };
      let end = 51;
      Math.random = () => {
        const i = end--;
        return i > 0 ? ((swaps[i] ?? i) + 0.5) / (i + 1) : 0.5;
      };
    });
    await page.goto('/index.html');
    await page.locator('a[href="' + game + '.html"]').tap();
    const columns = page.locator('.tableau-col');
    const cards = i => columns.nth(i).locator('.card');
    await expect(columns).toHaveCount(7);
    await expect(page.locator('#stock, #waste')).toHaveCount(0);
    expect(await columns.evaluateAll(cols => cols.map(col => [
      col.children.length, col.querySelectorAll('.face-down').length,
    ]))).toEqual([[1, 0], [6, 1], [7, 2], [8, 3], [9, 4], [10, 5], [11, 6]]);
    const lead = cards(1).nth(1);
    const corner = { x: 8, y: 6 };
    const target = game === 'yukon' ? 2 : 3;
    const labels = () => cards(1).locator('.card-content').evaluateAll(nodes => nodes.map(n => n.ariaLabel));
    const original = await labels();
    for (const invalid of [4, target === 2 ? 3 : 2]) {
      await lead.tap({ position: corner });
      await cards(invalid).last().tap();
      await expect(cards(1)).toHaveCount(6);
    }
    await lead.tap({ position: corner });
    await expect(page.locator('#status')).toContainText('5 cards selected');
    await cards(target).last().tap();
    await expect(cards(1)).toHaveCount(1);
    await expect(cards(1).first()).not.toHaveClass(/face-down/);
    expect(await cards(target).locator('.card-content').evaluateAll(nodes =>
      nodes.slice(-5).map(n => n.ariaLabel))).toEqual(original);
    await page.locator('#undo').tap();
    await expect(cards(1).first()).toHaveClass(/face-down/);
    expect(await labels()).toEqual(original);
    await lead.dragTo(cards(target).last(), { sourcePosition: corner });
    await expect(cards(1)).toHaveCount(1);
  });

  test(game + ' reserves empty columns for kings and their groups', async ({ page }) => {
    await dealRanks(page, []);
    await page.goto('/' + game + '.html');
    const first = page.locator('.tableau-col').first();
    await first.locator('.card').tap();
    await page.locator('.foundation').first().tap();
    await expect(page.locator('#home-count')).toHaveText('1');
    await page.locator('.tableau-col').nth(1).locator('.card').last().tap();
    await first.tap();
    await expect(first.locator('.card')).toHaveCount(0);
    // The king of hearts has the ace of spades below it.
    await page.locator('.tableau-col').nth(3).locator('.card').nth(6).tap({ position: { x: 8, y: 6 } });
    await first.tap();
    await expect(first.locator('.corner.top')).toHaveText(['K', 'A']);
    await page.locator('#new-game').tap();
    await page.locator('#confirm-deal [value=ok]').tap();
    await expect(page.locator('#tableau .card')).toHaveCount(52);
    await expect(page.locator('#home-count')).toHaveText('0');
  });
}

for (const game of ['yukon', 'russian']) {
  test(game + ' completes all four suits and resets after a win', async ({ page }) => {
    await page.addInitScript(() => {
      // Stack each column so removing cards from left to right yields A-K in suit order.
      const target = [];
      let id = 0;
      let extras = 28;
      for (let col = 0; col < 7; col++) {
        if (col) {
          for (let i = 3; i >= 0; i--) target[extras + i] = id++;
          extras += 4;
        }
        for (let i = col; i >= 0; i--) target[col * (col + 1) / 2 + i] = id++;
      }
      const deck = Array.from({ length: 52 }, (_, i) => i);
      Math.random = () => {
        if (deck.length <= 1) return 0.5;
        const index = deck.indexOf(target[deck.length - 1]);
        const draw = (index + 0.5) / deck.length;
        deck[index] = deck[deck.length - 1];
        deck.pop();
        return draw;
      };
    });
    await page.goto('/' + game + '.html');
    await page.locator('#auto-move').tap();
    await expect(page.locator('#status')).toContainText('You win');
    await expect(page.locator('#home-count')).toHaveText('52');
    await expect(page.locator('.foundation .corner.top')).toHaveText(['K', 'K', 'K', 'K']);
    await page.locator('#new-game').tap();
    await expect(page.locator('.win-overlay')).toHaveCount(0);
    await expect(page.locator('#tableau .card')).toHaveCount(52);
  });
}
