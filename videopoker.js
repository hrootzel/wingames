// Video Poker (9-6 Jacks or Better).

import { bindCardSettings } from './card_settings.js';
import { SfxEngine } from './sfx_engine.js';
import { BANK_VIDEO_POKER } from './card_sfx_banks.js';
import { CardLayout } from './card_layout.js';
import { createGameCardRenderer, formatCardLabel, SUITS } from './card_renderer.js';

import { BET, PAY_TABLE, evaluateHand, analyzeHolds } from './videopoker_engine.js';

const BIG_WIN_HANDS = new Set(['Royal Flush', 'Straight Flush', 'Four of a Kind']);

const creditsEl = document.getElementById('credits');
const betEl = document.getElementById('bet');
const winEl = document.getElementById('win');
const statusEl = document.getElementById('status');
const handNameEl = document.getElementById('hand-name');
const byId = id => document.getElementById(id);
const cardsEl = document.getElementById('cards');
const paytableEl = document.getElementById('paytable');
const dealBtn = document.getElementById('deal');
const hintBtn = document.getElementById('hint');
const newGameBtn = document.getElementById('new-game');

const sfx = new SfxEngine({ master: 0.6 });
const cardRenderer = createGameCardRenderer(renderCards);
let audioUnlocked = false;

cardRenderer.applyRowClasses(cardsEl);
new CardLayout({ maxScale: 1, debounceMs: 16 }).init({
  constraints: [{ columns: 5, element: cardsEl }],
  observeElements: [cardsEl],
});

let state = initialState();
const paytableRowEls = new Map();
const warning = byId('warning');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function initialState() {
  return {
    credits: 50,
    deck: [],
    hand: [null, null, null, null, null],
    hold: [false, false, false, false, false],
    analysis: null,
    stats: { hands: 0, paid: 0, best: 0, royals: 0, optimal: 0, missed: 0 },
    showHint: false,
    roundEnded: true,
    lastWin: 0,
    eval: { name: '', win: 0 },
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
  startAnalysis();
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
  state.analysis = null;
  state.roundEnded = true;
  state.eval = evaluateHand(state.hand);
  state.lastWin = state.eval.win;
  state.credits += state.lastWin;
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
  if (byId('haptic').checked) navigator.vibrate?.(15);
  sfx.play(BANK_VIDEO_POKER, 'holdToggle', { on: state.hold[index] });
}

// Calculate during the deal. If workers are unavailable or the user acts
// before a result arrives, the same calculation can run on demand.
let worker;
let dealId = 0;
function startAnalysis() {
  dealId++;
  if (worker === undefined) {
    try {
      worker = new Worker(new URL('./videopoker_worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (data.id === dealId && !state.roundEnded) state.analysis = data.analysis;
      };
      worker.onerror = () => {
        worker.terminate();
        worker = null;
      };
    } catch {
      worker = null;
    }
  }
  worker?.postMessage({ id: dealId, hand: state.hand, deck: state.deck });
}

function analysis() {
  return state.analysis ??= analyzeHolds(state.hand, state.deck);
}

function holdValue() {
  const mask = state.hold.reduce((bits, held, i) => held ? bits | (1 << i) : bits, 0);
  const { best, values } = analysis();
  return { actual: values[mask], optimal: values[best] };
}

function hintText() {
  const { best, values } = analysis();
  const kept = state.hand.filter((_, i) => best & (1 << i));
  if (!kept.length) return 'Discard all five for the highest average payout.';
  if (kept.length === 5) return 'Keep all five for a guaranteed ' + state.eval.win + ' credits.';
  const ranks = new Set(kept.map(c => c.value));
  const suited = kept.every(c => c.suit === kept[0].suit);
  let reason = '';
  if (ranks.size === 1 && kept.length >= 2) {
    reason = ['', '', 'a pair', 'three of a kind', 'four of a kind'][kept.length];
  } else if (ranks.size === 2 && kept.length === 4) {
    reason = 'two pair';
  } else if (suited && kept.length >= 2 && kept.every(c => c.value === 1 || c.value >= 10)) {
    reason = 'a royal flush draw';
  } else if (suited && kept.length === 4) {
    reason = 'a flush draw';
  } else if (kept.length === 4) {
    reason = 'a straight draw';
  }
  const labels = kept.map(card => formatCardLabel(card)).join(' ');
  return 'Hold ' + labels + (reason ? ' for ' + reason : '') + ' · ' + values[best].toFixed(2) + ' credits on average';
}

function recordHand(loss) {
  const stats = state.stats;
  stats.hands++;
  stats.paid += state.lastWin;
  stats.best = Math.max(stats.best, state.lastWin);
  if (state.eval.name === 'Royal Flush') stats.royals++;
  if (loss === 0) stats.optimal++;
  stats.missed += loss;
}

function showStats() {
  const { hands, paid, best, royals, optimal, missed } = state.stats;
  const pct = n => hands ? (n * 100 / hands).toFixed(1) + '%' : '—';
  const rows = {
    'Hands played': hands,
    'Credits wagered': hands * BET,
    'Credits won': paid,
    'Session return': pct(paid / BET),
    'Best hand': PAY_TABLE.find(row => row.payouts[BET - 1] === best)?.key ?? '—',
    'Royal flushes': royals,
    'Optimal holds': pct(optimal),
    'Missed value': missed.toFixed(2) + ' credits',
  };
  const results = byId('results');
  results.replaceChildren();
  for (const [label, value] of Object.entries(rows)) {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    results.append(dt, dd);
  }
}

const examples = [
  '10♠ J♠ Q♠ K♠ A♠', '5♥ 6♥ 7♥ 8♥ 9♥', 'K♠ K♥ K♣ K♦ 7♣',
  'Q♠ Q♦ Q♥ 8♣ 8♥', 'A♦ J♦ 8♦ 6♦ 3♦', '4♥ 5♣ 6♠ 7♥ 8♦',
  '9♥ 9♣ 9♦ J♣ 2♠', 'A♥ A♠ 7♣ 7♦ 4♥', 'J♥ J♦ 6♣ 9♥ 3♠',
];

function showExample(index, target) {
  const label = document.createElement('span');
  label.textContent = PAY_TABLE[index].key;
  target.replaceChildren(label);
  for (const symbol of examples[index].split(' ')) {
    const tile = document.createElement('b');
    tile.textContent = symbol + '\ufe0e';
    if (/[♦♥]/.test(symbol)) tile.className = 'warm';
    target.append(tile);
  }
}

function buildPaytable() {
  PAY_TABLE.forEach(({ key, payouts }, i) => {
    const compact = document.createElement('button');
    const amount = document.createElement('strong');
    amount.textContent = payouts[BET - 1].toLocaleString('en-US');
    compact.append(key, amount);
    paytableEl.append(compact);

    const row = document.querySelector('#full-table tbody').insertRow();
    const name = document.createElement('button');
    name.textContent = key;
    row.insertCell().append(name);
    for (const payout of payouts) row.insertCell().textContent = payout;
    paytableRowEls.set(key, [compact, row]);

    const preview = () => showExample(i, byId('preview'));
    const example = () => showExample(i, byId('example'));
    compact.onfocus = compact.onmouseenter = preview;
    row.onmouseenter = row.onclick = name.onfocus = example;
    compact.onclick = () => {
      preview();
      if (!byId('preview').offsetHeight) {
        byId('full-table').showModal();
        example();
      }
    };
  });
  showExample(0, byId('preview'));
  showExample(0, byId('example'));
}

function renderCards() {
  cardsEl.replaceChildren();
  state.hand.forEach((card, i) => {
    const wrap = document.createElement('button');
    wrap.className = 'vp-card-wrap';
    wrap.dataset.index = i;
    const label = document.createElement('span');
    label.className = 'vp-hold-label';
    label.textContent = 'Held';
    wrap.append(buildCardVisual(card || { faceUp: false }), label);
    cardsEl.append(wrap);
  });
  updateHolds();
}

function updateHolds() {
  [...cardsEl.children].forEach((wrap, i) => {
    const card = state.hand[i];
    const suggested = state.showHint && Boolean(state.analysis.best & (1 << i));
    wrap.disabled = state.roundEnded;
    wrap.classList.toggle('held', state.hold[i]);
    wrap.classList.toggle('hinted', suggested);
    wrap.setAttribute('aria-pressed', String(state.hold[i]));
    const label = card ? formatCardLabel(card) : 'Card back';
    wrap.setAttribute('aria-label', label + (suggested ? ', suggested hold' : ''));
  });
}

function render() {
  creditsEl.textContent = state.credits;
  betEl.textContent = BET;
  winEl.textContent = state.lastWin;
  hintBtn.disabled = state.roundEnded;
  dealBtn.textContent = state.roundEnded ? 'Deal' : 'Draw';
  handNameEl.textContent = state.eval.name || (!state.hand[0] ? 'Ready to play' :
    state.roundEnded ? 'No win' : 'Select your holds');
  handNameEl.classList.toggle('paid', state.lastWin > 0);
  handNameEl.classList.toggle('jackpot', state.lastWin === 4000);
  for (const [key, elements] of paytableRowEls) {
    for (const el of elements) el.classList.toggle('winner', state.eval.name === key);
  }
  showExample(Math.max(0, PAY_TABLE.findIndex(row => row.key === state.eval.name)), byId('preview'));
  renderCards();
  renderStatus();
}

function renderStatus() {
  hintBtn.setAttribute('aria-pressed', String(state.showHint));
  if (state.showHint) statusEl.textContent = hintText();
  else if (!state.roundEnded) statusEl.textContent = 'Hold the cards you want to keep, then draw.';
  else if (state.lastWin === 4000) statusEl.textContent = 'Jackpot! You won 4,000 credits!';
  else if (state.lastWin) statusEl.textContent = 'You won ' + state.lastWin + ' credits!';
  else statusEl.textContent = state.hand[0] ? 'Deal again to play another hand.' : 'Deal five cards to start.';
}

function motionEnabled() {
  return !reducedMotion.matches && !byId('instant').checked;
}

function animateDeal(replacementsOnly) {
  if (!motionEnabled()) return;
  [...cardsEl.children].forEach((wrap, i) => {
    if (replacementsOnly && state.hold[i]) return;
    wrap.animate([
      { opacity: 0, transform: 'perspective(600px) translateY(-22px) rotateY(85deg)' },
      { opacity: 1, transform: 'perspective(600px) translateY(0) rotateY(0)' },
    ], { duration: 170, delay: i * 32, fill: 'backwards', easing: 'ease-out' });
  });
}

let counterFrame;
function celebrate() {
  if (!motionEnabled() || !state.lastWin) return;
  const payout = state.lastWin;
  const start = performance.now() + 250;
  const duration = payout >= 125 ? 950 : 350;
  function count(now) {
    const fraction = Math.min(1, Math.max(0, (now - start) / duration));
    const paid = Math.round(payout * fraction);
    creditsEl.textContent = state.credits - payout + paid;
    winEl.textContent = paid;
    if (fraction < 1) counterFrame = requestAnimationFrame(count);
  }
  count(performance.now());
  const glow = [{ filter: 'brightness(1)' }, { filter: 'brightness(1.45) drop-shadow(0 0 8px #ffd56a)' }, { filter: 'brightness(1)' }];
  const timing = { duration: 550, delay: 250, iterations: payout >= 45 ? 2 : 1 };
  paytableRowEls.get(state.eval.name)[0].animate(glow, timing);
  handNameEl.animate(glow, timing);
  for (const [i, wrap] of [...cardsEl.children].entries()) {
    const rank = state.hand[i].value;
    if (payout === 20 || payout === 30 || payout >= 250 ||
        state.hand.some((c, j) => j !== i && c.value === rank)) {
      wrap.animate(glow, { ...timing, delay: 250 + i * 45 });
    }
  }
  if (!BIG_WIN_HANDS.has(state.eval.name)) return;
  const bursts = payout === 4000 ? 7 : payout === 250 ? 3 : 1;
  for (let burst = 0; burst < bursts; burst++) {
    for (let i = 0; i < 24; i++) {
      const spark = document.createElement('i');
      spark.className = 'spark';
      spark.style.left = [50, 22, 78, 38, 62][burst % 5] + '%';
      spark.style.top = (burst % 2 ? 48 : 22) + '%';
      const angle = i * Math.PI / 12;
      const r = i % 2 ? 95 : 155;
      handNameEl.parentElement.append(spark);
      const animation = spark.animate([
        { transform: 'scale(0.4)', opacity: 1 },
        { transform: 'translate(' + r * Math.cos(angle) + 'px,' + r * Math.sin(angle) + 'px) rotate(135deg)', opacity: 0 },
      ], { delay: 260 + burst * 200, duration: 850, easing: 'ease-out', fill: 'both' });
      animation.onfinish = () => spark.remove();
    }
  }
}

function clearEffects() {
  cancelAnimationFrame(counterFrame);
  document.querySelectorAll('.spark').forEach(el => el.remove());
  for (const el of [handNameEl, ...paytableEl.children]) {
    el.getAnimations().forEach(animation => animation.cancel());
  }
}

let drawing = false;
async function play(force = false) {
  if (drawing) return;
  clearEffects();
  if (state.roundEnded) {
    dealNewHand();
    render();
    animateDeal(false);
    return;
  }
  const { actual, optimal } = holdValue();
  if (!force && byId('trainer').checked && actual < optimal) {
    byId('comparison').textContent = 'Your holds average ' + actual.toFixed(4) +
      ' credits per draw. The best choice averages ' + optimal.toFixed(4) + '.';
    warning.returnValue = '';
    warning.showModal();
    return;
  }
  if (motionEnabled()) {
    drawing = true;
    const discards = [...cardsEl.children].filter((_, i) => !state.hold[i]);
    await Promise.allSettled(discards.map(el => el.animate([
      { opacity: 1 }, { opacity: 0, transform: 'translateY(24px)' },
    ], { duration: 105, fill: 'forwards' }).finished));
    drawing = false;
  }
  drawReplacements();
  recordHand(optimal - actual);
  render();
  animateDeal(true);
  celebrate();
}

function showHint(visible) {
  if (state.roundEnded || drawing) return;
  if (visible) analysis();
  state.showHint = visible;
  updateHolds();
  renderStatus();
}

function choose(index) {
  if (drawing || state.roundEnded) return;
  toggleHold(index);
  updateHolds();
}

function attachEvents() {
  byId('haptic-option').hidden = !navigator.vibrate;
  bindCardSettings({ storageKey: 'wingames.videopoker.settings' });
  const setMotion = () => document.body.classList.toggle('instant', !motionEnabled());
  byId('instant').onchange = setMotion;
  reducedMotion.addEventListener('change', setMotion);
  setMotion();
  for (const button of document.querySelectorAll('[data-open]')) {
    button.onclick = () => {
      if (button.dataset.open === 'stats') showStats();
      byId(button.dataset.open).showModal();
    };
  }
  warning.onclose = () => {
    if (warning.returnValue === 'hint') showHint(true);
    if (warning.returnValue === 'draw') play(true);
  };
  dealBtn.onclick = () => play();
  hintBtn.onclick = () => showHint(!state.showHint);
  newGameBtn.onclick = () => {
    if (drawing) return;
    clearEffects();
    state = initialState();
    render();
  };
  cardsEl.onclick = event => {
    const wrap = event.target.closest('.vp-card-wrap');
    if (!wrap) return;
    choose(Number(wrap.dataset.index));
    // Return pointer players to the Space/Enter shortcut. Keyboard users
    // keep focus so they can toggle the same card again.
    if (event.detail) wrap.blur();
  };
  document.addEventListener('keydown', event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
    if (/^[1-5]$/.test(event.key)) choose(Number(event.key) - 1);
    else if (event.key.toLowerCase() === 'h') showHint(!state.showHint);
    else if (event.key === ' ' || event.key === 'Enter') {
      if (event.target.closest('button')) return;
      play();
    } else return;
    event.preventDefault();
  });
}

buildPaytable();
attachEvents();
render();
document.addEventListener('pointerdown', unlockAudio, { once: true });
