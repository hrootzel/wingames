import { test, expect } from '@playwright/test';

const cases = [
  {
    game: 'plop_plop', event: 'separate pops and adjacent garbage',
    rows: ['RRX.GG', 'RR..GG'], waves: [],
  },
  {
    game: 'puzzle_puncher', event: 'simultaneous crashes, a power gem and a counter',
    rows: ['RRX.Bb', 'RR....', 'r.....'], waves: [[2, 0], [0, 5]],
  },
  {
    game: 'puzzle_puncher', event: 'diamond clearing disconnected gems',
    rows: ['R....R', '.....D'], waves: [[1, 5]],
  },
];

for (const scenario of cases) {
  test(scenario.game + ' effects originate at ' + scenario.event, async ({ page }) => {
    await page.route('**/' + scenario.game + '.js', async route => {
      const response = await route.fetch();
      const body = await response.text() + '\nwindow.fxTest = { game, view, resolveBoard };';
      await route.fulfill({ response, body });
    });
    await page.goto('/' + scenario.game + '.html');
    const result = await page.evaluate(({ game: name, rows }) => {
      const { game, view, resolveBoard } = window.fxTest;
      const plop = name === 'plop_plop';
      const expected = [];
      // Read the effects immediately after resolution, before any particle moves.
      rows.forEach((line, row) => [...line].forEach((symbol, col) => {
        if (symbol === '.') return;
        expected.push([row, col]);
        const color = symbol.toUpperCase();
        let kind = plop ? 'COLOR' : 'NORMAL';
        if (!plop && symbol === 'X') kind = 'GARBAGE';
        if (symbol !== color) kind = 'CRASH';
        if (symbol === 'D') {
          kind = 'DIAMOND';
          game.pendingDiamond = { type: 'TRIGGER', row, col, color: 'R' };
        }
        game.board.cells[row][col] = { kind, color: symbol === 'D' ? null : color, bounce: 0, powerRectId: 0 };
      }));
      if (!plop) game.powerRectsDirty = true;
      resolveBoard(0);
      const centers = expected.map(([r, c]) => [
        view.colX[c] + view.cellSize / 2, view.rowY[r] + view.cellSize / 2,
      ]);
      const origins = game.fx.particles.map(p => centers.findIndex(([x, y]) =>
        Math.abs(x - p.x) <= view.cellSize / 4 && Math.abs(y - p.y) <= view.cellSize / 4));
      const waves = (game.fx.waves || []).map(({ cx, cy }) => [
        view.rowY.indexOf(cy - view.cellSize / 2), view.colX.indexOf(cx - view.cellSize / 2),
      ]);
      return { origins, count: centers.length, waves };
    }, scenario);
    expect(result.origins).not.toContain(-1);
    expect(new Set(result.origins).size).toBe(result.count);
    expect(result.waves.sort()).toEqual(scenario.waves.sort());
  });
}
