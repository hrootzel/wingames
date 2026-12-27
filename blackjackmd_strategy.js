import { handValue, legalActions } from './blackjackmd_engine.js';

// Total-dependent basic strategy, checked against the deck/rule charts at
// https://wizardofodds.com/games/blackjack/strategy/4-decks/
// https://www.888casino.com/blog/blackjack-strategy-guide/blackjack-charts/
// Advice sees the current hand and upcard only. Never read the shoe or hole card.
export function advice(round) {
  const legal = legalActions(round);
  if (!legal.length) return null;
  const { cards } = round.hands[round.active];
  const { total, soft } = handValue(cards);
  const { decks, dealerHitsSoft17: h17, allowDAS: das, europeanNoHoleCard: european } = round.rules;
  const single = decks === 1;
  const few = decks <= 2;
  const up = Math.min(round.dealer[0].value, 10);
  const ace = up === 1;
  const pair = cards.length === 2 && cards[0].value === cards[1].value ? cards[0].value : 0;
  const against = (lo, hi) => up >= lo && up <= hi;
  const pick = (action, reason) => ({ action, reason });
  const naturalRisk = european && (ace || up === 10);

  // In no-hole-card play surrender is settled before a dealer natural.
  if (legal.includes('surrender') && !soft) {
    const giveUp = naturalRisk
      ? ace ? (total >= 5 && total <= 7) || (total >= 12 && total <= 17) : total >= 14 && total <= 16
      : (total === 16 && !(pair === 8 && legal.includes('split')) && (up === 10 || (up === 9 && !few) || ace)) ||
        (total === 15 && up === 10 && !single) ||
        (ace && h17 && (total === 15 || total === 17 || (!few && pair === 8))) ||
        (single && pair === 7 && (up === 10 || (ace && h17)));
    if (giveUp) return pick('surrender', 'Limit the loss to half your stake.');
  }

  if (legal.includes('split')) {
    let split = false;
    switch (pair) {
      case 1: split = !(european && ace); break;
      case 8: split = !naturalRisk; break;
      case 9: split = against(2, 6) || against(8, 9); break;
      case 7: split = against(2, few && das ? 8 : 7); break;
      case 6: split = against(das || few ? 2 : 3, das && (single || (decks === 2 && h17)) ? 7 : 6); break;
      case 4: split = das && against(single ? 4 : 5, 6); break;
      case 3: split = against(das ? 2 : single ? 3 : 4, single && das ? 8 : 7); break;
      case 2: split = against(das ? 2 : single ? 3 : 4, 7); break;
    }
    if (split) return pick('split', 'Play each card as the start of a new hand.');
  }

  const stand = soft
    ? total >= 19 || (total === 18 && (against(2, 8) || (few && ace && !h17)))
    : total >= 17 || (total >= 13 && against(2, 6)) || (total === 12 && against(4, 6)) ||
      (single && pair === 7 && up === 10);
  const fallback = stand ? 'stand' : 'hit';
  const double = soft
    ? (total === 12 && against(single ? 5 : 6, 6)) ||
      (total === 19 && up === 6 && (single || (h17 && !few))) ||
      (total === 18 && against(h17 && !single ? 2 : 3, 6)) ||
      (total === 17 && against(single ? 2 : 3, 6)) ||
      (total >= 15 && total <= 16 && against(4, 6)) ||
      (total >= 13 && total <= 14 && against(single || (decks === 2 && h17 && total === 14) ? 4 : 5, 6))
    : (total === 11 && !naturalRisk && (!ace || h17 || few)) ||
      (total === 10 && against(2, 9)) || (total === 9 && against(few ? 2 : 3, 6)) ||
      (total === 8 && single && against(5, 6));
  if (double && legal.includes('double')) {
    return pick('double', 'Take one card at twice the stake. Otherwise ' + fallback + '.');
  }
  if (double) return pick(fallback, 'Doubling is unavailable on this hand.');
  if (stand) return pick('stand', total >= 17 ? 'Keep your total.' : 'Let the dealer risk going bust.');
  return pick('hit', soft || total <= 11 ? 'You can draw without busting.' : 'Improve your total against a strong upcard.');
}
