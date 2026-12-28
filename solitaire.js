import { createSession } from './card_session.js';
import { tableauHint, stockHint } from './card_hints.js';
import { motionEnabled, invalidMove } from './card_effects.js';
/**
 * Shared play and rendering for Klondike, Yukon and Russian Solitaire.
 */

import { bindCardSettings } from './card_settings.js';
import { SfxEngine } from './sfx_engine.js';
import { BANK_KLONDIKE } from './card_sfx_banks.js';
import { createGameCardRenderer, SUITS, VALUE_LABELS, cardColor } from './card_renderer.js';
import { CardLayout, calcStackSpacing, createDragPreviewCache, hideDragPreview } from './card_layout.js';

const variant = document.body.dataset.solitaire ?? 'klondike';
const hasStock = variant === 'klondike';
const sameSuit = variant === 'russian';

const sfx = new SfxEngine({ master: 0.6 });
const cardRenderer = createGameCardRenderer(render);
let audioUnlocked = false;

// Layout system
const tableauEl = document.getElementById('tableau');
const cardLayout = new CardLayout();

function getStackSpacing(stackLength) {
  const m = cardLayout.metrics;
  return calcStackSpacing({
    stackLength,
    containerTop: tableauEl.getBoundingClientRect().top + window.scrollY,
    cardHeight: m.cardHeight,
    cardWidth: m.cardWidth,
    baseSpacing: m.stackSpacing,
    minSpacing: 10,
    // Leave room for the controls below the long Yukon and Russian columns.
    bottomMargin: hasStock ? 28 : 60,
  });
}

let options;
let state;
let selection = null;
let timerId = null;
let vegasBank = -52;
let lastMode = 'standard';
let clickTracker = { cardKey: null, time: 0 };
let ignoreClicksUntil = 0;
let winFx = null;

const stockEl = document.getElementById('stock');
const wasteEl = document.getElementById('waste');
const foundationEls = Array.from(document.querySelectorAll('.foundation'));
const scoreEl = document.getElementById('score');
const homeCountEl = document.getElementById('home-count');
const timeEl = document.getElementById('time');
const statusEl = document.getElementById('status');
const newBtn = document.getElementById('new-game');
const autoBtn = document.getElementById('auto-move');
const drawSelect = document.getElementById('draw-mode');
const scoreSelect = document.getElementById('score-mode');
const keepVegasCheckbox = document.getElementById('keep-vegas');

let dragState = null;
const dragPreviewCache = createDragPreviewCache();

function cleanupDanglingPreviews() {
  if (dragState && dragState.preview) return;
  hideDragPreview(dragPreviewCache);
}

function createDeck() {
  const deck = [];
  let id = 0;
  for (const suit of SUITS) {
    for (let value = 1; value <= 13; value++) {
      deck.push({ id: id++, suit, value, faceUp: false });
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

function initialScore() {
  if (options.scoreMode === 'vegas') {
    if (options.keepVegas && lastMode === 'vegas') {
      vegasBank -= 52;
    } else {
      vegasBank = -52;
    }
    return vegasBank;
  }
  return 0;
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function startTimer() {
  if (timerId !== null) return;
  timerId = setInterval(() => {
    if (!state.started) return;
    state.timeSeconds += 1;
    if (options.scoreMode === 'standard' && state.timeSeconds % 10 === 0) {
      state.score = Math.max(0, state.score - 2);
    }
    updateVegasBank();
    updateStatus();
  }, 1000);
}

function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  sfx.unlock();
}

function updateVegasBank() {
  if (options.scoreMode === 'vegas') {
    vegasBank = state.score;
  }
}

function newGame() {
  session.abandon();
  stopWinCelebration();
  cleanupDanglingPreviews();
  dragState = null;
  const deck = createDeck();
  shuffle(deck);

  const tableau = [];
  for (let col = 0; col < 7; col++) {
    const stack = deck.splice(0, col + 1);
    stack.forEach((card, idx) => {
      card.faceUp = idx === stack.length - 1;
    });
    tableau.push(stack);
  }

  // Yukon and Russian use the remaining 24 cards as four extra face-up
  // cards on each column except the first, leaving no stock.
  if (!hasStock) {
    for (const stack of tableau.slice(1)) {
      for (const card of deck.splice(0, 4)) {
        card.faceUp = true;
        stack.push(card);
      }
    }
  }

  state = {
    stock: deck,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    score: initialScore(),
    wasteRedeals: 0,
    started: false,
    timeSeconds: 0,
    lastMoveSource: undefined,
    won: false,
  };
  lastMode = options.scoreMode;
  selection = null;
  session.start();
  stopTimer();
  clickTracker = { cardKey: null, time: 0 };
  render();
}

function getFoundationIndex(suit) {
  // An ace may be placed in any slot. Follow its actual location.
  const occupied = state.foundations.findIndex(stack => stack[0]?.suit === suit);
  return occupied >= 0 ? occupied : state.foundations.findIndex(stack => !stack.length);
}

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function canMoveToFoundation(card, stack) {
  if (stack.length === 0) {
    return card.value === 1;
  }
  const top = stack[stack.length - 1];
  return top.suit === card.suit && card.value === top.value + 1;
}

function canMoveToTableau(card, stack) {
  if (stack.length === 0) {
    return card.value === 13;
  }
  const top = stack[stack.length - 1];
  // Only the leading card of a moved group has to fit its destination.
  if (card.value !== top.value - 1) return false;
  return sameSuit ? card.suit === top.suit : cardColor(card.suit) !== cardColor(top.suit);
}

function getRedealThreshold() {
  if (options.scoreMode === 'vegas') {
    return options.drawCount === 3 ? 2 : 0;
  }
  if (options.scoreMode === 'standard') {
    return options.drawCount === 3 ? 3 : 0;
  }
  return Number.POSITIVE_INFINITY;
}

function handleStockClick() {
  unlockAudio();
  if (state.stock.length === 0) {
    handleRedeal();
    return;
  }
  session.before();
  drawFromStock();
  state.started = true;
  startTimer();
  render();
}

function drawFromStock() {
  const draw = Math.min(options.drawCount, state.stock.length);
  selection = null;
  // Pop the top card first so recycling the waste repeats the same order.
  const drawn = state.stock.splice(-draw).reverse();
  drawn.forEach((card) => (card.faceUp = true));
  state.waste.push(...drawn);
  state.lastMoveSource = 'stock';
  sfx.play(BANK_KLONDIKE, 'deal');
}

function handleRedeal() {
  if (state.waste.length === 0) return;

  const threshold = getRedealThreshold();
  if (options.scoreMode === 'vegas' && state.wasteRedeals >= threshold) {
    statusEl.textContent = 'No more redeals in Vegas mode.';
    invalidMove();
    sfx.play(BANK_KLONDIKE, 'invalid');
    return;
  }

  session.before();
  selection = null;
  const cards = [...state.waste].reverse();
  cards.forEach((card) => (card.faceUp = false));
  state.stock = cards;
  state.waste = [];
  state.wasteRedeals += 1;

  if (options.scoreMode === 'standard' && threshold !== Number.POSITIVE_INFINITY && state.wasteRedeals > threshold) {
    state.score = Math.max(0, state.score - (options.drawCount === 3 ? 20 : 100));
    updateVegasBank();
  }
  state.lastMoveSource = 'stock';
  sfx.play(BANK_KLONDIKE, 'deal');
  render();
}

function takeSelectedCards() {
  if (!selection) return [];
  let cards = [];
  if (selection.source === 'tableau') {
    cards = state.tableau[selection.pileIndex].splice(selection.cardIndex);
  } else if (selection.source === 'waste') {
    const card = state.waste.pop();
    if (card) cards = [card];
  } else if (selection.source === 'foundation') {
    const card = state.foundations[selection.pileIndex].pop();
    if (card) cards = [card];
  }
  return cards;
}

function peekSelectedCards() {
  if (!selection) return [];
  if (selection.source === 'tableau') {
    return state.tableau[selection.pileIndex].slice(selection.cardIndex);
  }
  if (selection.source === 'waste') {
    const card = state.waste[state.waste.length - 1];
    return card ? [card] : [];
  }
  if (selection.source === 'foundation') {
    const card = state.foundations[selection.pileIndex][state.foundations[selection.pileIndex].length - 1];
    return card ? [card] : [];
  }
  return [];
}

function flipTopIfNeeded(origin) {
  let flipped = false;
  if (origin.source === 'tableau') {
    const stack = state.tableau[origin.pileIndex];
    if (stack.length > 0) {
      const top = stack[stack.length - 1];
      if (!top.faceUp) {
        top.faceUp = true;
        flipped = true;
        if (options.scoreMode === 'standard') {
          state.score += 5;
          updateVegasBank();
        }
      }
    }
  }
  return flipped;
}

function applyTableauScoring(origin) {
  if (options.scoreMode === 'none') return;
  if (origin.source === 'waste' && options.scoreMode === 'standard') {
    state.score += 5;
  } else if (origin.source === 'foundation') {
    if (options.scoreMode === 'standard') {
      state.score = Math.max(0, state.score - 15);
    } else if (options.scoreMode === 'vegas') {
      state.score -= 5;
    }
  }
  updateVegasBank();
}

function applyFoundationScoring(origin) {
  if (options.scoreMode === 'none') return;
  if (origin.source === 'waste' || origin.source === 'tableau') {
    if (options.scoreMode === 'standard') {
      state.score += 10;
    } else if (options.scoreMode === 'vegas') {
      state.score += 5;
    }
  }
  updateVegasBank();
}

function moveSelectionToTableau(targetIndex, fromDrag = false) {
  if (!selection) return false;
  if (selection.source === 'tableau' && selection.pileIndex === targetIndex) {
    selection = null;
    render();
    return false;
  }
  const moving = peekSelectedCards();
  if (moving.length === 0) return false;
  const targetStack = state.tableau[targetIndex];
  if (!canMoveToTableau(moving[0], targetStack)) {
    if (!fromDrag) {
      invalidMove();
      sfx.play(BANK_KLONDIKE, 'invalid');
    }
    return false;
  }

  session.before();
  const origin = selection;
  const moved = takeSelectedCards();
  targetStack.push(...moved);
  applyTableauScoring(origin);
  sfx.play(BANK_KLONDIKE, 'place');
  if (flipTopIfNeeded(origin)) {
    sfx.play(BANK_KLONDIKE, 'flip');
  }
  selection = null;
  state.started = true;
  startTimer();
  finishIfSafe();
  render();
  checkForWin();
  return true;
}

function moveSelectionToFoundation(targetIndex, fromDrag = false) {
  if (!selection) return false;
  if (selection.source === 'foundation') return false;
  const moving = peekSelectedCards();
  if (moving.length !== 1) return false;

  const destIndex = targetIndex !== undefined ? targetIndex : getFoundationIndex(moving[0].suit);
  const stack = state.foundations[destIndex];
  if (!canMoveToFoundation(moving[0], stack)) {
    if (!fromDrag) {
      invalidMove();
      sfx.play(BANK_KLONDIKE, 'invalid');
    }
    return false;
  }
  if (selection.source === 'tableau') {
    const sourceStack = state.tableau[selection.pileIndex];
    if (selection.cardIndex !== sourceStack.length - 1) {
      if (!fromDrag) {
        invalidMove();
        sfx.play(BANK_KLONDIKE, 'invalid');
      }
      return false;
    }
  }

  session.before();
  const origin = selection;
  const card = takeSelectedCards()[0];
  stack.push(card);
  applyFoundationScoring(origin);
  sfx.play(BANK_KLONDIKE, 'foundation');
  if (flipTopIfNeeded(origin)) {
    sfx.play(BANK_KLONDIKE, 'flip');
  }
  selection = null;
  state.started = true;
  startTimer();
  finishIfSafe();
  render();
  checkForWin();
  return true;
}

function autoMoveOnce() {
  const wasteTop = state.waste[state.waste.length - 1];
  if (wasteTop) {
    const idx = getFoundationIndex(wasteTop.suit);
    if (canMoveToFoundation(wasteTop, state.foundations[idx])) {
      state.foundations[idx].push(state.waste.pop());
      applyFoundationScoring({ source: 'waste', pileIndex: 0, cardIndex: 0 });
      sfx.play(BANK_KLONDIKE, 'foundation');
      return true;
    }
  }

  for (let i = 0; i < state.tableau.length; i++) {
    const col = state.tableau[i];
    const top = col[col.length - 1];
    if (top && top.faceUp) {
      const idx = getFoundationIndex(top.suit);
      if (canMoveToFoundation(top, state.foundations[idx])) {
        state.foundations[idx].push(col.pop());
        applyFoundationScoring({ source: 'tableau', pileIndex: i, cardIndex: col.length });
        sfx.play(BANK_KLONDIKE, 'foundation');
        if (flipTopIfNeeded({ source: 'tableau', pileIndex: i, cardIndex: col.length })) {
          sfx.play(BANK_KLONDIKE, 'flip');
        }
        return true;
      }
    }
  }
  return false;
}

function canFinish() {
  return hasStock && !state.won && !state.stock.length && !state.waste.length &&
    state.tableau.every(stack => stack.every(card => card.faceUp));
}

function finishIfSafe() {
  // A fully exposed Klondike tableau is descending in every column.
  // Complete it within the triggering move so Undo restores the last choice.
  if (canFinish()) while (autoMoveOnce()) { /* move until complete */ }
}

function autoMoveAll() {
  if (state.won) return;
  unlockAudio();
  session.before();
  let moved = false;
  while (autoMoveOnce()) moved = true;
  if (!moved) return session.cancel();
  selection = null;

  state.started = true;
  startTimer();
  render();
  checkForWin();
}

function resetSelection() {
  selection = null;
}

function checkForWin() {
  const complete = state.foundations.every((stack) => stack.length === 13);
  if (complete && !state.won) {
    state.won = true;
    session.finish();
    state.started = false;
    stopTimer();
    selection = null;
    sfx.play(BANK_KLONDIKE, 'win');
    render();
    if (motionEnabled()) startWinCelebration();
  }
}

function stopWinCelebration() {
  if (!winFx) return;
  winFx.running = false;
  if (winFx.rafId) cancelAnimationFrame(winFx.rafId);
  if (winFx.spawnTimer) clearTimeout(winFx.spawnTimer);
  if (winFx.overlay && winFx.overlay.parentElement) {
    winFx.overlay.parentElement.removeChild(winFx.overlay);
  }
  winFx = null;
}

function startWinCelebration() {
  stopWinCelebration();
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const overlay = document.createElement('div');
  overlay.className = 'win-overlay';
  const msg = document.createElement('div');
  msg.className = 'win-message';
  const score = options.scoreMode === 'none' ? '' : `Score: ${state.score} ? `;
  msg.textContent = `You win! ${score}Time: ${formatTime(state.timeSeconds)}`;
  overlay.appendChild(msg);
  document.body.appendChild(overlay);

  const piles = state.foundations.map((stack, idx) => ({ idx, cards: stack.slice() }));
  const pending = [];
  let remaining = true;
  while (remaining) {
    remaining = false;
    for (const pile of piles) {
      if (!pile.cards.length) continue;
      remaining = true;
      const card = pile.cards.pop();
      pending.push({ card, origin: foundationEls[pile.idx].getBoundingClientRect() });
    }
  }

  const particles = [];
  const fx = { overlay, particles, pending, running: true, rafId: 0, spawnTimer: 0, lastTime: performance.now() };
  winFx = fx;

  function spawnOne() {
    if (!fx.running) return;
    const next = fx.pending.pop();
    if (!next) return;
    const card = { suit: next.card.suit, value: next.card.value, faceUp: true };

    const el = buildCardElement(card, 'foundation', 0, 0);
    el.style.position = 'fixed';
    el.style.left = '0px';
    el.style.top = '0px';
    overlay.appendChild(el);

    const startX = next.origin.left + Math.random() * Math.max(0, next.origin.width - cardLayout.metrics.cardWidth);
    const startY = next.origin.top + Math.random() * Math.max(0, next.origin.height - cardLayout.metrics.cardHeight);
    const vx = (Math.random() * 2 - 1) * 760;
    const vy = -(720 + Math.random() * 980);
    const rot = (Math.random() * 2 - 1) * 35;
    const vr = (Math.random() * 2 - 1) * 420;

    particles.push({ el, x: startX, y: startY, vx, vy, rot, vr, resting: false });
    el.style.transform = `translate(${startX}px, ${startY}px) rotate(${rot}deg)`;

    fx.spawnTimer = setTimeout(spawnOne, 55);
  }

  function step(now) {
    if (!fx.running) return;
    const dt = Math.min(0.05, (now - fx.lastTime) / 1000);
    fx.lastTime = now;

    const gravity = 2600;
    const wallBounce = 0.86;
    const floorBounce = 0.78;
    const maxY = window.innerHeight - cardLayout.metrics.cardHeight;
    const airDrag = 0.18;
    const groundDrag = 2.4;
    const groundFriction = 0.9;
    const restVy = 110;
    const restVx = 6;
    const airFactor = Math.exp(-airDrag * dt);
    const groundFactor = Math.exp(-groundDrag * dt);

    let anyMoving = fx.pending.length > 0;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];

      if (!p.resting) {
        p.vy += gravity * dt;
      } else {
        p.vy = 0;
        p.y = maxY;
        p.vx *= groundFactor;
        p.vr *= groundFactor;
        if (Math.abs(p.vx) < restVx) p.vx = 0;
        if (Math.abs(p.vr) < 3) p.vr = 0;
      }

      p.vx *= airFactor;
      p.vr *= airFactor;

      p.x += p.vx * dt;
      if (!p.resting) {
        p.y += p.vy * dt;
      }
      p.rot += p.vr * dt;

      if (p.x + cardLayout.metrics.cardWidth < 0 || p.x > window.innerWidth) {
        p.el.remove();
        particles.splice(i, 1);
        continue;
      }

      if (p.y < 0) {
        p.y = 0;
        p.vy = -p.vy * wallBounce;
      } else if (p.y > maxY) {
        p.y = maxY;
        p.vy = -p.vy * floorBounce;
        p.vx *= groundFriction;
        p.vr *= groundFriction;
        if (Math.abs(p.vy) < restVy) {
          p.vy = 0;
          p.resting = true;
        }
      }

      if (!p.resting || Math.abs(p.vx) > 0.5 || Math.abs(p.vy) > 0.5 || Math.abs(p.vr) > 0.5) {
        anyMoving = true;
      }

      p.el.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${p.rot}deg)`;
    }

    if (!anyMoving) {
      fx.rafId = 0;
      return;
    }
    fx.rafId = requestAnimationFrame(step);
  }

  spawnOne();
  fx.rafId = requestAnimationFrame(step);
}

function groupHint() {
  const cards = peekSelectedCards();
  if (!cards.length) return sameSuit
    ? 'Move any face-up group. Build down by suit.'
    : 'Move any face-up group. Alternate colors.';
  const lead = cards[0];
  const group = cards.length === 1 ? '1 card' : `${cards.length} cards`;
  if (cards.length === 1 && selection.source === 'tableau' &&
      canMoveToFoundation(lead, state.foundations[getFoundationIndex(lead.suit)])) {
    return 'This card can move to a foundation.';
  }
  if (lead.value === 13) return `${group} selected. Move to an empty column.`;
  const rank = VALUE_LABELS[lead.value + 1];
  const target = sameSuit
    ? `the ${rank} of ${lead.suit}`
    : `a ${cardColor(lead.suit) === 'red' ? 'black' : 'red'} ${rank}`;
  return `${group} selected. Build on ${target}.`;
}

function updateStatus() {
  timeEl.textContent = formatTime(state.timeSeconds);
  let status;
  if (hasStock) {
    scoreEl.textContent = options.scoreMode === 'none' ? '-' : state.score.toString();
    const mode = options.scoreMode === 'none' ? 'No score' : options.scoreMode === 'standard' ? 'Standard score' : 'Vegas score';
    status = `Draw ${options.drawCount} | ${mode}`;
  } else {
    homeCountEl.textContent = state.foundations.reduce((count, stack) => count + stack.length, 0);
    status = groupHint();
  }
  statusEl.textContent = state.won ? 'You win! Click New Game to play again.' : status;
}

function readOptions() {
  return {
    drawCount: Number(drawSelect.value),
    scoreMode: scoreSelect.value,
    keepVegas: keepVegasCheckbox.checked,
  };
}

function renderStock() {
  stockEl.innerHTML = '';
  const pile = document.createElement('div');
  pile.className = 'card-back';
  if (state.stock.length === 0) {
    pile.classList.add('empty');
  }
  stockEl.appendChild(pile);
  const count = document.createElement('span');
  count.className = 'stock-count';
  count.textContent = state.stock.length || (state.waste.length && (options.scoreMode !== 'vegas' || state.wasteRedeals < getRedealThreshold()) ? '↻' : '');
  stockEl.append(count);
}

function buildCardElement(card, pileType, cardIndex, pileIndex, { reuse = true } = {}) {
  const el = reuse ? cardRenderer.getCardElement(card) : cardRenderer.createCardElement(card);
  cardRenderer.resetCardInlineStyles(el);
  el.dataset.pile = pileType;
  el.dataset.index = cardIndex.toString();
  if (pileIndex !== undefined) {
    el.dataset.pileindex = pileIndex.toString();
    el.dataset.col = pileIndex.toString();
  }

  let isSelected = false;
  if (selection) {
    const selectedPileMatches = selection.source === pileType && selection.pileIndex === (pileIndex ?? 0);
    if (selectedPileMatches) {
      if (pileType === 'tableau') {
        isSelected = cardIndex >= selection.cardIndex;
      }
      if ((pileType === 'waste' || pileType === 'foundation') && cardIndex === selection.cardIndex) {
        isSelected = true;
      }
    }
  }
  el.classList.toggle('selected', isSelected);

  return el;
}

function buildDragPreview(cards, source, startIndex, pileIndex) {
  if (!dragPreviewCache.el) {
    const wrap = document.createElement('div');
    wrap.className = 'drag-preview';
    wrap.style.display = 'none';
    wrap.style.willChange = 'transform';
    document.body.appendChild(wrap);
    dragPreviewCache.el = wrap;
  } else if (!dragPreviewCache.el.parentElement) {
    document.body.appendChild(dragPreviewCache.el);
  }
  const wrap = dragPreviewCache.el;
  wrap.style.display = '';
  wrap.style.transform = 'translate(-9999px, -9999px)';
  const spacing = dragState?.stackSpacing ?? cardLayout.metrics.stackSpacing;
  cards.forEach((card, idx) => {
    let el = dragPreviewCache.cards[idx];
    if (!el) {
      el = cardRenderer.createCardElement(card, { className: 'selected' });
      el.style.position = 'absolute';
      dragPreviewCache.cards[idx] = el;
      wrap.appendChild(el);
    } else {
      cardRenderer.updateCardElement(el, card, { className: 'selected' });
      el.style.display = '';
    }
    el.style.top = `${idx * spacing}px`;
  });
  for (let i = cards.length; i < dragPreviewCache.cards.length; i++) {
    dragPreviewCache.cards[i].style.display = 'none';
  }
  return wrap;
}

function updateDragPreviewPosition(clientX, clientY) {
  if (!dragState || !dragState.preview) return;
  const x = clientX - dragState.offsetX;
  const y = clientY - dragState.offsetY;
  dragState.preview.style.transform = `translate(${x}px, ${y}px)`;
}

function clearDragPreview() {
  if (dragState?.preview) {
    dragState.preview.style.display = 'none';
    dragState.preview.style.transform = 'translate(-9999px, -9999px)';
    dragState.preview = null;
  }
  cleanupDanglingPreviews();
}

function attemptDrop(clientX, clientY) {
  const target = document.elementFromPoint(clientX, clientY);
  let handled = false;
  if (target) {
    const foundation = target.closest('.foundation');
    if (foundation) {
      const idx = Number(foundation.dataset.index ?? foundation.dataset.pileindex ?? 0);
      handled = moveSelectionToFoundation(idx, true);
    }
    if (!handled) {
      const colEl = target.closest('.tableau-col');
      if (colEl) {
        const idx = Number(colEl.dataset.col ?? 0);
        handled = moveSelectionToTableau(idx, true);
      }
    }
  }
  if (!handled) {
    if (selection) {
      invalidMove();
      sfx.play(BANK_KLONDIKE, 'invalid');
    }
    selection = null;
    render();
  }
  return handled;
}

function handlePointerDown(ev) {
  if (state.won) return;
  unlockAudio();
  const cardEl = ev.target instanceof HTMLElement ? ev.target.closest('.card') : null;
  if (!cardEl) return;
  const sel = selectionFromCardEl(cardEl);
  if (!sel) return;
  const rect = cardEl.getBoundingClientRect();
  // Preserve the tap selection until the pointer crosses the drag threshold.
  dragState = {
    source: sel,
    preview: null,
    offsetX: ev.clientX - rect.left,
    offsetY: ev.clientY - rect.top,
    startX: ev.clientX,
    startY: ev.clientY,
    dragging: false,
    raf: 0,
    pendingX: 0,
    pendingY: 0,
  };
  if (sel.source === 'tableau') {
    dragState.stackSpacing = getStackSpacing(state.tableau[sel.pileIndex].length);
  } else {
    dragState.stackSpacing = cardLayout.metrics.stackSpacing;
  }
  sfx.play(BANK_KLONDIKE, 'pickup');
}

function handlePointerMove(ev) {
  if (!dragState) return;
  const dist = Math.hypot(ev.clientX - dragState.startX, ev.clientY - dragState.startY);
  if (!dragState.dragging && dist < 4) return;
  if (!dragState.dragging) {
    selection = dragState.source;
    const cards = peekSelectedCards();
    if (cards.length === 0 || !selection) {
      dragState = null;
      return;
    }
    dragState.preview = buildDragPreview(cards, selection.source, selection.cardIndex, selection.pileIndex);
    dragState.dragging = true;
  }
  ev.preventDefault();
  updateDragPreviewPosition(ev.clientX, ev.clientY);
}

function handlePointerUp(ev) {
  if (!dragState) return;
  if (dragState.dragging) {
    ev.preventDefault();
    attemptDrop(ev.clientX, ev.clientY);
    clearDragPreview();
    ignoreClicksUntil = performance.now() + 200;
  } else {
    // Not a drag; let the click tracker consider this click
  }
  dragState = null;
}

function handlePointerCancel() {
  clearDragPreview();
  dragState = null;
  selection = null;
  render();
}

function selectionFromCardEl(cardEl) {
  const pileType = cardEl.dataset.pile;
  if (!pileType)
    return null;
  const pileIndex = Number(cardEl.dataset.pileindex ?? cardEl.dataset.col ?? 0);
  const cardIndex = Number(cardEl.dataset.index ?? 0);
  if (pileType === 'tableau') {
    const stack = state.tableau[pileIndex];
    if (!stack || !stack[cardIndex] || !stack[cardIndex].faceUp) return null;
    return { source: 'tableau', pileIndex, cardIndex };
  }
  if (pileType === 'waste') {
    if (state.waste.length === 0) return null;
    return { source: 'waste', pileIndex: 0, cardIndex: state.waste.length - 1 };
  }
  if (pileType === 'foundation') {
    const stack = state.foundations[pileIndex];
    if (!stack || stack.length === 0) return null;
    return { source: 'foundation', pileIndex, cardIndex: stack.length - 1 };
  }
  return null;
}

function isTopFaceUp(sel) {
  if (!sel)
    return false;
  if (sel.source === 'tableau') {
    const stack = state.tableau[sel.pileIndex];
    if (!stack || stack.length === 0)
      return false;
    if (sel.cardIndex !== stack.length - 1)
      return false;
    return !!stack[sel.cardIndex].faceUp;
  }
  if (sel.source === 'waste') {
    if (sel.cardIndex !== state.waste.length - 1)
      return false;
    const card = state.waste[sel.cardIndex];
    return !!card && !!card.faceUp;
  }
  return false;
}

function handleCardClick(sel, card) {
  const now = performance.now();
  if (now < ignoreClicksUntil) {
    return;
  }
  const isDouble = clickTracker.cardKey === card.id && now - clickTracker.time < 450;
  selection = sel;
  if (isDouble && isTopFaceUp(sel)) {
    moveSelectionToFoundation();
    clickTracker = { cardKey: null, time: 0 };
    return;
  }
  clickTracker = { cardKey: card.id, time: now };
  render();
}

function renderWaste() {
  wasteEl.innerHTML = '';
  const visible = options.drawCount === 3 ? Math.min(3, state.waste.length) : Math.min(1, state.waste.length);
  const start = state.waste.length - visible;
  const wasteSpacing = Math.round(cardLayout.metrics.cardGap * 1.8);
  for (let i = 0; i < visible; i++) {
    const card = state.waste[start + i];
    const el = buildCardElement(card, 'waste', start + i);
    el.style.left = `${i * wasteSpacing}px`;
    el.style.zIndex = `${i}`;
    wasteEl.appendChild(el);
  }
}

function renderFoundations() {
  foundationEls.forEach((container, idx) => {
    container.innerHTML = '';
    container.dataset.index = idx.toString();
    const stack = state.foundations[idx];
    container.classList.toggle('empty', stack.length === 0);
    if (stack.length === 0) return;
    const top = stack[stack.length - 1];
    const el = buildCardElement(top, 'foundation', stack.length - 1, idx);
    container.appendChild(el);
  });
}

function renderTableau() {
  // Measuring an empty tableau can shrink the page and reset the scroll position.
  const spacings = state.tableau.map(stack => getStackSpacing(stack.length));
  tableauEl.innerHTML = '';
  state.tableau.forEach((stack, colIdx) => {
    const spacing = spacings[colIdx];
    const col = cardRenderer.createStackElement({
      className: 'tableau-col', dataset: { col: colIdx }, length: stack.length, spacing,
    });

    stack.forEach((card, idx) => {
      const el = buildCardElement(card, 'tableau', idx, colIdx);
      el.style.top = `${idx * spacing}px`;
      col.appendChild(el);
    });

    if (!hasStock && selection && selection.pileIndex !== colIdx && selection.source === 'tableau') {
      const lead = peekSelectedCards()[0];
      if (lead && canMoveToTableau(lead, stack)) (col.lastElementChild || col).classList.add('legal-drop');
    }
    tableauEl.appendChild(col);
  });
}

function render() {
  if (hasStock) {
    renderStock();
    renderWaste();
  }
  renderFoundations();
  renderTableau();
  updateStatus();
  autoBtn.disabled = state.won;
  cleanupDanglingPreviews();
  session.rendered();
}

function attachEvents() {
  document.addEventListener('pointerdown', handlePointerDown);
  document.addEventListener('pointermove', handlePointerMove);
  document.addEventListener('pointerup', handlePointerUp);
  document.addEventListener('pointercancel', handlePointerCancel);

  // Initialize layout system with ResizeObserver
  cardLayout.init({
    constraints: [{ columns: 7, element: tableauEl }],
    observeElements: [tableauEl],
    onUpdate: () => state && render(),
  });

  stockEl?.addEventListener('click', handleStockClick);

  wasteEl?.addEventListener('click', (ev) => {
    const target = ev.target instanceof HTMLElement ? ev.target.closest('.card') : null;
    if (!target) return;
    const idx = state.waste.length - 1;
    if (idx < 0) return;
    const card = state.waste[idx];
    const sel = { source: 'waste', pileIndex: 0, cardIndex: idx };
    handleCardClick(sel, card);
  });

  foundationEls.forEach((el, idx) => {
    el.addEventListener('click', () => {
      if (performance.now() < ignoreClicksUntil || state.won) return;
      if (selection && selection.source !== 'foundation') {
        moveSelectionToFoundation(idx);
        return;
      }
      if (!state.foundations[idx].length) return;
      const topIndex = state.foundations[idx].length - 1;
      selection = { source: 'foundation', pileIndex: idx, cardIndex: topIndex };
      render();
    });
  });

  tableauEl.addEventListener('click', (ev) => {
    if (performance.now() < ignoreClicksUntil || state.won) return;
    const cardEl = ev.target instanceof HTMLElement ? ev.target.closest('.card') : null;
    const colEl = ev.target instanceof HTMLElement ? ev.target.closest('.tableau-col') : null;
    if (!colEl) return;
    const colIndex = Number(colEl.dataset.col);

    if (!cardEl) {
      if (selection) {
        moveSelectionToTableau(colIndex);
      }
      return;
    }

    const cardIndex = Number(cardEl.dataset.index);
    const stack = state.tableau[colIndex];
    const card = stack[cardIndex];
    if (!card.faceUp) {
      resetSelection();
      render();
      return;
    }

    if (selection && (selection.source !== 'tableau' || selection.pileIndex !== colIndex)
        && moveSelectionToTableau(colIndex)) return;
    const sel = { source: 'tableau', pileIndex: colIndex, cardIndex };
    handleCardClick(sel, card);
  });

  newBtn.addEventListener('click', () => session.requestNew(newGame));
  autoBtn.addEventListener('click', autoMoveAll);

  if (!hasStock) {
    options = { scoreMode: 'none' };
    bindCardSettings();
    return;
  }

  bindCardSettings({
    storageKey: 'wingames.klondike',
    onRedeal() {
      options = readOptions();
      newGame();
    },
  });
  options = readOptions();
  function syncBankControl() {
    keepVegasCheckbox.disabled = scoreSelect.value !== 'vegas';
  }
  syncBankControl();
  scoreSelect.addEventListener('change', syncBankControl);
  document.getElementById('options-modal').addEventListener('close', syncBankControl);
  keepVegasCheckbox.addEventListener('change', () => {
    options.keepVegas = keepVegasCheckbox.checked;
  });
}

const session = createSession({
  game: variant,
  mode: () => hasStock ? 'Klondike · Draw ' + options.drawCount + ' · ' + options.scoreMode :
    sameSuit ? 'Russian Solitaire' : 'Yukon',
  current: () => state,
  restore(saved) {
    stopTimer();
    stopWinCelebration();
    clearDragPreview();
    dragState = selection = null;
    clickTracker = { cardKey: null, time: 0 };
    state = saved;
    lastMode = options.scoreMode;
    updateVegasBank();
    if (state.started && !state.won) startTimer();
    render();
  },
  suggest: () => tableauHint(state, {
    foundation(card) {
      const index = getFoundationIndex(card.suit);
      return index >= 0 && canMoveToFoundation(card, state.foundations[index]) ? index : -1;
    },
    canPlace: canMoveToTableau,
    movable: () => true,
    draw() {
      if (state.stock.length) return stockHint();
      if (state.waste.length && (options.scoreMode !== 'vegas' || state.wasteRedeals < getRedealThreshold())) {
        return stockHint('Recycle the waste to draw again.');
      }
    },
  }),
});

attachEvents();
if (!session.resume()) newGame();
document.addEventListener('pointerdown', unlockAudio, { once: true });
