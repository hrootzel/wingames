import { createSession } from './card_session.js';
import { tableauHint, stockHint } from './card_hints.js';
import { motionEnabled } from './card_effects.js';
import { bindCardSettings, readSetting, writeSetting } from './card_settings.js';
import { createGameCardRenderer, SUITS, cardColor } from './card_renderer.js';
import { CardLayout, calcStackSpacing, createDragPreviewCache, hideDragPreview } from './card_layout.js';

const TABLEAU_COLS = 8;
const FREECELL_SLOTS = 4;
const FOUNDATION_SLOTS = 4;
const DEAL_MAX = 32000;

const SIZE_PRESETS = {
  sm: { width: 72, height: 100, spacing: 20 },
  md: { width: 88, height: 120, spacing: 24 },
  lg: { width: 104, height: 144, spacing: 28 },
};

const freecellsEl = document.getElementById('freecells');
const foundationsEl = document.getElementById('foundations');
const tableauEl = document.getElementById('tableau');
const dealEl = document.getElementById('deal-number');
const movesEl = document.getElementById('moves');
const timeEl = document.getElementById('time');
const statusEl = document.getElementById('status');
const newBtn = document.getElementById('new-game');
const autoMoveBtn = document.getElementById('auto-move');
const selectGameBtn = document.getElementById('select-game');
const statsBtn = document.getElementById('stats');
const optionsBtn = document.getElementById('options');

const selectGameModal = document.getElementById('select-game-modal');
const selectGameInput = document.getElementById('select-game-input');
const selectGameOk = document.getElementById('select-game-ok');
const selectGameCancel = document.getElementById('select-game-cancel');

const statsModal = document.getElementById('stats-modal');
const statsPlayedEl = document.getElementById('stats-played');
const statsWonEl = document.getElementById('stats-won');
const statsWinrateEl = document.getElementById('stats-winrate');
const statsStreakEl = document.getElementById('stats-streak');
const statsBestStreakEl = document.getElementById('stats-best-streak');
const statsBestTimeEl = document.getElementById('stats-best-time');
const statsBestMovesEl = document.getElementById('stats-best-moves');
const statsCloseBtn = document.getElementById('stats-close');

const optDealMode = document.getElementById('opt-deal-mode');
const optSupermove = document.getElementById('opt-supermove');
const optDisableCap = document.getElementById('opt-disable-cap');
const optAutoFoundation = document.getElementById('opt-auto-foundation');
const optOutlineValid = document.getElementById('opt-outline-valid');
const optCardSize = document.getElementById('opt-card-size');

const cardRenderer = createGameCardRenderer(render);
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
    tightenStart: 12,
    tightenEnd: 28,
  });
}

let options = loadOptions();
let stats = loadStats();

let state = null;
let selection = null;
let dragState = null;
const dragPreviewCache = createDragPreviewCache();
let dropIndicator = null;
let timerId = null;
let clickTracker = { cardKey: null, time: 0 };
let ignoreClicksUntil = 0;
let currentDealNumber = 1;
let winOverlay = null;

function loadOptions() {
  const raw = readSetting('freecellOptions');
  if (!raw) {
    return {
      dealMode: 'microsoft',
      allowSupermove: true,
      disableSupermoveCap: false,
      autoFoundation: true,
      outlineValid: true,
      cardSize: 'md',
    };
  }
  try {
    const parsed = JSON.parse(raw);
    return {
      dealMode: parsed.dealMode === 'random' ? 'random' : 'microsoft',
      allowSupermove: parsed.allowSupermove !== false,
      disableSupermoveCap: parsed.disableSupermoveCap === true,
      autoFoundation: parsed.autoFoundation !== false,
      outlineValid: parsed.outlineValid !== false,
      cardSize: ['sm', 'md', 'lg'].includes(parsed.cardSize) ? parsed.cardSize : 'md',
    };
  } catch {
    return {
      dealMode: 'microsoft',
      allowSupermove: true,
      disableSupermoveCap: false,
      autoFoundation: true,
      outlineValid: true,
      cardSize: 'md',
    };
  }
}

function saveOptions() {
  writeSetting('freecellOptions', JSON.stringify(options));
}

function loadStats() {
  const raw = readSetting('freecellStats');
  if (!raw) {
    return { gamesPlayed: 0, gamesWon: 0, currentStreak: 0, bestStreak: 0, bestTime: null, bestMoves: null };
  }
  try {
    const parsed = JSON.parse(raw);
    return {
      gamesPlayed: parsed.gamesPlayed || 0,
      gamesWon: parsed.gamesWon || 0,
      currentStreak: parsed.currentStreak || 0,
      bestStreak: parsed.bestStreak || 0,
      bestTime: Number.isFinite(parsed.bestTime) ? parsed.bestTime : null,
      bestMoves: Number.isFinite(parsed.bestMoves) ? parsed.bestMoves : null,
    };
  } catch {
    return { gamesPlayed: 0, gamesWon: 0, currentStreak: 0, bestStreak: 0, bestTime: null, bestMoves: null };
  }
}

function saveStats() {
  writeSetting('freecellStats', JSON.stringify(stats));
}

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function stopWinPopup() {
  if (!winOverlay) return;
  if (winOverlay.parentElement) {
    winOverlay.parentElement.removeChild(winOverlay);
  }
  winOverlay = null;
}

function showWinPopup() {
  stopWinPopup();
  const overlay = document.createElement('div');
  overlay.className = 'win-overlay';
  const msg = document.createElement('div');
  msg.className = 'win-message';
  msg.textContent = `You win! Time: ${formatTime(state.timeSeconds)} Moves: ${state.moves} (New Game to restart)`;
  overlay.appendChild(msg);
  document.body.appendChild(overlay);
  winOverlay = overlay;
}

function openModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove('hidden');
}

function closeModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.add('hidden');
}

function updateStatsDisplay() {
  statsPlayedEl.textContent = String(stats.gamesPlayed);
  statsWonEl.textContent = String(stats.gamesWon);
  const winRate = stats.gamesPlayed ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0;
  statsWinrateEl.textContent = `${winRate}%`;
  statsStreakEl.textContent = String(stats.currentStreak);
  statsBestStreakEl.textContent = String(stats.bestStreak);
  statsBestTimeEl.textContent = stats.bestTime != null ? formatTime(stats.bestTime) : '-';
  statsBestMovesEl.textContent = stats.bestMoves != null ? String(stats.bestMoves) : '-';
}

function recordGameEnd(won) {
  stats.gamesPlayed += 1;
  if (won) {
    stats.gamesWon += 1;
    stats.currentStreak += 1;
    stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak);
    if (stats.bestTime == null || state.timeSeconds < stats.bestTime) {
      stats.bestTime = state.timeSeconds;
    }
    if (stats.bestMoves == null || state.moves < stats.bestMoves) {
      stats.bestMoves = state.moves;
    }
  } else {
    stats.currentStreak = 0;
  }
  saveStats();
}

function applyOptions() {
  document.documentElement.dataset.cardSize = options.cardSize;
  cardLayout.refresh();
  if (!optDealMode.closest('dialog').open) optDealMode.value = options.dealMode;
  optSupermove.checked = options.allowSupermove;
  optDisableCap.checked = options.disableSupermoveCap;
  optDisableCap.disabled = !options.allowSupermove;
  optAutoFoundation.checked = options.autoFoundation;
  optOutlineValid.checked = options.outlineValid;
  optCardSize.value = options.cardSize;
  saveOptions();
  if (!options.outlineValid) clearDropIndicator();
}

function makeMsRand(seed) {
  let state = seed | 0;
  return {
    next() {
      state = (Math.imul(214013, state) + 2531011) & 0x7fffffff;
      return (state >>> 16) & 0x7fff;
    },
  };
}

function makeDeck() {
  const deck = [];
  let id = 0;
  for (let value = 1; value <= 13; value++) {
    for (const suit of SUITS) {
      deck.push({ id: id++, suit, value, faceUp: true });
    }
  }
  return deck;
}

function dealMicrosoft(gameNumber) {
  const rng = makeMsRand(gameNumber);
  const deck = makeDeck();
  const dealt = [];
  for (let remaining = deck.length; remaining > 0; remaining--) {
    const i = rng.next() % remaining;
    const last = remaining - 1;
    [deck[i], deck[last]] = [deck[last], deck[i]];
    dealt.push(deck[last]);
  }
  return dealRoundRobin(dealt);
}

function dealRandom() {
  const deck = makeDeck();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return dealRoundRobin(deck);
}

function dealRoundRobin(cards) {
  const columns = Array.from({ length: TABLEAU_COLS }, () => []);
  cards.forEach((card, idx) => {
    columns[idx % TABLEAU_COLS].push(card);
  });
  return columns;
}

function resetState({ dealNumber, tableau }) {
  stopWinPopup();
  state = {
    tableau,
    freecells: Array.from({ length: FREECELL_SLOTS }, () => []),
    foundations: Array.from({ length: FOUNDATION_SLOTS }, () => []),
    dealNumber,
    moves: 0,
    timeSeconds: 0,
    started: false,
    won: false,
  };
  selection = null;
  dragState = null;
  stopTimer();
  session.start();
  updateStatus('Ready');
  render();
}

function newGame({ dealNumber, randomize } = {}) {
  session.abandon();
  if (options.dealMode === 'microsoft') {
    let nextNumber = dealNumber ?? currentDealNumber ?? 1;
    if (randomize) {
      nextNumber = 1 + Math.floor(Math.random() * DEAL_MAX);
    }
    const safeNumber = Math.max(1, Math.min(DEAL_MAX, nextNumber));
    currentDealNumber = safeNumber;
    resetState({ dealNumber: safeNumber, tableau: dealMicrosoft(safeNumber) });
  } else {
    currentDealNumber = null;
    resetState({ dealNumber: null, tableau: dealRandom() });
  }
}

function updateStatus(text, tone = 'normal') {
  statusEl.textContent = text;
  statusEl.classList.toggle('status-warning', tone === 'warning');
}

function updateHud() {
  dealEl.textContent = state.dealNumber ? String(state.dealNumber) : 'Random';
  movesEl.textContent = String(state.moves);
  timeEl.textContent = formatTime(state.timeSeconds);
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
    if (!state.started || state.won) return;
    state.timeSeconds += 1;
    updateHud();
  }, 1000);
}

function tableauSpacingForStack(stackLength) {
  return getStackSpacing(stackLength);
}

function canPlaceOnTableau(card, stack) {
  if (stack.length === 0) return true;
  const top = stack[stack.length - 1];
  return cardColor(card.suit) !== cardColor(top.suit) && card.value === top.value - 1;
}

function canPlaceOnFoundation(card, stack, destIndex) {
  if (stack.length === 0) {
    return card.value === 1 && card.suit === SUITS[destIndex];
  }
  const top = stack[stack.length - 1];
  return card.suit === top.suit && card.value === top.value + 1;
}

function isValidTableauSequence(cards) {
  if (cards.length <= 1) return true;
  for (let i = 0; i < cards.length - 1; i++) {
    const a = cards[i];
    const b = cards[i + 1];
    if (cardColor(a.suit) === cardColor(b.suit)) return false;
    if (a.value !== b.value + 1) return false;
  }
  return true;
}

function countEmptyFreeCells(freePiles) {
  let n = 0;
  for (const pile of freePiles) {
    if (pile.length === 0) n += 1;
  }
  return n;
}

function countEmptyTableauCols(tableauPiles) {
  let n = 0;
  for (const col of tableauPiles) {
    if (col.length === 0) n += 1;
  }
  return n;
}

function emptyBufferCols(tableauPiles, destIsEmptyTableau) {
  const emptyCols = countEmptyTableauCols(tableauPiles);
  const usable = destIsEmptyTableau ? (emptyCols - 1) : emptyCols;
  return Math.max(0, usable);
}

function maxMovableToTableau({ tableauPiles, freePiles, destIsEmptyTableau }) {
  const free = countEmptyFreeCells(freePiles);
  const emptyBuffers = emptyBufferCols(tableauPiles, destIsEmptyTableau);
  return (free + 1) * (1 << emptyBuffers);
}

function maxMovableToNonEmptyTableau(tableauPiles, freePiles) {
  return maxMovableToTableau({ tableauPiles, freePiles, destIsEmptyTableau: false });
}

function maxMovableToEmptyTableau(tableauPiles, freePiles) {
  return maxMovableToTableau({ tableauPiles, freePiles, destIsEmptyTableau: true });
}

function getStack(source) {
  if (source.type === 'tableau') return state.tableau[source.index];
  if (source.type === 'freecell') return state.freecells[source.index];
  return state.foundations[source.index];
}

function peekSelectionCards(sel) {
  if (!sel) return [];
  const stack = getStack(sel.source);
  if (sel.source.type === 'tableau') {
    return stack.slice(sel.cardIndex);
  }
  const card = stack[stack.length - 1];
  return card ? [card] : [];
}

function isTopCardInTableau(sel) {
  if (!sel || sel.source.type !== 'tableau') return false;
  const stack = state.tableau[sel.source.index];
  return sel.cardIndex === stack.length - 1;
}

function applyMove(source, dest, cards) {
  const destStack = getStack(dest);
  destStack.push(...cards);

  state.moves += 1;
  if (!state.started) {
    state.started = true;
    startTimer();
  }
  selection = null;
  render();
  checkForWin();
}

function moveSelectionToTableau(destIndex, fromDrag = false) {
  if (state.won) return false;
  if (!selection) return false;
  if (selection.source.type === 'tableau' && selection.source.index === destIndex) {
    selection = null;
    render();
    return false;
  }
  const moving = peekSelectionCards(selection);
  if (moving.length === 0) return false;
  const destStack = state.tableau[destIndex];
  if (!canPlaceOnTableau(moving[0], destStack)) {
    if (!fromDrag) updateStatus('Invalid move.');
    return false;
  }
  if (moving.length > 1 && (!options.allowSupermove || selection.source.type !== 'tableau')) return false;
  if (selection.source.type === 'tableau' && !isValidTableauSequence(moving)) return false;

  const destIsEmpty = destStack.length === 0;
  if (options.allowSupermove && !options.disableSupermoveCap) {
    const maxMove = maxMovableToTableau({
      tableauPiles: state.tableau,
      freePiles: state.freecells,
      destIsEmptyTableau: destIsEmpty,
    });
    if (moving.length > maxMove) {
      const capType = destIsEmpty ? 'empty' : 'non-empty';
      updateStatus(`Blocked by supermove cap (${maxMove}) for ${capType}`, 'warning');
      return false;
    }
  }

  const sourceStack = getStack(selection.source);
  session.before();
  const removed = selection.source.type === 'tableau' ? sourceStack.splice(selection.cardIndex) : [sourceStack.pop()];
  applyMove(selection.source, { type: 'tableau', index: destIndex }, removed);
  return true;
}

function moveSelectionToFreecell(destIndex, fromDrag = false) {
  if (state.won) return false;
  if (!selection) return false;
  const destStack = state.freecells[destIndex];
  if (destStack.length !== 0) {
    if (!fromDrag) updateStatus('Free cell occupied.');
    return false;
  }
  const moving = peekSelectionCards(selection);
  if (moving.length !== 1) return false;
  if (selection.source.type === 'tableau' && !isTopCardInTableau(selection)) return false;

  const sourceStack = getStack(selection.source);
  session.before();
  const removed = selection.source.type === 'tableau' ? sourceStack.splice(selection.cardIndex) : [sourceStack.pop()];
  applyMove(selection.source, { type: 'freecell', index: destIndex }, removed);
  return true;
}

function moveSelectionToFoundation(destIndex, fromDrag = false) {
  if (state.won) return false;
  if (!selection) return false;
  const moving = peekSelectionCards(selection);
  if (moving.length !== 1) return false;
  if (selection.source.type === 'tableau' && !isTopCardInTableau(selection)) return false;
  const destStack = state.foundations[destIndex];
  if (!canPlaceOnFoundation(moving[0], destStack, destIndex)) {
    if (!fromDrag) updateStatus('Invalid foundation move.');
    return false;
  }

  const sourceStack = getStack(selection.source);
  session.before();
  const removed = selection.source.type === 'tableau' ? sourceStack.splice(selection.cardIndex) : [sourceStack.pop()];
  applyMove(selection.source, { type: 'foundation', index: destIndex }, removed);
  return true;
}

function moveSelectionToAutoFoundation() {
  if (!selection) return false;
  const moving = peekSelectionCards(selection);
  if (moving.length !== 1) return false;
  const destIndex = SUITS.indexOf(moving[0].suit);
  if (destIndex < 0) return false;
  return moveSelectionToFoundation(destIndex, true);
}

function autoMoveOnce() {
  if (!state || state.won) return false;

  for (let i = 0; i < TABLEAU_COLS; i++) {
    const stack = state.tableau[i];
    if (!stack.length) continue;
    const card = stack[stack.length - 1];
    const destIndex = SUITS.indexOf(card.suit);
    if (destIndex < 0) continue;
    if (!canPlaceOnFoundation(card, state.foundations[destIndex], destIndex)) continue;
    session.before();
    const removed = [stack.pop()];
    applyMove({ type: 'tableau', index: i }, { type: 'foundation', index: destIndex }, removed);
    return true;
  }

  return false;
}

function autoMoveAll() {
  if (!state || state.won) return;
  selection = null;
  clearDragPreview();
  dragState = null;

  let movedAny = false;
  let moved = false;
  do {
    moved = autoMoveOnce();
    movedAny = movedAny || moved;
  } while (moved && !state.won);

  if (!movedAny) {
    render();
  }
}


function checkForWin() {
  const complete = state.foundations.every((stack) => stack.length === 13);
  if (!complete || state.won) return;
  state.won = true;
  stopTimer();
  selection = null;
  session.finish();
  updateStatus('You win! Click New Game to play again.');
  updateHud();
  if (motionEnabled()) showWinPopup();
}

function buildCardElement(card, pileType, pileIndex, cardIndex, { reuse = true } = {}) {
  const el = reuse ? cardRenderer.getCardElement(card) : cardRenderer.createCardElement(card);
  cardRenderer.resetCardInlineStyles(el);
  el.dataset.pile = pileType;
  el.dataset.index = String(cardIndex);
  el.dataset.pileindex = String(pileIndex);

  let isSelected = false;
  if (selection) {
    const samePile = selection.source.type === pileType && selection.source.index === pileIndex;
    if (samePile) {
      if (pileType === 'tableau') {
        isSelected = cardIndex >= selection.cardIndex;
      } else {
        isSelected = cardIndex === selection.cardIndex;
      }
    }
  }
  el.classList.toggle('selected', isSelected);

  return el;
}

function renderFreecells() {
  freecellsEl.innerHTML = '';
  for (let i = 0; i < FREECELL_SLOTS; i++) {
    const slot = document.createElement('div');
    slot.className = 'pile freecell-slot';
    slot.dataset.pile = 'freecell';
    slot.dataset.index = String(i);
    const stack = state.freecells[i];
    if (stack.length === 0) {
      slot.classList.add('empty');
    } else {
      const card = stack[stack.length - 1];
      slot.appendChild(buildCardElement(card, 'freecell', i, 0));
    }
    freecellsEl.appendChild(slot);
  }
}

function renderFoundations() {
  foundationsEl.innerHTML = '';
  for (let i = 0; i < FOUNDATION_SLOTS; i++) {
    const slot = document.createElement('div');
    slot.className = 'pile foundation-slot';
    slot.dataset.pile = 'foundation';
    slot.dataset.index = String(i);
    slot.dataset.suit = SUITS[i];
    const stack = state.foundations[i];
    if (stack.length === 0) {
      slot.classList.add('empty');
      slot.append(cardRenderer.suitIcon(SUITS[i], 'foundation-suit'));
    } else {
      const card = stack[stack.length - 1];
      slot.appendChild(buildCardElement(card, 'foundation', i, stack.length - 1));
    }
    foundationsEl.appendChild(slot);
  }
}

function renderTableau() {
  // Measuring an empty tableau can shrink the page and reset the scroll position.
  const spacings = state.tableau.map(stack => tableauSpacingForStack(stack.length));
  tableauEl.innerHTML = '';
  state.tableau.forEach((stack, colIdx) => {
    const spacing = spacings[colIdx];
    const col = cardRenderer.createStackElement({
      className: 'tableau-col', dataset: { col: colIdx }, length: stack.length, spacing,
    });
    stack.forEach((card, idx) => {
      const el = buildCardElement(card, 'tableau', colIdx, idx);
      el.style.top = `${idx * spacing}px`;
      col.appendChild(el);
    });
    tableauEl.appendChild(col);
  });
}

function render() {
  if (!state) return;
  renderFreecells();
  renderFoundations();
  renderTableau();
  updateHud();
  const free = countEmptyFreeCells(state.freecells);
  const capacity = !options.allowSupermove ? 1 : options.disableSupermoveCap ? '∞' :
    maxMovableToNonEmptyTableau(state.tableau, state.freecells);
  document.getElementById('capacity').textContent = free + ' free · Max ' + capacity;
  cleanupDanglingPreviews();
  session.rendered();
}

function cleanupDanglingPreviews() {
  if (dragState && dragState.preview) return;
  hideDragPreview(dragPreviewCache);
}

function buildDragPreview(cards, pileType, startIndex, pileIndex) {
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
  clearDropIndicator();
  cleanupDanglingPreviews();
}

function clearDropIndicator() {
  if (!dropIndicator) return;
  dropIndicator.el.classList.remove(dropIndicator.className);
  dropIndicator = null;
}

function setDropIndicator(el, className) {
  if (!el || !className) {
    clearDropIndicator();
    return;
  }
  if (dropIndicator && dropIndicator.el === el && dropIndicator.className === className) return;
  clearDropIndicator();
  el.classList.add(className);
  dropIndicator = { el, className };
}

function evaluateTableauDrop(destIndex, moving) {
  if (!selection) return { ok: false, reason: 'BUILD_RULE' };
  if (selection.source.type === 'tableau' && selection.source.index === destIndex) {
    return { ok: false, reason: 'BUILD_RULE' };
  }
  const cards = moving || (dragState && dragState.movingCards) || peekSelectionCards(selection);
  if (cards.length === 0) return { ok: false, reason: 'BUILD_RULE' };
  const sequenceValid =
    selection.source.type !== 'tableau'
      ? true
      : dragState && typeof dragState.sequenceValid === 'boolean'
        ? dragState.sequenceValid
        : isValidTableauSequence(cards);
  const destStack = state.tableau[destIndex];
  if (!canPlaceOnTableau(cards[0], destStack)) return { ok: false, reason: 'BUILD_RULE' };
  if (selection.source.type !== 'tableau' && cards.length > 1) return { ok: false, reason: 'BUILD_RULE' };
  if (!sequenceValid) return { ok: false, reason: 'BUILD_RULE' };
  if (!options.allowSupermove && cards.length > 1) return { ok: false, reason: 'BUILD_RULE' };

  if (cards.length > 1 && options.allowSupermove && !options.disableSupermoveCap) {
    const destIsEmpty = destStack.length === 0;
    const maxMove =
      dragState && typeof dragState.maxMoveEmpty === 'number'
        ? (destIsEmpty ? dragState.maxMoveEmpty : dragState.maxMoveNonEmpty)
        : maxMovableToTableau({
            tableauPiles: state.tableau,
            freePiles: state.freecells,
            destIsEmptyTableau: destIsEmpty,
          });
    if (cards.length > maxMove) return { ok: false, reason: 'CAP' };
  }
  return { ok: true };
}

function evaluateFreecellDrop(destIndex, moving) {
  if (!selection) return { ok: false, reason: 'BUILD_RULE' };
  if (selection.source.type === 'freecell' && selection.source.index === destIndex) {
    return { ok: false, reason: 'BUILD_RULE' };
  }
  const cards = moving || (dragState && dragState.movingCards) || peekSelectionCards(selection);
  if (cards.length !== 1) return { ok: false, reason: 'BUILD_RULE' };
  const destStack = state.freecells[destIndex];
  if (destStack.length !== 0) return { ok: false, reason: 'BUILD_RULE' };
  return { ok: true };
}

function evaluateFoundationDrop(destIndex, moving) {
  if (!selection) return { ok: false, reason: 'BUILD_RULE' };
  if (selection.source.type === 'foundation' && selection.source.index === destIndex) {
    return { ok: false, reason: 'BUILD_RULE' };
  }
  const cards = moving || (dragState && dragState.movingCards) || peekSelectionCards(selection);
  if (cards.length !== 1) return { ok: false, reason: 'BUILD_RULE' };
  const destStack = state.foundations[destIndex];
  if (!canPlaceOnFoundation(cards[0], destStack, destIndex)) return { ok: false, reason: 'BUILD_RULE' };
  return { ok: true };
}

function dropIndicatorClass(result) {
  if (result.ok) return 'drop-ok';
  return result.reason === 'CAP' ? 'drop-cap' : 'drop-rule';
}

function updateDropIndicator(clientX, clientY) {
  if (!options.outlineValid) {
    clearDropIndicator();
    return;
  }
  if (!selection || !dragState || !dragState.dragging) {
    clearDropIndicator();
    return;
  }
  const target = document.elementFromPoint(clientX, clientY);
  if (!target) {
    if (dragState.lastDropKey) {
      clearDropIndicator();
      dragState.lastDropKey = null;
    }
    return;
  }
  const freecellSlot = target.closest('.freecell-slot');
  if (freecellSlot) {
    const idx = Number(freecellSlot.dataset.index);
    const key = `freecell:${idx}`;
    if (dragState.lastDropKey === key) return;
    const highlightEl = freecellSlot.querySelector('.card') || freecellSlot;
    const result = evaluateFreecellDrop(idx, dragState.movingCards);
    setDropIndicator(highlightEl, dropIndicatorClass(result));
    dragState.lastDropKey = key;
    return;
  }
  const foundationSlot = target.closest('.foundation-slot');
  if (foundationSlot) {
    const idx = Number(foundationSlot.dataset.index);
    const key = `foundation:${idx}`;
    if (dragState.lastDropKey === key) return;
    const highlightEl = foundationSlot.querySelector('.card') || foundationSlot;
    const result = evaluateFoundationDrop(idx, dragState.movingCards);
    setDropIndicator(highlightEl, dropIndicatorClass(result));
    dragState.lastDropKey = key;
    return;
  }
  const colEl = target.closest('.tableau-col');
  if (colEl) {
    const idx = Number(colEl.dataset.col);
    const key = `tableau:${idx}`;
    if (dragState.lastDropKey === key) return;
    const highlightEl = colEl.querySelector('.card:last-child') || colEl;
    const result = evaluateTableauDrop(idx, dragState.movingCards);
    setDropIndicator(highlightEl, dropIndicatorClass(result));
    dragState.lastDropKey = key;
    return;
  }
  if (dragState.lastDropKey) {
    clearDropIndicator();
    dragState.lastDropKey = null;
  }
}

function selectionFromCardEl(cardEl) {
  const pileType = cardEl.dataset.pile;
  const pileIndex = Number(cardEl.dataset.pileindex ?? 0);
  const cardIndex = Number(cardEl.dataset.index ?? 0);
  if (pileType === 'tableau') {
    const stack = state.tableau[pileIndex];
    if (!stack || !stack[cardIndex]) return null;
    const sequence = stack.slice(cardIndex);
    if (!isValidTableauSequence(sequence)) return null;
    if (!options.allowSupermove && cardIndex !== stack.length - 1) return null;
    return { source: { type: 'tableau', index: pileIndex }, cardIndex };
  }
  if (pileType === 'freecell') {
    const stack = state.freecells[pileIndex];
    if (!stack.length) return null;
    return { source: { type: 'freecell', index: pileIndex }, cardIndex: 0 };
  }
  if (pileType === 'foundation') {
    const stack = state.foundations[pileIndex];
    if (!stack.length) return null;
    return { source: { type: 'foundation', index: pileIndex }, cardIndex: stack.length - 1 };
  }
  return null;
}

function isTopCard(sel) {
  if (!sel) return false;
  if (sel.source.type === 'tableau') return isTopCardInTableau(sel);
  return true;
}

function handleCardClick(sel, card) {
  const now = performance.now();
  if (now < ignoreClicksUntil) return;
  const isDouble = clickTracker.cardKey === card.id && now - clickTracker.time < 450;
  selection = sel;
  if (isDouble && options.autoFoundation && isTopCard(sel)) {
    moveSelectionToAutoFoundation();
    clickTracker = { cardKey: null, time: 0 };
    return;
  }
  clickTracker = { cardKey: card.id, time: now };
  render();
}

function handlePointerDown(ev) {
  if (state.won) return;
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
    stackSpacing: cardLayout.metrics.stackSpacing,
    raf: 0,
    pendingX: 0,
    pendingY: 0,
    movingCards: null,
    sequenceValid: true,
    maxMoveEmpty: null,
    maxMoveNonEmpty: null,
    lastDropKey: null,
  };
  if (sel.source.type === 'tableau') {
    dragState.stackSpacing = tableauSpacingForStack(state.tableau[sel.source.index].length);
  }
}

function handlePointerMove(ev) {
  if (!dragState) return;
  const dist = Math.hypot(ev.clientX - dragState.startX, ev.clientY - dragState.startY);
  if (!dragState.dragging && dist < 4) return;
  if (!dragState.dragging) {
    selection = dragState.source;
    const cards = peekSelectionCards(selection);
    if (cards.length === 0 || !selection) {
      dragState = null;
      return;
    }
    dragState.movingCards = cards;
    dragState.sequenceValid = selection.source.type !== 'tableau' ? true : isValidTableauSequence(cards);
    if (options.allowSupermove && !options.disableSupermoveCap && cards.length > 1) {
      dragState.maxMoveEmpty = maxMovableToTableau({
        tableauPiles: state.tableau,
        freePiles: state.freecells,
        destIsEmptyTableau: true,
      });
      dragState.maxMoveNonEmpty = maxMovableToTableau({
        tableauPiles: state.tableau,
        freePiles: state.freecells,
        destIsEmptyTableau: false,
      });
    }
    dragState.preview = buildDragPreview(cards, selection.source.type, selection.cardIndex, selection.source.index);
    dragState.dragging = true;
  }
  ev.preventDefault();
  updateDragPreviewPosition(ev.clientX, ev.clientY);
  updateDropIndicator(ev.clientX, ev.clientY);
}

function attemptDrop(clientX, clientY) {
  const target = document.elementFromPoint(clientX, clientY);
  let handled = false;
  if (target) {
    const freecellSlot = target.closest('.freecell-slot');
    if (freecellSlot) {
      const idx = Number(freecellSlot.dataset.index);
      handled = moveSelectionToFreecell(idx, true);
    }
    if (!handled) {
      const foundationSlot = target.closest('.foundation-slot');
      if (foundationSlot) {
        const idx = Number(foundationSlot.dataset.index);
        handled = moveSelectionToFoundation(idx, true);
      }
    }
    if (!handled) {
      const colEl = target.closest('.tableau-col');
      if (colEl) {
        const idx = Number(colEl.dataset.col);
        handled = moveSelectionToTableau(idx, true);
      }
    }
  }
  if (!handled) {
    selection = null;
    render();
  }
  return handled;
}

function handlePointerUp(ev) {
  if (!dragState) return;
  if (dragState.dragging) {
    ev.preventDefault();
    attemptDrop(ev.clientX, ev.clientY);
    clearDragPreview();
    ignoreClicksUntil = performance.now() + 200;
  }
  dragState = null;
}

function handlePointerCancel() {
  clearDragPreview();
  dragState = null;
  selection = null;
  render();
}

function handleTableauClick(ev) {
  if (state.won) return;
  if (performance.now() < ignoreClicksUntil) return;
  const colEl = ev.target instanceof HTMLElement ? ev.target.closest('.tableau-col') : null;
  if (!colEl) return;
  const colIndex = Number(colEl.dataset.col);
  const cardEl = ev.target instanceof HTMLElement ? ev.target.closest('.card') : null;

  if (selection && (!cardEl || selection.source.index !== colIndex || selection.source.type !== 'tableau')) {
    if (moveSelectionToTableau(colIndex)) return;
  }

  if (!cardEl) return;
  const cardIndex = Number(cardEl.dataset.index);
  const stack = state.tableau[colIndex];
  const card = stack[cardIndex];
  const sel = { source: { type: 'tableau', index: colIndex }, cardIndex };
  if (!options.allowSupermove && cardIndex !== stack.length - 1) return;
  if (!isValidTableauSequence(stack.slice(cardIndex))) return;
  handleCardClick(sel, card);
}

function handleSlotClick(ev) {
  if (state.won) return;
  if (performance.now() < ignoreClicksUntil) return;
  const slotEl = ev.target instanceof HTMLElement ? ev.target.closest('.pile') : null;
  if (!slotEl) return;
  const pileType = slotEl.dataset.pile;
  const idx = Number(slotEl.dataset.index);

  if (selection) {
    if (pileType === 'freecell' && moveSelectionToFreecell(idx)) return;
    if (pileType === 'foundation' && moveSelectionToFoundation(idx)) return;
  }

  const cardEl = slotEl.querySelector('.card');
  if (!cardEl) return;
  const sel = selectionFromCardEl(cardEl);
  const cards = sel ? peekSelectionCards(sel) : [];
  if (sel && cards.length) {
    handleCardClick(sel, cards[0]);
  }
}

function attachEvents() {
  document.addEventListener('pointerdown', handlePointerDown);
  document.addEventListener('pointermove', handlePointerMove);
  document.addEventListener('pointerup', handlePointerUp);
  document.addEventListener('pointercancel', handlePointerCancel);

  tableauEl.addEventListener('click', handleTableauClick);
  freecellsEl.addEventListener('click', handleSlotClick);
  foundationsEl.addEventListener('click', handleSlotClick);

  newBtn.addEventListener('click', () => session.requestNew(() => newGame({ randomize: true })));
  selectGameBtn.addEventListener('click', () => {
    selectGameInput.value = String(currentDealNumber || 1);
    openModal(selectGameModal);
  });
  statsBtn.addEventListener('click', () => {
    updateStatsDisplay();
    openModal(statsModal);
  });
  autoMoveBtn.addEventListener('click', () => autoMoveAll());

  selectGameOk.addEventListener('click', () => {
    const value = Number(selectGameInput.value);
    const safeNumber = Number.isFinite(value) ? Math.max(1, Math.min(DEAL_MAX, value)) : 1;
    closeModal(selectGameModal);
    session.requestNew(() => {
      options.dealMode = 'microsoft';
      applyOptions();
      newGame({ dealNumber: safeNumber });
    });
  });
  selectGameCancel.addEventListener('click', () => closeModal(selectGameModal));

  statsCloseBtn.addEventListener('click', () => closeModal(statsModal));
  bindCardSettings({
    onRedeal() {
      options.dealMode = optDealMode.value;
      applyOptions();
      newGame();
    },
  });
  optSupermove.addEventListener('change', () => {
    options.allowSupermove = optSupermove.checked;
    applyOptions();
  });
  optDisableCap.addEventListener('change', () => {
    options.disableSupermoveCap = optDisableCap.checked;
    applyOptions();
  });
  optAutoFoundation.addEventListener('change', () => {
    options.autoFoundation = optAutoFoundation.checked;
    applyOptions();
  });
  optOutlineValid.addEventListener('change', () => {
    options.outlineValid = optOutlineValid.checked;
    applyOptions();
  });
  optCardSize.addEventListener('change', () => {
    options.cardSize = optCardSize.value;
    applyOptions();
  });

  // Initialize layout system
  cardLayout.init({
    constraints: [{ columns: TABLEAU_COLS, element: tableauEl }],
    observeElements: [tableauEl],
    onUpdate: () => state && render(),
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      closeModal(selectGameModal);
      closeModal(statsModal);
    }
    if (ev.key === 'F2') {
      ev.preventDefault();
      newBtn.click();
    } else if (ev.key === 'F3') {
      ev.preventDefault();
      selectGameInput.value = String(currentDealNumber || 1);
      openModal(selectGameModal);
    } else if (ev.key === 'F4') {
      ev.preventDefault();
      updateStatsDisplay();
      openModal(statsModal);
    } else if (ev.key === 'F5') {
      ev.preventDefault();
      optionsBtn.click();
    } else if (ev.key === 'F10') {
      ev.preventDefault();
      session.travel(false);
    }
  });
}

const session = createSession({
  game: 'freecell',
  mode: () => 'FreeCell · ' + options.dealMode,
  current: () => state,
  onResult: recordGameEnd,
  restore(saved, message) {
    stopWinPopup();
    clearDragPreview();
    clearDropIndicator();
    selection = dragState = null;
    clickTracker = { cardKey: null, time: 0 };
    state = saved;
    currentDealNumber = state.dealNumber;
    stopTimer();
    if (state.started && !state.won) startTimer();
    render();
    updateStatus(state.won ? 'You win!' : message);
  },
  suggest: () => tableauHint(state, {
    foundation(card) {
      const i = SUITS.indexOf(card.suit);
      return canPlaceOnFoundation(card, state.foundations[i], i) ? i : -1;
    },
    canPlace: canPlaceOnTableau,
    movable: (cards, stack) => cards.length === 1 || (options.allowSupermove && isValidTableauSequence(cards) &&
      (options.disableSupermoveCap || cards.length <= maxMovableToTableau({
        tableauPiles: state.tableau, freePiles: state.freecells, destIsEmptyTableau: !stack.length,
      }))),
  }),
});

applyOptions();
attachEvents();
if (!session.resume()) newGame({ randomize: true });
