import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAR, OFF, initialBoard, expandRoll, legalTurns, play, bestTurn, pips, winMultiplier,
} from '../backgammon_engine.js';

function position(points, ivoryBar = 0, redBar = 0) {
  const board = initialBoard();
  board.points.fill(0);
  Object.assign(board.points, points);
  board.bar = { 1: ivoryBar, '-1': redBar };
  return board;
}

test('start, directions, dice and total pips', () => {
  const board = initialBoard();
  assert.deepEqual(expandRoll(6, 4), [6, 4]);
  assert.deepEqual(expandRoll(4, 4), [4, 4, 4, 4]);
  for (const side of [1, -1]) {
    assert.equal(pips(board, side), 167);
    for (const { moves, board: end } of legalTurns(board, side, [1, 2])) {
      assert.equal(moves.length, 2);
      assert.equal(pips(end, side), 164);
      assert.equal(pips(end, -side), 167);
    }
  }
});

test('a hit is reversible and the opponent must enter from the bar', () => {
  const board = position({ 9: 1, 5: -1, 7: -1, 2: 2 });
  const hit = play(board, 1, { from: 9, to: 5 });
  assert.equal(hit.bar[-1], 1);
  assert.equal(board.points[5], -1);
  assert.equal(board.bar[-1], 0);
  const choices = legalTurns(hit, -1, [2, 5]);
  assert.ok(choices.length);
  for (const { moves, board: end } of choices) {
    assert.deepEqual(moves[0], { from: BAR, to: 5, die: 5 });
    assert.equal(end.bar[1], 1);
    assert.equal(end.bar[-1], 0);
  }
});

test('a closed board forces a pass and doubles use the most possible dice', () => {
  const board = position({ 24: -2, 23: -2, 22: -2, 6: 1 }, 2);
  assert.deepEqual(legalTurns(board, 1, [1, 2]), []);
  board.points[24] = 0;
  const turns = legalTurns(board, 1, expandRoll(1, 1));
  assert.ok(turns.length);
  for (const { moves } of turns) {
    assert.equal(moves.length, 4);
    assert.deepEqual(moves.map(m => m.from), [BAR, BAR, 6, 5]);
  }
  board.points[5] = -2;
  assert.equal(legalTurns(board, 1, expandRoll(1, 1))[0].moves.length, 2);
});

test('reject a move that strands the second die and prefer the higher single die', () => {
  const onlySmallFirst = position({ 5: 1, 3: -2 });
  const moves = legalTurns(onlySmallFirst, 1, [2, 1])[0].moves;
  assert.deepEqual(moves.map(m => m.die), [1, 2]);
  const board = position({ 4: 1 });
  assert.deepEqual(legalTurns(board, 1, [4, 2]).map(t => t.moves.map(m => m.die)), [[2, 4]]);
  assert.deepEqual(legalTurns(board, 1, [4, 6]).map(t => t.moves), [[{ from: 4, to: OFF, die: 6 }]]);
});

test('bearing off respects home, exact rolls and the farthest checker', () => {
  for (const side of [1, -1]) {
    const at = d => side === 1 ? d : 25 - d;
    const board = position({ [at(7)]: side, [at(4)]: side, [at(2)]: side });
    assert.ok(legalTurns(board, side, [4]).every(t => t.moves[0].to !== OFF));
    board.points[at(7)] = 0;
    assert.deepEqual(legalTurns(board, side, [6])[0].moves[0], { from: at(4), to: OFF, die: 6 });
    assert.equal(legalTurns(board, side, [6]).length, 1);
    assert.ok(legalTurns(board, side, [2]).some(t => t.moves[0].to === OFF));
    assert.ok(legalTurns(board, side, [3]).every(t => t.moves[0].to !== OFF));
  }
});

test('single, gammon and backgammon', () => {
  const board = position({ 7: -15 });
  assert.equal(winMultiplier(board, 1), 2);
  board.points[6] = -1;
  assert.equal(winMultiplier(board, 1), 3);
  board.off[-1] = 1;
  assert.equal(winMultiplier(board, 1), 1);
  assert.equal(winMultiplier(position({}, 1), -1), 3);
});

test('seeded computer games finish with legal moves and conserve all 30 checkers', () => {
  let seed = 941;
  const die = () => 1 + ((seed = Math.imul(seed, 16807) >>> 0) >>> 8) % 6;
  for (let game = 0; game < 12; game++) {
    let board = initialBoard();
    for (let n = 0; n < 500; n++) {
      const side = n % 2 ? -1 : 1;
      const plan = bestTurn(legalTurns(board, side, expandRoll(die(), die())), side);
      if (!plan) continue;
      for (const move of plan.moves) board = play(board, side, move);
      assert.deepEqual(board, plan.board);
      for (const player of [1, -1]) {
        const count = board.points.reduce((sum, p) => sum + Math.max(0, p * player), 0);
        assert.equal(count + board.off[player] + board.bar[player], 15);
      }
      if (board.off[side] === 15) break;
    }
    assert.equal(Math.max(...Object.values(board.off)), 15);
  }
});
