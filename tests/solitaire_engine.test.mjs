import test from 'node:test';
import assert from 'node:assert/strict';
import { DealHistory } from '../card_history.js';
import { pyramidHint, sequenceHint, tableauHint } from '../card_hints.js';

const card = (id, value, faceUp = true) => ({ id, value, suit: 'clubs', faceUp });

test('history preserves duplicate Spider ranks, orientation and the restart point', () => {
  const initial = { stock: [card(0, 8, false)], tableau: [[card(52, 8)]] };
  const state = structuredClone(initial);
  const history = new DealHistory(state);
  history.record(history.pack(state));
  const drawn = state.stock.pop();
  drawn.faceUp = true;
  state.tableau[0].push(drawn);
  const undo = history.travel(state, false);
  assert.deepEqual(undo, initial);
  const restored = new DealHistory(null, JSON.parse(JSON.stringify(history)));
  assert.deepEqual(restored.travel(undo, true), state);
  assert.deepEqual(restored.restart(), initial);
  assert.equal(restored.moves, 0);
});

test('sequence hints prefer a visible run and leave the stacks intact', () => {
  const stacks = [[card(0, 4)], [card(1, 8), card(2, 7), card(3, 6)]];
  const original = structuredClone(stacks);
  const hint = sequenceHint(stacks, card(4, 5), (a, b) => Math.abs(a.value - b.value) === 1);
  assert.equal(hint.source.id, 3);
  assert.deepEqual(stacks, original);
});

test('Pyramid suggestions respect a selected card and use only free partners', () => {
  const queen = card(0, 12);
  const ace = card(2, 1);
  const state = { pyramid: [[card(1, 1)], [queen, card(3, 13)]], waste: [ace] };
  const hint = pyramidHint(state, row => row === 1, { card: queen });
  assert.deepEqual(hint.source, [queen, ace]);
});

test('a tableau hint can uncover a card without reading its rank', () => {
  const lead = card(1, 5);
  const hidden = { faceUp: false, get value() { throw new Error('hidden'); } };
  const destination = card(2, 6);
  const hint = tableauHint({ tableau: [[hidden, lead], [destination]] }, {
    canPlace: (moving, stack) => stack.at(-1).value === moving.value + 1,
    movable: () => true,
  });
  assert.deepEqual(hint.source, [lead]);
  assert.equal(hint.target, destination);
});
