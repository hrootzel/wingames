import test from 'node:test';
import assert from 'node:assert/strict';
import { act, startRound, dealerStep, handValue, legalActions, reserve, defaultRules } from '../blackjackmd_engine.js';
import { advice } from '../blackjackmd_strategy.js';

const cards = values => values.map(value => ({ value, faceUp: true }));
const game = (values, rules = {}, bank = 1000, bet = 5) =>
  startRound(cards(values).reverse(), { ...defaultRules, ...rules }, bank, bet);
function finish(round) {
  while (round.phase === 'dealer') dealerStep(round);
  assert.equal(round.phase, 'over');
  return round.bank;
}

test('odd stakes, naturals, pushes, surrender and European blackjack', () => {
  assert.equal(finish(game([9, 10, 1, 13])), 1007.5);
  assert.equal(finish(game([1, 10, 1, 13])), 1000);
  assert.equal(finish(game([1, 10, 2, 8])), 995);
  const hand = game([10, 7, 10, 6], { allowSurrender: true });
  act(hand, 'surrender');
  assert.equal(finish(hand), 997.5);
  const european = game([10, 6, 5, 10, 1], { europeanNoHoleCard: true });
  assert.equal(european.dealer.length, 1);
  act(european, 'double');
  assert.equal(finish(european), 990);
  assert.equal(finish(game([1, 10, 1, 10], { europeanNoHoleCard: true })), 1000);
  assert.throws(() => game([], {}, 1, 2));
  assert.throws(() => game([], {}, 10, 1.5));
});

test('dealer reveals, hits soft 17 when configured and settles only once', () => {
  for (const h17 of [true, false]) {
    const round = game([1, 6, 10, 8, 3], { dealerHitsSoft17: h17 });
    act(round, 'stand');
    assert.equal(dealerStep(round), 'reveal');
    assert.equal(finish(round), h17 ? 995 : 1005);
    dealerStep(round);
    assert.equal(round.bank, h17 ? 995 : 1005);
  }
  assert.equal(handValue(cards([1, 1, 6])).soft, true);
  assert.equal(handValue(cards([1, 1, 10])).soft, false);
});

test('splits, doubles and bankroll accounting', () => {
  const round = game([10, 7, 8, 8, 3, 2, 10, 10]);
  act(round, 'split');
  act(round, 'double');
  assert.equal(round.active, 1);
  act(round, 'double');
  assert.equal(finish(round), 1020);
  const aces = game([10, 7, 1, 1, 10, 13]);
  act(aces, 'split');
  act(aces, 'stand');
  act(aces, 'stand');
  assert.equal(finish(aces), 1010);
  const four = game([10, 7, 8, 8, 8, 8, 8, 8, 8, 8]);
  for (let i = 0; i < 3; i++) act(four, 'split');
  assert(!legalActions(four).includes('split'));
  assert.equal(advice(four).action, 'hit');
  for (let i = 0; i < 4; i++) act(four, 'stand');
  assert.equal(finish(four), 980);
  for (const decks of [1, 2, 4, 6, 8]) assert(reserve(decks) <= 52 * decks);
});

test('basic strategy variations and unavailable action fallbacks', () => {
  for (const [values, rules, action] of [
    [[6, 10, 1, 7], {}, 'double'],
    [[6, 10, 1, 7], { doubleAny: false }, 'stand'],
    [[2, 10, 1, 7], {}, 'stand'],
    [[2, 10, 1, 7], { dealerHitsSoft17: true }, 'double'],
    [[1, 6, 5, 6], {}, 'hit'],
    [[1, 6, 5, 6], { decks: 2 }, 'double'],
    [[5, 6, 3, 5], { decks: 1 }, 'double'],
    [[5, 6, 3, 5], { decks: 8 }, 'hit'],
    [[5, 6, 4, 4], { allowDAS: false }, 'hit'],
    [[5, 6, 4, 4], {}, 'split'],
    [[10, 7, 8, 8], { allowSurrender: true }, 'split'],
    [[10, 7, 10, 6], { allowSurrender: true }, 'surrender'],
    [[10, 8, 8], { europeanNoHoleCard: true }, 'hit'],
    [[10, 5, 6], { europeanNoHoleCard: true }, 'hit'],
    [[1, 10, 6], { europeanNoHoleCard: true, allowSurrender: true }, 'surrender'],
  ]) assert.equal(advice(game(values, rules)).action, action, values.join(','));
  const low = game([6, 8, 8, 8], {}, 5);
  assert.equal(advice(low).action, 'stand');
  const afterHit = game([10, 7, 10, 2, 4], { allowSurrender: true });
  act(afterHit, 'hit');
  assert.equal(advice(afterHit).action, 'hit');
  const split = game([6, 10, 8, 8, 3, 2], { allowDAS: false });
  act(split, 'split');
  assert.equal(advice(split).action, 'hit');
});

test('all rule combinations suggest a legal action without using the hole card', () => {
  const switches = Object.keys(defaultRules).filter(key => key !== 'decks');
  for (const decks of [1, 2, 4, 6, 8]) {
    for (let mask = 0; mask < 32; mask++) {
      const rules = { decks };
      switches.forEach((key, i) => rules[key] = !!(mask & (1 << i)));
      for (let up = 1; up <= 10; up++) {
        for (let a = 1; a <= 10; a++) {
          for (let b = a; b <= 10; b++) {
            const r = game(rules.europeanNoHoleCard ? [up, a, b] : [up, 3, a, b], rules);
            if (r.phase !== 'player') continue;
            const pick = advice(r).action;
            assert(legalActions(r).includes(pick));
            if (r.dealer[1]) r.dealer[1].value = 7;
            assert.equal(advice(r).action, pick);
          }
        }
      }
    }
  }
});
