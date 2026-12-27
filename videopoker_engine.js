export const BET = 5;
export const PAY_TABLE = [
  { key: 'Royal Flush', label: 'ROYAL FLUSH', payouts: [250, 500, 750, 1000, 4000] },
  { key: 'Straight Flush', label: 'STRAIGHT FLUSH', payouts: [50, 100, 150, 200, 250] },
  { key: 'Four of a Kind', label: '4 OF A KIND', payouts: [25, 50, 75, 100, 125] },
  { key: 'Full House', label: 'FULL HOUSE', payouts: [9, 18, 27, 36, 45] },
  { key: 'Flush', label: 'FLUSH', payouts: [6, 12, 18, 24, 30] },
  { key: 'Straight', label: 'STRAIGHT', payouts: [4, 8, 12, 16, 20] },
  { key: 'Three of a Kind', label: '3 OF A KIND', payouts: [3, 6, 9, 12, 15] },
  { key: 'Two Pair', label: '2 PAIR', payouts: [2, 4, 6, 8, 10] },
  { key: 'Jacks or Better', label: 'JACKS OR BETTER', payouts: [1, 2, 3, 4, 5] },
];


// One bit per rank, starting with ace. Aces also complete 10-J-Q-K.
const ROYAL = (0b1111 << 9) | 1;
const HIGH_CARDS = (0b111 << 10) | 1;
const straights = new Uint8Array(1 << 13);
for (let low = 0; low <= 8; low++) straights[0b11111 << low] = 1;
straights[ROYAL] = 1;

const payouts = Object.fromEntries(PAY_TABLE.map(row => [row.key, row.payouts[BET - 1]]));
payouts[''] = 0;

// Reuse the same scorer for play and hints without allocating per draw.
function classify(cards) {
  let ranks = 0, pairs = 0, trips = 0;
  let flush = true;
  for (let i = 0; i < 5; i++) {
    const bit = 1 << (cards[i].value - 1);
    if (trips & bit) return 'Four of a Kind';
    trips |= pairs & bit;
    pairs |= ranks & bit;
    ranks |= bit;
    if (cards[i].suit !== cards[0].suit) flush = false;
  }

  if (pairs) {
    // Each rank seen at least twice contributes one bit, including triples.
    const multiplePairs = pairs & (pairs - 1);
    if (trips) return multiplePairs ? 'Full House' : 'Three of a Kind';
    if (multiplePairs) return 'Two Pair';
    return pairs & HIGH_CARDS ? 'Jacks or Better' : '';
  }
  if (flush && ranks === ROYAL) return 'Royal Flush';
  if (straights[ranks]) return flush ? 'Straight Flush' : 'Straight';
  return flush ? 'Flush' : '';
}

export function evaluateHand(cards) {
  const name = cards && cards.every(Boolean) ? classify(cards) : '';
  return { name, win: payouts[name] };
}

export function optimalHold(hand, deck) {
  return analyzeHolds(hand, deck).best;
}

export function analyzeHolds(hand, deck) {
  const totals = new Float64Array(32);
  const counts = new Uint32Array(32);
  const cards = [...hand, ...deck];
  const final = new Array(5);

  // Each possible final hand belongs to exactly one hold. Its original
  // cards (indices 0-4) identify that hold, regardless of deck order.
  function visit(start, depth, mask) {
    if (depth === 5) {
      totals[mask] += payouts[classify(final)];
      counts[mask]++;
      return;
    }
    for (let i = start; i <= cards.length - (5 - depth); i++) {
      final[depth] = cards[i];
      visit(i + 1, depth + 1, i < 5 ? mask | (1 << i) : mask);
    }
  }
  visit(0, 0, 0);

  const values = totals.map((total, mask) => total / counts[mask]);
  let best = 0;
  for (let mask = 1; mask < 32; mask++) {
    if (values[mask] > values[best]) best = mask;
  }
  return { best, values };
}
