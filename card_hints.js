import { formatCardLabel as label, cardColor } from './card_renderer.js';

export function stockHint(message = 'Draw from the stock.') {
  return { source: '#stock', message };
}

// Rank visible legal moves without looking under face-down cards. Each game
// supplies its own placement and stack-size rules.
export function tableauHint(state, { foundation, canPlace, movable, draw, spider = false }) {
  let best;
  function offer(score, source, target, message) {
    if (!best || score > best.score) best = { score, source, target, message };
  }
  function consider(cards, column, index, origin) {
    const card = cards[0];
    const exposed = column >= 0 && index > 0 && !state.tableau[column][index - 1].faceUp;
    const free = origin === 'freecell';
    if (cards.length === 1 && foundation) {
      const slot = foundation(card);
      if (slot >= 0) {
        const safe = card.value <= 2 || state.foundations.filter(stack =>
          stack.length && cardColor(stack[0].suit) !== cardColor(card.suit) &&
          stack.length >= card.value - 1).length === 2;
        offer(safe ? 110 : exposed ? 95 : 50, card, slot,
          'Move ' + label(card) + ' to foundation ' + (slot + 1) + (exposed ? ' to uncover a card.' : '.'));
      }
    }
    state.tableau.forEach((stack, dest) => {
      if (column === dest || !canPlace(card, stack) || !movable(cards, stack, column, index)) return;
      if (!stack.length && column >= 0 && index === 0) return; // moving an entire column to an empty one
      const top = stack.at(-1);
      const suited = spider && top?.suit === card.suit;
      const complete = suited && cards.at(-1).value === 1 && cards.every((c, i) =>
        c.suit === card.suit && c.value === card.value - i) &&
        stack.slice(-(13 - card.value)).length === 13 - card.value &&
        stack.slice(-(13 - card.value)).every((c, i) => c.faceUp && c.suit === card.suit && c.value === 13 - i);
      const rank = complete ? 130 : exposed ? 90 : free ? 70 : origin === 'waste' ? 65 :
        column >= 0 && index === 0 ? 55 : suited ? 45 : top ? 20 : 10;
      const moving = cards.length === 1 ? label(card) : label(card) + ' and ' + (cards.length - 1) + ' below';
      const destination = top ? label(top) : 'empty column ' + (dest + 1);
      offer(rank + (suited ? 5 : 0), cards, top || '#tableau [data-col="' + dest + '"]',
        'Move ' + moving + ' onto ' + destination + (complete ? ' to finish a run.' : exposed ? ' to uncover a card.' : '.'));
    });
  }
  state.tableau.forEach((stack, col) => {
    stack.forEach((card, i) => {
      if (card.faceUp) consider(stack.slice(i), col, i, 'tableau');
    });
  });
  if (state.waste?.length) consider([state.waste.at(-1)], -1, 0, 'waste');
  state.freecells?.forEach(stack => {
    if (stack.length) consider(stack, -1, 0, 'freecell');
  });
  const cell = state.freecells?.findIndex(stack => !stack.length);
  if (cell >= 0) {
    for (const stack of state.tableau) {
      const top = stack.at(-1);
      if (!top) continue;
      const opensAce = stack.length > 1 && foundation(stack.at(-2)) >= 0;
      offer(opensAce ? 60 : 5, top, '.freecell-slot[data-index="' + cell + '"]',
        'Move ' + label(top) + ' to free cell ' + (cell + 1) + (opensAce ? ' to free a foundation card.' : '.'));
    }
  }
  return best ?? draw?.() ?? { message: 'No forward move found. Try Undo.' };
}

// Bounded search through visible choices. Golf can expose another visible
// rank in the same column. TriPeaks only inspects cards already face up.
export function sequenceHint(stacks, waste, legal, bonus = () => 0) {
  const lengths = stacks.map(s => s.length);
  let budget = 3000;
  function search(top, depth) {
    let best = { score: 0 };
    for (let i = 0; i < stacks.length; i++) {
      const card = stacks[i][lengths[i] - 1];
      if (!card || !legal(card, top)) continue;
      lengths[i]--;
      const next = depth > 1 && --budget > 0 ? search(card, depth - 1).score : 0;
      lengths[i]++;
      const score = 10 + next + bonus(card);
      if (score > best.score) best = { score, card };
    }
    return best;
  }
  const { card, score } = search(waste, 5);
  if (!card) return stockHint();
  const run = Math.floor(score / 10);
  return { source: card, target: '#waste', message: 'Play ' + label(card) +
    (run > 1 ? ' to start a run of ' + run + ' visible cards.' : ' on the waste.') };
}

export function pyramidHint(state, isFree, selected) {
  const choices = [];
  state.pyramid.forEach((row, r) => row.forEach((card, c) => {
    if (card && isFree(r, c)) choices.push(card);
  }));
  if (state.waste.length) choices.push(state.waste.at(-1));
  let best;
  for (const [i, card] of choices.entries()) {
    const mates = card.value === 13 ? [null] : choices.slice(i + 1).filter(c => c.value + card.value === 13);
    for (const mate of mates) {
      const removed = [card, mate].filter(Boolean);
      let rank = removed.includes(selected?.card) ? 100 : 0;
      state.pyramid.forEach((row, r) => row.forEach((parent, c) => {
        if (!parent || !state.pyramid[r + 1]) return;
        const children = state.pyramid[r + 1].slice(c, c + 2).filter(Boolean);
        if (children.length && children.every(child => removed.includes(child))) rank += 10;
      }));
      if (!best || rank > best.rank) {
        best = { rank, source: removed, message: mate ?
          'Pair ' + label(card) + ' with ' + label(mate) + ' for 13.' : 'Remove ' + label(card) + ' on its own.' };
      }
    }
  }
  return best ?? stockHint();
}
