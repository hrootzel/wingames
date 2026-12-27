// Video Poker (9-6 Jacks or Better).

import { bindCardSettings } from './card_settings.js';
import { SfxEngine } from './sfx_engine.js';
import { BANK_VIDEO_POKER } from './card_sfx_banks.js';
import { CardLayout } from './card_layout.js';
import { createGameCardRenderer, SUITS } from './card_renderer.js';

import { BET, PAY_TABLE, evaluateHand, optimalHold } from './videopoker_engine.js';

const BIG_WIN_HANDS = new Set(['Royal Flush', 'Straight Flush', 'Four of a Kind']);

const creditsEl = document.getElementById('credits');
const betEl = document.getElementById('bet');
const winEl = document.getElementById('win');
const statusEl = document.getElementById('status');
const handNameEl = document.getElementById('hand-name');
const handOutcomeEl = document.getElementById('hand-outcome');
const cardsEl = document.getElementById('cards');
const paytableEl = document.getElementById('paytable');
const dealBtn = document.getElementById('deal');
const hintBtn = document.getElementById('hint');
const newGameBtn = document.getElementById('new-game');

const sfx = new SfxEngine({ master: 0.6 });
const cardRenderer = createGameCardRenderer(renderCards);
let audioUnlocked = false;

cardRenderer.applyRowClasses(cardsEl);
new CardLayout({ maxScale: 1 }).init({
  constraints: [{ columns: 5, element: cardsEl }],
  observeElements: [cardsEl],
});

let state = initialState();
const paytableRowEls = new Map();

function initialState() {
  return {
    credits: 50,
    deck: [],
    hand: [null, null, null, null, null],
    hold: [false, false, false, false, false],
    hintMask: null,
    showHint: false,
    roundEnded: true,
    lastWin: 0,
    eval: { name: '', win: 0 },
    message: 'Click Deal to start.',
  };
}

function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  sfx.unlock();
}

function buildCardVisual(card) {
  const el = cardRenderer.getCardElement(card);
  cardRenderer.resetCardInlineStyles(el);
  return el;
}

function createDeck() {
  const deck = [];
  let id = 0;
  for (const suit of SUITS) {
    for (let value = 1; value <= 13; value++) {
      deck.push({ id: id++, suit, value, faceUp: true });
    }
  }
  return deck;
}

function shuffle(deck) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

function drawCard() {
  const card = state.deck.pop();
  return card || null;
}

function buildPaytable() {
  if (!paytableEl) return;
  paytableEl.innerHTML = '';
  paytableRowEls.clear();

  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  const hName = document.createElement('th');
  hName.textContent = 'HAND';
  hr.appendChild(hName);
  for (let i = 1; i <= 5; i++) {
    const th = document.createElement('th');
    th.textContent = String(i);
    if (i === BET) th.classList.add('active');
    hr.appendChild(th);
  }
  thead.appendChild(hr);

  const tbody = document.createElement('tbody');
  PAY_TABLE.forEach((row) => {
    const tr = document.createElement('tr');
    tr.dataset.key = row.key;

    const tdName = document.createElement('td');
    tdName.textContent = row.label;
    tr.appendChild(tdName);

    row.payouts.forEach((p, idx) => {
      const td = document.createElement('td');
      td.textContent = String(p);
      if (idx === BET - 1) td.classList.add('active');
      tr.appendChild(td);
    });

    tbody.appendChild(tr);
    paytableRowEls.set(row.key, tr);
  });

  paytableEl.appendChild(thead);
  paytableEl.appendChild(tbody);
}

function dealNewHand() {
  unlockAudio();
  sfx.play(BANK_VIDEO_POKER, 'bet', { step: BET });
  sfx.play(BANK_VIDEO_POKER, 'deal');
  state.credits -= BET;
  state.deck = createDeck();
  shuffle(state.deck);
  state.hand = [drawCard(), drawCard(), drawCard(), drawCard(), drawCard()];
  state.hold = [false, false, false, false, false];
  state.roundEnded = false;
  state.lastWin = 0;
  state.eval = evaluateHand(state.hand);
  state.message = 'Select cards to hold, then click Draw.';
}

function drawReplacements() {
  unlockAudio();
  sfx.play(BANK_VIDEO_POKER, 'draw');
  for (let i = 0; i < 5; i++) {
    if (!state.hold[i]) {
      state.hand[i] = drawCard();
    }
  }
  state.showHint = false;
  state.hintMask = null;
  state.roundEnded = true;
  state.eval = evaluateHand(state.hand);
  state.lastWin = state.eval.win;
  state.credits += state.lastWin;
  state.message = state.lastWin ? `Won ${state.lastWin} (${state.eval.name})` : 'No win. Click Deal to play again.';
  if (state.lastWin > 0) {
    if (state.lastWin >= 25 || BIG_WIN_HANDS.has(state.eval.name)) {
      sfx.play(BANK_VIDEO_POKER, 'payoutBig', { credits: state.lastWin });
    } else {
      sfx.play(BANK_VIDEO_POKER, 'payoutSmall', { credits: state.lastWin });
    }
  } else {
    sfx.play(BANK_VIDEO_POKER, 'lose');
  }
}

function toggleHold(index) {
  if (state.roundEnded) return;
  if (index < 0 || index > 4) return;
  if (!state.hand[index]) return;
  unlockAudio();
  state.hold[index] = !state.hold[index];
  sfx.play(BANK_VIDEO_POKER, 'holdToggle', { on: state.hold[index] });
}

function renderCards() {
  if (!cardsEl) return;
  cardsEl.innerHTML = '';

  for (let i = 0; i < 5; i++) {
    const wrap = document.createElement('div');
    wrap.className = 'vp-card-wrap';
    wrap.dataset.index = String(i);
    if (!state.roundEnded) wrap.classList.add('holdable');
    if (state.showHint && (state.hintMask & (1 << i))) wrap.classList.add('hinted');
    if (state.hold[i]) wrap.classList.add('held');

    const card = state.hand[i] || { faceUp: false };
    wrap.appendChild(buildCardVisual(card));

    const hold = document.createElement('div');
    hold.className = 'vp-hold-label';
    hold.textContent = 'HOLD';
    wrap.appendChild(hold);

    cardsEl.appendChild(wrap);
  }
}

function renderPaytableHighlight() {
  paytableRowEls.forEach((tr) => tr.classList.remove('winner', 'blink'));
  if (!state.eval.name) return;
  const tr = paytableRowEls.get(state.eval.name);
  if (!tr) return;
  tr.classList.add('winner');
  if (state.roundEnded && state.eval.win > 0) {
    tr.classList.add('blink');
  }
}

function isInteractiveTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return target.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON';
}

function getHoldIndexFromKey(event) {
  if (event.key >= '1' && event.key <= '5') {
    return Number(event.key) - 1;
  }
  if (/^Numpad[1-5]$/.test(event.code)) {
    return Number(event.code.slice(-1)) - 1;
  }
  return -1;
}

function render() {
  creditsEl.textContent = String(state.credits);
  betEl.textContent = String(BET);
  winEl.textContent = String(state.lastWin);
  hintBtn.disabled = state.roundEnded;
  hintBtn.setAttribute('aria-pressed', String(state.showHint));
  statusEl.textContent = state.message;
  if (state.showHint) {
    const positions = state.hand.flatMap((_, i) => state.hintMask & (1 << i) ? [i + 1] : []);
    statusEl.textContent = positions.length ? 'Hint: Hold ' + positions.join(', ') + '.' : 'Hint: Discard all five cards.';
  }

  dealBtn.textContent = state.roundEnded ? 'Deal' : 'Draw';

  const name = state.eval.name ? state.eval.name.toUpperCase() : '';
  handNameEl.textContent = name;

  if (state.hand.some((c) => c)) {
    if (state.roundEnded) {
      handOutcomeEl.textContent = state.eval.win ? `Payout: +${state.eval.win} credits` : 'No payout';
    } else {
      handOutcomeEl.textContent = state.eval.name ? `Current: ${state.eval.name} (${state.eval.win} @ bet 5)` : 'Current: no win yet';
    }
  } else {
    handOutcomeEl.textContent = '';
  }

  renderCards();
  renderPaytableHighlight();
}

function attachEvents() {
  bindCardSettings();
  dealBtn.addEventListener('click', () => {
    if (state.roundEnded) {
      dealNewHand();
    } else {
      drawReplacements();
    }
    render();
  });

  hintBtn.addEventListener('click', () => {
    state.hintMask ??= optimalHold(state.hand, state.deck);
    state.showHint = !state.showHint;
    render();
  });

  newGameBtn.addEventListener('click', () => {
    state = initialState();
    render();
  });

  cardsEl.addEventListener('click', (ev) => {
    const target = ev.target instanceof HTMLElement ? ev.target.closest('.vp-card-wrap') : null;
    if (!target) return;
    const idx = Number(target.dataset.index);
    toggleHold(idx);
    state.eval = evaluateHand(state.hand);
    render();
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    const gameButton = ev.target === hintBtn || ev.target === dealBtn;
    if (isInteractiveTarget(ev.target) && !gameButton) return;

    const holdIndex = getHoldIndexFromKey(ev);
    if (holdIndex !== -1) {
      ev.preventDefault();
      toggleHold(holdIndex);
      state.eval = evaluateHand(state.hand);
      render();
      return;
    }

    if (gameButton) return;
    if (ev.key === ' ' || ev.key === 'Spacebar' || ev.key === 'Enter') {
      ev.preventDefault();
      if (state.roundEnded) {
        dealNewHand();
      } else {
        drawReplacements();
      }
      render();
    }
  });
}

function main() {
  buildPaytable();
  attachEvents();
  render();
}

main();
document.addEventListener('pointerdown', unlockAudio, { once: true });
