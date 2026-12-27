// Amounts are whole-dollar stakes. Half-dollar returns are exact in JS.
export const defaultRules = {
  decks: 8, europeanNoHoleCard: false, allowSurrender: false,
  allowDAS: true, doubleAny: true, dealerHitsSoft17: false,
};

export function handValue(cards) {
  const low = cards.reduce((n, c) => n + Math.min(c.value, 10), 0);
  const soft = low <= 11 && cards.some(c => c.value === 1);
  return { total: low + (soft ? 10 : 0), soft };
}

export function createShoe(decks, suits) {
  const shoe = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of suits) {
      for (let value = 1; value <= 13; value++) {
        shoe.push({ id: shoe.length, suit, value, faceUp: true });
      }
    }
  }
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
  }
  return shoe;
}

// Only shuffle between rounds. Each of four hands and the dealer can draw
// at most one card worth up to ten after a total of at most 21. Even the
// lowest possible ranks in the reserve must cover that worst case.
export function reserve(decks) {
  let count = 0, sum = 0;
  while (sum <= 5 * 31) {
    sum += Math.min(10, 1 + Math.floor(count / (4 * decks)));
    count++;
  }
  return Math.max(count, decks * 10);
}

function makeHand(cards, bet, fromSplit = false) {
  return {
    cards, bet, fromSplit, natural: !fromSplit && handValue(cards).total === 21,
    finished: false, doubled: false, surrendered: false,
  };
}

export function startRound(shoe, rules, bank, bet) {
  if (!Number.isInteger(bet) || bet < 1 || bet > bank) throw new RangeError('Invalid wager');
  const dealer = [shoe.pop()];
  if (!rules.europeanNoHoleCard) {
    const hole = shoe.pop();
    hole.faceUp = false;
    dealer.push(hole);
  }
  const hand = makeHand([shoe.pop(), shoe.pop()], bet);
  hand.finished = hand.natural || handValue(dealer).total === 21;
  return {
    shoe, rules, bank: bank - bet, initialBank: bank, dealer, hands: [hand],
    active: 0, phase: hand.finished ? 'dealer' : 'player',
  };
}

export function legalActions(round) {
  if (round?.phase !== 'player') return [];
  const { hands, active, bank, rules } = round;
  const hand = hands[active];
  const { cards, bet, fromSplit } = hand;
  const actions = ['stand', 'hit'];
  if (cards.length === 2) {
    if (rules.allowSurrender) actions.push('surrender');
    if (bank >= bet) {
      if (hands.length < 4 && cards[0].value === cards[1].value) actions.push('split');
      if ((!fromSplit || rules.allowDAS) && (rules.doubleAny || [10, 11].includes(handValue(cards).total))) {
        actions.push('double');
      }
    }
  }
  return actions;
}

export function act(round, action) {
  if (!legalActions(round).includes(action)) throw new Error('Unavailable action');
  const { hands, active, shoe } = round;
  const hand = hands[active];
  if (action === 'split') {
    round.bank -= hand.bet;
    const [a, b] = hand.cards;
    hands.splice(active, 1, makeHand([a, shoe.pop()], hand.bet, true),
      makeHand([b, shoe.pop()], hand.bet, true));
    return;
  }
  if (action === 'double') {
    round.bank -= hand.bet;
    hand.bet *= 2;
    hand.doubled = true;
  }
  if (action === 'surrender') hand.surrendered = true;
  if (action === 'hit' || action === 'double') hand.cards.push(shoe.pop());
  if (action === 'hit' && handValue(hand.cards).total < 21) return;
  hand.finished = true;
  if (++round.active === hands.length) round.phase = 'dealer';
}

function settle(hand, dealer, natural) {
  const { total } = handValue(hand.cards);
  if (hand.surrendered) return ['Surrender', -0.5];
  if (total > 21) return ['Bust', -1];
  if (natural) return hand.natural ? ['Push', 0] : ['Dealer blackjack', -1];
  if (hand.natural) return ['Blackjack', 1.5];
  if (dealer > 21 || total > dealer) return ['Win', 1];
  return total === dealer ? ['Push', 0] : ['Loss', -1];
}

// Advance one visible event so normal and instant play use identical rules.
export function dealerStep(round) {
  if (round.phase !== 'dealer') return;
  const { dealer, hands, rules } = round;
  if (dealer[1]?.faceUp === false) {
    dealer[1].faceUp = true;
    return 'reveal';
  }
  const { total, soft } = handValue(dealer);
  const live = hands.filter(h => !h.surrendered && handValue(h.cards).total <= 21);
  const mustHit = total < 17 || (total === 17 && soft && rules.dealerHitsSoft17);
  if ((dealer.length === 1 && live.length) || (mustHit && live.some(h => !h.natural))) {
    dealer.push(round.shoe.pop());
    return 'draw';
  }
  for (const hand of hands) {
    const [result, multiplier] = settle(hand, total, dealer.length === 2 && total === 21);
    hand.result = result;
    hand.net = hand.bet * multiplier;
    round.bank += hand.bet + hand.net;
  }
  round.phase = 'over';
  return 'settle';
}
