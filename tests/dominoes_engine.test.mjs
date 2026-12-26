import test from 'node:test';
import assert from 'node:assert/strict';
import { act, deal, ends, isMatador, legalMoves, recommend, RESERVE, TARGET } from '../dominoes_engine.js';

function hand(mode, tiles, chain = [[0, 4]]) {
  return { ...deal(mode), hands: [tiles, [[1, 1]]], chain };
}

test('deal a double-six set once, seven each and fourteen in reserve', () => {
  const s = deal();
  assert.deepEqual(s.hands.map(h => h.length), [7, 7]);
  assert.equal(s.stock.length, 14);
  const all = s.hands.flat().concat(s.stock);
  assert.equal(new Set(all.map(String)).size, 28);
  assert.equal(all.filter(isMatador).length, 4);
  assert.equal(legalMoves(s).length, 7);
  assert.equal(act(s, 'draw'), false);
});

test('Traditional matches blanks and equal pips, orients at both ends and rejects bad plays', () => {
  const s = hand('traditional', [[0, 4], [2, 2], [0, 0]]);
  assert.deepEqual(legalMoves(s), [
    { index: 0, end: 0, tile: [4, 0] },
    { index: 0, end: 1, tile: [4, 0] },
    { index: 2, end: 0, tile: [0, 0] },
  ]);
  assert.equal(act(s, { index: 0, end: 0, tile: [0, 4] }), false);
  assert.equal(act(s, 'pass'), false);
  act(s, legalMoves(s)[0]);
  assert.deepEqual(ends(s.chain), [4, 4]);
  assert.equal(s.turn, 1);
});

test('Matador requires seven, including on doubles, and only wild tiles cover a blank', () => {
  const s = hand('matador', [[0, 3], [4, 4], [3, 3], [0, 0], [1, 6], [2, 5], [3, 4]]);
  const moves = legalMoves(s);
  assert.deepEqual(moves.filter(m => m.end === 0).map(m => m.index), [3, 4, 4, 5, 5, 6, 6]);
  assert.deepEqual(moves.filter(m => m.index < 3), [
    { index: 0, end: 1, tile: [3, 0] },
    { index: 2, end: 1, tile: [3, 3] },
  ]);
  assert.equal(moves.filter(m => m.index === 3).length, 2);
  assert.equal(moves.filter(m => m.index === 5).length, 4);
});

test('either side of a matador can face out and the next play must again total seven', () => {
  for (const exposed of [2, 5]) {
    const s = hand('matador', [[2, 5], [0, 1]]);
    s.hands[1] = [[2, 2], [5, 5]];
    act(s, legalMoves(s).find(m => m.end === 0 && m.tile[0] === exposed));
    assert.deepEqual(ends(s.chain), [exposed, 4]);
    assert.deepEqual(legalMoves(s).map(m => m.tile[1]), [7 - exposed]);
  }
});

test('draw instead of playing a matador, pass only if blocked, subtract pips, carry scores', () => {
  const s = hand('matador', [[1, 6], [2, 2]], [[0, 0]]);
  s.stock = [[2, 3], [2, 4], [5, 5]];
  assert.equal(act(s, 'draw'), true);
  assert.equal(s.turn, 0);
  assert.equal(act(s, 'draw'), false);
  assert.equal(act(s, 'pass'), false);
  s.hands[0].shift();
  assert.equal(act(s, 'pass'), true);
  assert.equal(act(s, 'pass'), true);
  assert.deepEqual(s.scores, [0, 12]);
  assert.equal(s.result.blocked, true);
  const next = deal(s.mode, s);
  assert.equal(next.turn, 1);
  assert.deepEqual(next.scores, s.scores);
  assert.equal(next.result, null);
});

test('ties award no points, going out can win the match, finished hands reject actions', () => {
  const blocked = hand('traditional', [[0, 2]], [[6, 6]]);
  blocked.stock.length = 2;
  act(blocked, 'pass');
  act(blocked, 'pass');
  assert.equal(blocked.result.winner, null);
  assert.deepEqual(blocked.scores, [0, 0]);
  const s = hand('traditional', [[4, 5]]);
  s.scores[0] = 99;
  act(s, legalMoves(s)[0]);
  assert.equal(s.scores[0], 101);
  assert.equal(s.result.match, true);
  assert.equal(act(s, 'draw'), false);
});

for (const mode of ['traditional', 'matador']) {
  test(mode + ' completes seeded matches and conserves all tiles', () => {
    let seed = 593;
    const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
    for (let i = 0; i < 10; i++) {
      let s = deal(mode, null, random);
      for (let round = 0; round < 100; round++) {
        for (let step = 0; step < 45 && !s.result; step++) {
          assert.equal(act(s, recommend(s)), true);
          const all = s.hands.flat().concat(s.chain, s.stock);
          assert.equal(all.length, 28);
          assert.equal(new Set(all.map(([a, b]) => Math.min(a, b) * 7 + Math.max(a, b))).size, 28);
          assert.ok(s.stock.length >= RESERVE);
        }
        assert.ok(s.result);
        if (s.result.match) break;
        s = deal(mode, s, random);
      }
      assert.ok(Math.max(...s.scores) >= TARGET);
    }
  });
}
