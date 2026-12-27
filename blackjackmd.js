import { bindCasino, showRows, money, haptic, ignoreShortcut } from './card_casino.js';
import { dealCard, motionEnabled, glow, countPayout, clearEffects, burstStars } from './card_effects.js';
import { createGameCardRenderer, SUITS } from './card_renderer.js';
import { CardLayout } from './card_layout.js';
import { BANK_BLACKJACK } from './card_sfx_banks.js';
import { SfxEngine } from './sfx_engine.js';
import { act, createShoe, dealerStep, handValue, legalActions, reserve, startRound } from './blackjackmd_engine.js';
import { advice } from './blackjackmd_strategy.js';

const el = id => document.getElementById(id);
const bet = el('bet');
const dealer = el('dealer-hand');
const players = el('player-hands');
const review = el('review');
const sfx = new SfxEngine({ master: 0.6 });
const sound = (name, payload) => sfx.play(BANK_BLACKJACK, name, payload);
const renderer = createGameCardRenderer(renderHands);
const names = { hit: 'Hit', stand: 'Stand', split: 'Split', double: 'Double', surrender: 'Surrender' };
const startingBank = 1000;
let round, stats;
let shoe = [], shoeDecks;
let previousBet = 0;
let editing = true, showingHint = false, assisted = false;

function rulesFromSettings() {
  return {
    decks: Number(el('decks').value),
    europeanNoHoleCard: el('opt-european').checked,
    allowDAS: el('opt-das').checked,
    doubleAny: el('opt-double-any').checked,
    allowSurrender: el('opt-surrender').checked,
    dealerHitsSoft17: el('opt-hit-soft17').checked,
  };
}

function renderRules() {
  const r = round && !editing && round.phase !== 'over' ? round.rules : rulesFromSettings();
  el('rules-summary').textContent = [
    r.decks + (r.decks === 1 ? ' deck' : ' decks'),
    r.dealerHitsSoft17 ? 'H17' : 'S17', r.allowDAS ? 'DAS' : 'No DAS',
    r.europeanNoHoleCard ? 'ENHC' : '',
  ].filter(Boolean).join(' · ');
  showRows({
    Shoe: r.decks + (r.decks === 1 ? ' deck' : ' decks'),
    'Soft 17': r.dealerHitsSoft17 ? 'Hit' : 'Stand',
    'Hole card': r.europeanNoHoleCard ? 'No' : 'Yes',
    Double: r.doubleAny ? 'Any two' : '10 or 11',
    'After split': r.allowDAS ? 'Allowed' : 'No double',
    Surrender: r.allowSurrender ? 'Allowed' : 'Off',
  }, el('rules'));
}

function newSession() {
  clearEffects([el('net'), el('bank')]);
  round = null;
  shoe = [];
  previousBet = 0;
  editing = true;
  bet.value = 10;
  stats = {
    rounds: 0, hands: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, splits: 0,
    doubles: 0, surrenders: 0, hints: 0, wagered: 0, net: 0,
    solo: { correct: 0, count: 0 }, guided: { correct: 0, count: 0 },
  };
  render();
}

function accuracy({ correct, count }) {
  return count ? (100 * correct / count).toFixed(1) + '% (' + correct + '/' + count + ')' : '—';
}

function showStats() {
  const s = stats;
  showRows({
    Rounds: s.rounds, Hands: s.hands, Wins: s.wins, Losses: s.losses, Pushes: s.pushes,
    Blackjacks: s.blackjacks, Splits: s.splits, Doubles: s.doubles, Surrenders: s.surrenders,
    Wagered: money(s.wagered), 'Net result': money(s.net, true), 'Hints used': s.hints,
    Unassisted: accuracy(s.solo), Assisted: accuracy(s.guided),
  });
}

function summary() {
  showRows({
    Hands: stats.hands, 'Won / lost / tied': [stats.wins, stats.losses, stats.pushes].join(' / '),
    'Net result': money(stats.net, true), Unassisted: accuracy(stats.solo),
  }, el('summary'));
}

function recordResults() {
  stats.rounds++;
  for (const hand of round.hands) {
    stats.hands++;
    stats.wagered += hand.bet;
    stats.net += hand.net;
    if (hand.natural) stats.blackjacks++;
    if (hand.net > 0) stats.wins++;
    else if (hand.net < 0) stats.losses++;
    else stats.pushes++;
  }
}

function bank() {
  return round?.bank ?? startingBank;
}

function setBet(value) {
  if (!editing) return;
  bet.value = Math.min(Math.floor(bank()), Math.max(0, Math.floor(value)));
  sound('bet', { amount: Number(bet.value) });
  updateBet();
}

function updateBet() {
  const amount = Number(bet.value);
  const limit = Math.floor(bank());
  bet.max = limit;
  const valid = Number.isInteger(amount) && amount > 0 && amount <= limit;
  el('deal').disabled = !valid;
  bet.setAttribute('aria-invalid', String(!valid));
  el('repeat').disabled = !previousBet || previousBet > limit;
  el('wager').textContent = money(amount);
  for (const chip of el('chips').children) chip.disabled = amount + Number(chip.value) > limit;
  players.dataset.stake = valid ? money(amount) : '';
  el('status').textContent = valid ? 'Place your bet and deal.' : 'Enter a whole-dollar bet from $1 to ' + money(limit) + '.';
}

function totalText(cards) {
  const { total, soft } = handValue(cards);
  return (soft ? 'Soft ' : '') + total;
}

function cardRow(container, cards) {
  container.replaceChildren(...cards.map(card => renderer.getCardElement(card)));
  container.style.setProperty('--gaps', Math.max(1, cards.length - 1));
}

function renderHands() {
  const visible = round?.dealer.filter(c => c.faceUp) ?? [];
  const bust = handValue(visible).total > 21;
  el('dealer-status').textContent = visible.length ? (bust ? 'Bust · ' : '') + totalText(visible) : '';
  cardRow(dealer, round?.dealer ?? []);
  players.replaceChildren();
  delete players.dataset.stake;
  players.classList.toggle('multi', round?.hands.length > 1);
  for (const [i, hand] of (round?.hands ?? []).entries()) {
    const box = document.createElement('section');
    const active = round.phase === 'player' && i === round.active;
    box.className = 'seat' + (active ? ' active' : '');
    const heading = document.createElement('h2');
    const badge = document.createElement('span');
    badge.textContent = totalText(hand.cards);
    const label = round.hands.length === 1 ? 'Your hand' : 'Hand ' + (i + 1);
    heading.append(label + ' ', badge);
    const row = document.createElement('div');
    row.className = 'hand-cards';
    cardRow(row, hand.cards);
    const note = document.createElement('div');
    note.className = 'note';
    const busted = handValue(hand.cards).total > 21;
    const status = hand.result || (active ? 'Your turn' : busted ? 'Bust' : hand.surrendered
      ? 'Surrender' : hand.doubled ? 'Doubled' : hand.natural ? 'Blackjack' : hand.finished ? 'Stood' : 'Waiting');
    note.textContent = money(hand.bet) + ' · ' + status + (hand.result ? ' ' + money(hand.net, true) : '');
    if (hand.net > 0) box.classList.add('won');
    if (busted || hand.net < 0) box.classList.add('lost');
    box.append(heading, row, note);
    players.append(box);
  }
}

function tip() {
  const { action, reason } = advice(round);
  const total = totalText(round.hands[round.active].cards);
  const up = renderer.formatCardLabel(round.dealer[0]);
  return names[action] + ' · ' + total + ' vs ' + up + '. ' + reason;
}

function renderControls() {
  const legal = legalActions(round);
  const playing = legal.length > 0;
  const over = round?.phase === 'over';
  const broke = over && bank() < 1;
  const canDeal = editing || (over && !broke && previousBet <= bank());
  el('betting').hidden = !editing;
  bet.disabled = !editing;
  el('decisions').hidden = !playing && round?.phase !== 'dealer';
  el('next').hidden = !editing && !over;
  el('new-round').hidden = editing || broke;
  el('restart').hidden = !broke;
  el('deal').hidden = !canDeal;
  el('deal').disabled = !canDeal;
  el('deal').textContent = editing ? 'Deal' : 'Deal again';
  const suggested = showingHint && playing && advice(round).action;
  for (const action of Object.keys(names)) {
    const button = el(action);
    button.disabled = !legal.includes(action);
    button.classList.toggle('suggested', action === suggested);
  }
  el('surrender').hidden = !round?.rules?.allowSurrender;
  el('hint').disabled = !playing;
  el('hint').setAttribute('aria-pressed', String(showingHint));
  if (editing) return updateBet();
  let message;
  if (playing) {
    message = showingHint ? tip() : (round.hands.length > 1 ?
      'Your turn · Hand ' + (round.active + 1) + ' of ' + round.hands.length : 'Your turn');
  } else if (!over) message = 'Dealer’s turn';
  else if (broke) message = 'Below the $1 minimum. Start a new $1,000 session.';
  else if (!canDeal) message = 'Choose a smaller bet to continue.';
  else message = (round.hands.length === 1 ? round.hands[0].result : 'Round total') +
    ' · ' + money(round.bank - round.initialBank, true);
  el('status').textContent = message;
}

function render() {
  el('bank').textContent = money(bank());
  el('wager').textContent = money(round?.hands.reduce((n, h) => n + h.bet, 0) ?? 0);
  el('net').textContent = round?.phase === 'over' ? money(bank() - round.initialBank, true) : '—';
  el('app').dataset.phase = editing ? 'betting' : round.phase;
  renderRules();
  summary();
  renderHands();
  renderControls();
}

function deal() {
  if (el('deal').disabled || el('deal').hidden) return;
  clearEffects([el('net'), el('bank')]);
  const rules = rulesFromSettings();
  if (shoeDecks !== rules.decks || shoe.length < reserve(rules.decks)) {
    shoe = createShoe(rules.decks, SUITS);
    shoeDecks = rules.decks;
    renderer.clearCardPool();
    sound('shuffle');
  }
  if (editing) previousBet = Number(bet.value);
  sound('bet', { amount: previousBet });
  round = startRound(shoe, rules, bank(), previousBet);
  editing = false;
  render();
  document.querySelectorAll('.felt .card').forEach((card, i) => dealCard(card, i * 50));
  sound('dealCard');
  if (round.phase === 'dealer') resolveDealer(440);
}

async function resolveDealer(delay) {
  while (round.phase === 'dealer') {
    if (motionEnabled()) await new Promise(resolve => setTimeout(resolve, delay));
    const event = dealerStep(round);
    if (event === 'settle') break;
    renderHands();
    sound('dealCard');
    const card = dealer.lastElementChild;
    if (event === 'draw') dealCard(card);
    else if (motionEnabled()) card.animate([
      { transform: 'perspective(500px) rotateY(90deg)' }, { transform: 'rotateY(0deg)' },
    ], { duration: 220 });
    delay = 370;
  }
  recordResults();
  render();
  const net = round.bank - round.initialBank;
  const natural = round.hands[0].natural && net > 0;
  sound(natural ? 'blackjack' : net > 0 ? 'win' : net < 0 ? 'lose' : 'push');
  if (net > 0) {
    sound('payout', { ratio: 1 + net / previousBet });
    if (motionEnabled()) {
      el('net').animate(glow, { duration: 600 });
      const final = bank();
      countPayout(net, paid => { el('bank').textContent = money(final - net + paid); }, 0);
      if (natural) burstStars(document.querySelector('.felt'), 3);
    }
  }
}

function decide(action) {
  if (!legalActions(round).includes(action)) return;
  const recommendation = advice(round).action;
  if (el('trainer').checked && action !== recommendation) {
    assisted = true;
    el('explanation').textContent = 'You chose ' + names[action] + '. Basic strategy suggests ' + tip();
    review.querySelector('[value=suggested]').textContent = names[recommendation];
    review.querySelector('[value=original]').textContent = names[action] + ' anyway';
    review.returnValue = '';
    review.onclose = () => {
      if (review.returnValue) perform(review.returnValue === 'suggested' ? recommendation : action);
    };
    review.showModal();
    return;
  }
  perform(action);
}

function perform(action) {
  const score = assisted ? stats.guided : stats.solo;
  score.count++;
  if (advice(round).action === action) score.correct++;
  assisted = showingHint = false;
  const index = round.active;
  const hand = round.hands[index];
  if (action === 'double' || action === 'split') {
    stats[action === 'double' ? 'doubles' : 'splits']++;
    sound('bet', { amount: hand.bet });
  }
  if (action === 'surrender') stats.surrenders++;
  act(round, action);
  haptic();
  render();
  const seat = players.children[index];
  if (action === 'hit' || action === 'double') {
    dealCard(seat.querySelector('.hand-cards').lastElementChild);
    sound('hit');
    if (handValue(hand.cards).total > 21) sound('bust');
  } else if (action === 'split') {
    sound('dealCard');
    if (motionEnabled()) {
      for (const [i, box] of [seat, seat.nextElementSibling].entries()) {
        box.animate([{ transform: 'translateX(' + (i ? -25 : 25) + '%)' }, { transform: 'none' }], { duration: 240 });
        dealCard(box.querySelector('.hand-cards').lastElementChild, 120);
      }
    }
  } else sound('stand');
  if (motionEnabled()) {
    if (action === 'stand') {
      seat.animate([{ transform: 'translateY(-4px)' }, { transform: 'none' }], { duration: 160 });
    }
    if (action === 'split' || action === 'double') el('wager').animate(glow, { duration: 420 });
    if (round.active !== index && round.phase === 'player') {
      players.children[round.active].animate(glow, { duration: 300 });
    }
  }
  if (round.phase === 'dealer') resolveDealer(270);
}

function toggleHint() {
  if (round?.phase !== 'player') return;
  showingHint = !showingHint;
  if (showingHint) {
    stats.hints++;
    assisted = true;
  }
  renderControls();
}

function bindEvents() {
  bindCasino('wingames.blackjackmd', showStats);
  el('options-modal').addEventListener('close', renderRules);
  el('deal').onclick = deal;
  el('restart').onclick = newSession;
  el('new-round').onclick = () => {
    clearEffects([el('net'), el('bank')]);
    round = { phase: 'betting', bank: bank(), hands: [], dealer: [] };
    editing = true;
    bet.value = Math.min(previousBet, Math.floor(bank()));
    render();
    bet.select();
  };
  el('clear').onclick = () => setBet(0);
  el('repeat').onclick = () => setBet(previousBet);
  bet.oninput = updateBet;
  bet.onkeydown = event => {
    if (event.key === 'Enter' && !event.repeat) deal();
  };
  for (const chip of el('chips').children) {
    chip.onclick = () => setBet(Number(bet.value) + Number(chip.value));
  }
  el('hint').onclick = toggleHint;
  for (const action of Object.keys(names)) el(action).onclick = () => decide(action);
  const shortcuts = { d: 'deal', ' ': 'deal', h: 'hit', s: 'stand', o: 'double', p: 'split', r: 'surrender', '?': 'hint' };
  document.addEventListener('keydown', event => {
    if (ignoreShortcut(event)) return;
    const id = shortcuts[event.key.toLowerCase()];
    if (!id || (event.key === ' ' && event.target.closest('button:focus-visible'))) return;
    event.preventDefault();
    if (!el(id).disabled && !el(id).hidden) el(id).click();
  });
  document.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
  document.addEventListener('keydown', () => sfx.unlock(), { once: true, capture: true });
}

new CardLayout({ maxScale: 1.7, debounceMs: 16 }).init({
  constraints: [{ columns: 4, element: dealer }],
  observeElements: [dealer],
});
bindEvents();
newSession();
