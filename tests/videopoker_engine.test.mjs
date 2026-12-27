import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateHand, optimalHold } from '../videopoker_engine.js';

const deck = [...'cdhs'].flatMap(suit => Array.from({ length: 13 }, (_, i) => ({
  suit, value: i + 1, label: 'A23456789TJQK'[i] + suit,
})));

function parse(labels) {
  return labels.split(' ').map(label => deck.find(card => card.label === label));
}

test('five-coin payouts including both ace straights and the pair cutoff', () => {
  for (const [labels, win] of [
    ['As Ts Js Qs Ks', 4000], ['As 2s 3s 4s 5s', 250], ['8s 8c 8d 3h 8h', 125],
    ['3c 3d 2d 2h 2s', 45], ['As Ts Js Qs 3s', 30], ['Ac Ts Js Qs Ks', 20],
    ['3c 3d 3h 4h 2s', 15], ['3c 3d 4d 4h 2s', 10], ['Jc Jd 4d 5h 2s', 5],
    ['Ac Ad 4d 5h 2s', 5], ['Tc Td 4d 5h 2s', 0],
  ]) assert.equal(evaluateHand(parse(labels)).win, win, labels);
});

// Full-pay examples based on the strategy priorities in
// https://www.casinocenter.com/changing-times-for-video-poker/
test('optimal holds for 9/6 Jacks or Better', () => {
  for (const [labels, mask] of [
    ['As Ts Js Qs Ks', 0b11111],
    ['As Ts 3s Js Qs', 0b11011], // four to a royal beats a flush
    ['Jc Jd Qd Kd 5s', 0b00011], // high pair beats three to a royal
    ['7s 4d 7h 7d 7c', 0b11101], // drop the kicker on a tie
    ['2s 4d 6h 8c Ts', 0],
  ]) {
    const hand = parse(labels);
    const remaining = deck.filter(card => !hand.includes(card));
    assert.equal(optimalHold(hand, remaining), mask, labels);
  }
});
