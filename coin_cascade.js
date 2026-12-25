import { SfxEngine } from './sfx_engine.js';
import { BANK_COIN_CASCADE } from './sfx_bank_coin_cascade.js';
import {
  COLS,
  ROWS_VISIBLE,
  ROWS,
  VISIBLE_START,
  CELL_EMPTY,
  CELL_PLUS,
  CELL_MINUS,
  REQUIRE,
  makeRng,
  isCoin,
  tierOf,
  createBoard,
  descentIntervalMs,
  findBottomOccupiedRow,
  seedInitialRowsTop,
  grabFromColumn,
  throwToColumn,
  previewThrow,
  descentStep,
  resolveSteps,
} from './coin_cascade_engine.mjs';

const ROMAN_NUMERALS = ['I', 'V', 'X', 'L', 'C', 'D'];
const ARABIC_NUMERALS = ['1', '5', '10', '50', '100', '500'];
const DIFF_PROGRESS_MULT = { 1: 0.85, 2: 0.9, 3: 0.95, 4: 1, 5: 1.05, 6: 1.1, 7: 1.15, 8: 1.2 };

const LEVEL_UP_THRESHOLD = 30;
const TIME_RATE = 1;
const CLEAR_RATE = 0.1;
const SPECIAL_RATE = 2;
const FIXED_DT = 1000 / 60;
const RESOLVE_STEP_MS = 120;
const MATCH_ANIM_MS = 220;
const POPUP_TTL_MS = 900;
const BANNER_TTL_MS = 820;

const STORAGE = {
  difficulty: 'coin_cascade.difficulty',
  audioEnabled: 'coin_cascade.audioEnabled',
  numeralMode: 'coin_cascade.numeralMode',
};

const DEFAULT_SETTINGS = {
  difficulty: 4,
  audioEnabled: true,
  numeralMode: matchMedia('(pointer: coarse)').matches ? 'arabic' : 'roman',
};

const COIN_STYLE = [
  { ring: '#8f4f2d', center: '#c57a4f', hi: '#f6d7be', shadow: '#5f2f16', text: '#2f180c' },
  { ring: '#238676', center: '#79d8b7', hi: '#f0d1a4', shadow: '#0c544a', text: '#2a1a0d' },
  { ring: '#7a818b', center: '#b9c2cf', hi: '#f7fafc', shadow: '#4f5560', text: '#1f2733' },
  { ring: '#935fce', center: '#cda7ff', hi: '#fff4d4', shadow: '#472a78', text: '#2c2a25' },
  { ring: '#ba8e1d', center: '#ebc74c', hi: '#fff1ab', shadow: '#6f500e', text: '#2e220a' },
  { ring: '#4486df', center: '#a2ddff', hi: '#ffffff', shadow: '#748192', text: '#1f2e3e' },
];

const canvas = document.getElementById('cascade-canvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const chainEl = document.getElementById('chain');
const maxChainEl = document.getElementById('max-chain');
const difficultyLabelEl = document.getElementById('difficulty-label');
const speedLabelEl = document.getElementById('speed-label');
const clearedEl = document.getElementById('cleared');
const statusEl = document.getElementById('status');
const newBtn = document.getElementById('new-game');
const pauseBtn = document.getElementById('pause');
const settingsToggle = document.getElementById('settings-toggle');
const settingsModal = document.getElementById('settings-modal');
const settingsClose = document.getElementById('settings-close');
const settingsApply = document.getElementById('settings-apply');
const settingsCancel = document.getElementById('settings-cancel');
const difficultyInput = document.getElementById('difficulty');
const numeralModeSelect = document.getElementById('numeral-mode');
const audioEnabledSelect = document.getElementById('audio-enabled');

const sfx = new SfxEngine({ master: 0.62 });
let audioUnlocked = false;

const view = {
  cellSize: 44,
  originX: 0,
  originY: 0,
  fieldW: 0,
  fieldH: 0,
  launcherY: 0,
};

const game = makeGame();
let settings = loadSettings();

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function toNumber(value, fallback) {
  if (value == null || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function makeGame() {
  const seed = (Date.now() >>> 0) ^ ((Math.random() * 0xffffffff) >>> 0);
  return {
    rng: makeRng(seed),
    board: createBoard(),
    preview: null,
    hand: { col: 0, stack: [] },
    score: 0,
    level: 1,
    levelProgress: 0,
    maxChain: 0,
    lastChain: 0,
    coinsCleared: 0,
    paused: false,
    gameOver: false,
    resolving: false,
    resolve: null,
    status: 'Ready.',
    statusBeforePause: 'Ready.',
    timers: {
      descentElapsed: 0,
      actionCooldown: 0,
      dangerCooldown: 0,
    },
    fx: {
      phase: 0,
      pulse: 0,
      banners: [],
      scorePopups: [],
    },
  };
}

function sanitizeSettings(next) {
  const numeralMode = next.numeralMode === 'arabic' ? 'arabic' : 'roman';
  return {
    difficulty: clamp(Math.round(toNumber(next.difficulty, DEFAULT_SETTINGS.difficulty)), 1, 8),
    audioEnabled: next.audioEnabled !== false,
    numeralMode,
  };
}

function loadSettings() {
  try {
    return sanitizeSettings({
      difficulty: localStorage.getItem(STORAGE.difficulty),
      audioEnabled: localStorage.getItem(STORAGE.audioEnabled) !== 'false',
      numeralMode: localStorage.getItem(STORAGE.numeralMode) ?? DEFAULT_SETTINGS.numeralMode,
    });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(next) {
  try {
    for (const [key, name] of Object.entries(STORAGE)) localStorage.setItem(name, String(next[key]));
  } catch {
    // Storage can be disabled. Keep using the in-memory preferences.
  }
}

function syncSettingsUI(next) {
  if (difficultyInput) difficultyInput.value = String(next.difficulty);
  if (numeralModeSelect) numeralModeSelect.value = next.numeralMode;
  if (audioEnabledSelect) audioEnabledSelect.value = next.audioEnabled ? 'on' : 'off';
}

function applySettingsFromUI() {
  const next = sanitizeSettings({
    difficulty: difficultyInput.value,
    numeralMode: numeralModeSelect.value,
    audioEnabled: audioEnabledSelect.value === 'on',
  });
  const restart = next.difficulty !== settings.difficulty;
  settings = next;
  saveSettings(settings);
  syncSettingsUI(settings);
  renderGuide();
  sfx.setEnabled(settings.audioEnabled);
  unlockAudio();
  if (restart) newGame();
}

function isSettingsOpen() {
  return settingsModal.open;
}

function openSettings() {
  cancelInput();
  syncSettingsUI(settings);
  settingsApply.textContent = 'Apply';
  settingsModal.showModal();
  settingsToggle.setAttribute('aria-expanded', 'true');
}

function closeSettings() {
  settingsModal.close();
  settingsToggle.setAttribute('aria-expanded', 'false');
}

function actionCooldownMs(level) {
  return Math.max(60, 140 - level * 2);
}

function cellKey(r, c) {
  return r * COLS + c;
}

function addBanner(text) {
  game.fx.banners.push({ text, life: BANNER_TTL_MS, ttl: BANNER_TTL_MS });
}

function addScorePopup(text, px, py) {
  game.fx.scorePopups.push({
    text,
    x: px,
    y: py,
    vy: -26,
    life: POPUP_TTL_MS,
    ttl: POPUP_TTL_MS,
  });
}

function updateProgressFromClear(coinCount, specialCount) {
  if (coinCount <= 0 && specialCount <= 0) return;
  const mult = DIFF_PROGRESS_MULT[settings.difficulty];
  game.levelProgress += coinCount * CLEAR_RATE * mult;
  game.levelProgress += specialCount * SPECIAL_RATE;
}

function maybeLevelUp() {
  let leveled = false;
  while (game.levelProgress >= LEVEL_UP_THRESHOLD) {
    game.levelProgress -= LEVEL_UP_THRESHOLD;
    game.level++;
    leveled = true;
  }
  if (leveled) {
    game.status = `Level ${game.level}!`;
    playSfx('levelUp');
  }
}

function processResolveStep() {
  const resolve = game.resolve;
  const { value, done } = resolve.steps.next();
  if (done) {
    game.lastChain = value.chain;
    if (value.chain > 0) game.status = 'Chain ' + value.chain + '!';
    updateProgressFromClear(value.clearedInResolve, value.specialsInResolve);
    maybeLevelUp();
    game.resolve = null;
    game.resolving = false;
    return;
  }
  if (value.kind === 'gravity') {
    resolve.anim = {
      ...value, elapsed: 0, duration: RESOLVE_STEP_MS,
      targetSet: new Set(value.moves.map(m => cellKey(m.toR, m.c))),
    };
    return;
  }
  if (value.kind === 'special') {
    for (const effect of value.effects) playSfx(effect);
    game.coinsCleared += value.cleared;
    game.score += value.scoreDelta;
    if (value.scoreDelta) addScorePopup('+' + value.scoreDelta, canvas.width / 2, canvas.height * 0.35);
    return;
  }
  const { placedSpawns, removedCells, conversions, points: stepPoints, chain } = value;
  game.lastChain = chain;
  game.coinsCleared += removedCells.length;
  game.score += stepPoints;
  if (removedCells.length > 0) {
    let sumX = 0;
    let sumY = 0;
    for (const [r, c] of removedCells) {
      const p = gridToPx(r, c);
      sumX += p.x + view.cellSize * 0.5;
      sumY += p.y + view.cellSize * 0.5;
    }
    addScorePopup(`+${stepPoints}`, sumX / removedCells.length, sumY / removedCells.length);
  }
  if (chain >= 2) addBanner(`${chain} CHAIN`);
  game.status = `Chain ${chain}! +${stepPoints}`;
  playSfx(chain >= 2 || conversions.length >= 2 ? 'convertBig' : 'convertSmall');
  playSfx('chainStep', { chain, groups: conversions.length });
  game.maxChain = Math.max(game.maxChain, chain);

  if (placedSpawns.length > 0 && removedCells.length > 0) {
    const fly = [];
    const hideSet = new Set();
    const particles = [];
    for (const spawn of placedSpawns) {
      const to = gridToPx(spawn.r, spawn.c);
      const toX = to.x + view.cellSize * 0.5;
      const toY = to.y + view.cellSize * 0.5;
      hideSet.add(cellKey(spawn.r, spawn.c));
      for (const [sr, sc] of spawn.sources) {
        const from = gridToPx(sr, sc);
        fly.push({
          cell: game.board[spawn.r][spawn.c],
          fromX: from.x + view.cellSize * 0.5,
          fromY: from.y + view.cellSize * 0.5,
          toX,
          toY,
        });
      }
      const pCount = 12;
      for (let i = 0; i < pCount; i++) {
        const a = (Math.PI * 2 * i) / pCount + Math.random() * 0.28;
        const speed = 16 + Math.random() * 44;
        particles.push({ x: toX, y: toY, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 1 });
      }
    }
    resolve.anim = { kind: 'match', elapsed: 0, duration: MATCH_ANIM_MS, fly, hideSet, particles };
  }
}

function gameOver() {
  cancelInput();
  if (game.gameOver) return;
  game.gameOver = true;
  game.status = 'Game Over';
  playSfx('gameOver');
}

function advanceRow() {
  game.preview = null;
  const result = descentStep(game.board, { rng: game.rng, level: game.level, difficulty: settings.difficulty });
  if (result.gameOver) gameOver();
  else playSfx('tick');
}

function grab(col) {
  const row = findBottomOccupiedRow(game.board, col);
  const grabbed = grabFromColumn(game.board, game.hand.stack, col);
  if (!grabbed) return false;
  game.preview = null;
  game.status = 'Grabbed x' + grabbed;
  game.fx.transfer = { grab: true, cell: game.hand.stack[0], row, col, duration: 83, elapsed: 0 };
  playSfx('grab');
  return true;
}

function launch(col) {
  const cell = game.hand.stack[0];
  const shot = throwToColumn(game.board, game.hand.stack, col);
  if (shot.overflow) gameOver();
  if (!shot.ok) return false;
  game.status = 'Thrown';
  playSfx('throw');
  game.fx.transfer = { cell, row: shot.placed[0][0], col, duration: 100, elapsed: 0 };
  game.resolving = true;
  game.resolve = {
    steps: resolveSteps(game.board, { activeCells: shot.placed }),
    delay: 150,
    anim: null,
  };
  return true;
}

let gesture = null;
let pending = null;

function cancelInput() {
  pending = null;
  const id = gesture?.id;
  gesture = null;
  if (id != null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}

function blocked() {
  return game.paused || game.gameOver || isSettingsOpen();
}

function aim(col) {
  if (col === game.hand.col) return;
  game.hand.col = col;
  playSfx('move');
}

function doAction(col = game.hand.col, drag = null) {
  if (blocked()) return;
  pending = { col, drag, throwing: !!game.hand.stack.length, remaining: 180 };
  flushAction(0);
}

function flushAction(dt) {
  if (!pending) return;
  pending.remaining -= dt;
  if (pending.remaining < 0 || blocked()) {
    pending = null;
    return;
  }
  if (game.resolving || game.timers.actionCooldown > 0) return;
  const { col, drag, throwing } = pending;
  pending = null;
  if (throwing !== !!game.hand.stack.length) return;
  const acted = throwing ? launch(col) : grab(col);
  if (!acted) return;
  game.timers.actionCooldown = actionCooldownMs(game.level);
  if (drag) {
    drag.grabbed = true;
    if (drag.destination != null) finishTransfer(drag.destination);
  }
}

// A single drag is one command, even if the release beats the grab cooldown.
function finishTransfer(col) {
  if (launch(col)) game.timers.actionCooldown = actionCooldownMs(game.level);
}

function pointerY(ev) {
  const rect = canvas.getBoundingClientRect();
  return (ev.clientY - rect.top) * canvas.height / rect.height;
}

function pointerColumn(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) * canvas.width / rect.width;
  const y = (ev.clientY - rect.top) * canvas.height / rect.height;
  if (x < view.originX || x >= view.originX + view.fieldW ||
      y < view.originY || y >= view.originY + view.fieldH) return null;
  return Math.floor((x - view.originX) / view.cellSize);
}

function togglePause() {
  cancelInput();
  if (game.gameOver || (document.hidden && game.paused)) return;
  if (game.paused) help.open = false;
  game.paused = !game.paused;
  pauseBtn.textContent = game.paused ? 'Resume' : 'Pause';
  if (game.paused) {
    game.statusBeforePause = game.status;
    game.status = 'Paused';
    playSfx('pause');
  } else {
    game.status = game.statusBeforePause || 'Ready.';
    playSfx('resume');
  }
}

function lowestOccupiedRow() {
  for (let r = ROWS - 1; r >= 0; r--) {
    for (let c = 0; c < COLS; c++) if (game.board[r][c] !== CELL_EMPTY) return r;
  }
  return -1;
}

function setText(el, value) {
  const text = String(value);
  if (el.textContent !== text) el.textContent = text;
}

const breakPanel = document.getElementById('break-panel');
function updateHud() {
  setText(scoreEl, game.score);
  setText(levelEl, game.level);
  setText(chainEl, game.lastChain);
  setText(statusEl, game.status);
  const stopped = game.paused || game.gameOver;
  breakPanel.classList.toggle('hidden', !stopped);
  if (pauseBtn.disabled !== game.gameOver) pauseBtn.disabled = game.gameOver;
  if (!stopped) return;
  setText(maxChainEl, game.maxChain);
  setText(difficultyLabelEl, settings.difficulty);
  setText(speedLabelEl, descentIntervalMs(game.level, settings.difficulty) + ' ms');
  setText(clearedEl, game.coinsCleared);
  setText(document.getElementById('break-title'), game.gameOver ? 'Game over' : 'Paused');
  const resume = document.getElementById('resume');
  if (resume.hidden !== game.gameOver) resume.hidden = game.gameOver;
}

function newGame() {
  cancelInput();
  help.open = false;
  Object.assign(game, makeGame());
  game.hand.col = Math.floor(COLS / 2);
  seedInitialRowsTop(game.board, { rng: game.rng, level: game.level, difficulty: settings.difficulty });
  pauseBtn.textContent = 'Pause';
  game.status = 'Ready.';
  playSfx('start');
}

function playSfx(name, payload) {
  if (!settings.audioEnabled) return;
  sfx.play(BANK_COIN_CASCADE, name, payload);
}

function unlockAudio() {
  if (audioUnlocked || !settings.audioEnabled) return;
  audioUnlocked = true;
  sfx.unlock();
}

function setupView() {
  const topPad = 28;
  view.cellSize = 60;
  view.fieldW = view.cellSize * COLS;
  view.fieldH = view.cellSize * ROWS_VISIBLE;
  view.originX = Math.floor((canvas.width - view.fieldW) / 2);
  view.originY = topPad;
  view.launcherY = view.originY + view.fieldH + 38;
}

function gridToPx(r, c) {
  const vr = r - VISIBLE_START;
  return {
    x: view.originX + c * view.cellSize,
    y: view.originY + vr * view.cellSize,
  };
}

function drawCoin(x, y, size, tier) {
  const s = COIN_STYLE[tier];
  const r = size * 0.44;
  const cx = x + size * 0.5;
  const cy = y + size * 0.5;

  const gOuter = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.28, r * 0.24, cx, cy, r);
  gOuter.addColorStop(0, s.hi);
  gOuter.addColorStop(0.62, s.center);
  gOuter.addColorStop(1, s.ring);
  ctx.fillStyle = gOuter;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = s.shadow;
  ctx.lineWidth = Math.max(1, size * 0.05);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = Math.max(1, size * 0.035);
  ctx.beginPath();
  ctx.arc(cx - r * 0.14, cy - r * 0.2, r * 0.66, Math.PI * 1.04, Math.PI * 1.82);
  ctx.stroke();

  const studs = REQUIRE[tier];
  ctx.setLineDash(studs === 2 ? [4, 3] : []);
  ctx.strokeStyle = s.shadow;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.setLineDash([]);
  const studR = studs === 5 ? r * 0.095 : r * 0.13;
  for (let i = 0; i < studs; i++) {
    const angle = -Math.PI / 2 + (Math.PI * 2 * i) / studs;
    const sx = cx + Math.cos(angle) * r * 0.77;
    const sy = cy + Math.sin(angle) * r * 0.77;
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.beginPath();
    ctx.arc(sx, sy, studR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(sx + studR * 0.2, sy + studR * 0.25, studR * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const numeral = numerals()[tier];
  ctx.font = '900 ' + Math.floor(size * (numeral.length > 2 ? 0.32 : 0.44)) + 'px "Segoe UI", sans-serif';
  ctx.fillStyle = s.text;
  ctx.fillText(numeral, cx, cy, size * 0.61);
}

function numerals() {
  return settings.numeralMode === 'arabic' ? ARABIC_NUMERALS : ROMAN_NUMERALS;
}

function renderGuide() {
  const guide = document.getElementById('exchange-guide');
  const values = numerals();
  guide.replaceChildren(...values.map((value, tier) => {
    const row = document.createElement('div');
    row.style.color = COIN_STYLE[tier].center;
    row.textContent = REQUIRE[tier] + ' \u00d7 ' + value + ' \u2192 ' + (values[tier + 1] ?? 'Clear');
    return row;
  }));
}

function drawGem(x, y, size, isPlus) {
  const cx = x + size * 0.5;
  const cy = y + size * 0.5;
  const hue = isPlus ? '80,170,255' : '255,96,96';
  const g = ctx.createRadialGradient(cx - size * 0.12, cy - size * 0.2, size * 0.05, cx, cy, size * 0.44);
  g.addColorStop(0, `rgba(${hue},0.85)`);
  g.addColorStop(0.56, `rgba(${hue},0.4)`);
  g.addColorStop(1, `rgba(${hue},0.12)`);

  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.42);
  ctx.lineTo(cx + size * 0.36, cy);
  ctx.lineTo(cx, cy + size * 0.42);
  ctx.lineTo(cx - size * 0.36, cy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isPlus ? 'rgba(160,220,255,0.85)' : 'rgba(255,170,170,0.85)';
  ctx.lineWidth = Math.max(1, size * 0.04);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.12, cy - size * 0.18);
  ctx.lineTo(cx + size * 0.18, cy - size * 0.26);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.font = `700 ${Math.floor(size * 0.42)}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isPlus ? '+' : '-', cx, cy + 1);
}

function drawCell(r, c, cell) {
  const p = gridToPx(r, c);
  if (cell === CELL_PLUS) drawGem(p.x, p.y, view.cellSize, true);
  else if (cell === CELL_MINUS) drawGem(p.x, p.y, view.cellSize, false);
  else if (isCoin(cell)) drawCoin(p.x, p.y, view.cellSize, tierOf(cell));
}

function drawResolveAnimations() {
  const anim = game.resolve?.anim;
  if (!anim) return;
  const t = Math.max(0, Math.min(1, anim.elapsed / anim.duration));

  if (anim.kind === 'gravity') {
    const ease = 1 - (1 - t) * (1 - t);
    for (const m of anim.moves) {
      const rr = m.fromR + (m.toR - m.fromR) * ease;
      const p = gridToPx(rr, m.c);
      if (m.cell === CELL_PLUS) drawGem(p.x, p.y, view.cellSize, true);
      else if (m.cell === CELL_MINUS) drawGem(p.x, p.y, view.cellSize, false);
      else if (isCoin(m.cell)) drawCoin(p.x, p.y, view.cellSize, tierOf(m.cell));
    }
    return;
  }

  if (anim.kind === 'match') {
    const ease = 1 - Math.pow(1 - t, 3);
    for (const f of anim.fly) {
      const x = f.fromX + (f.toX - f.fromX) * ease - view.cellSize * 0.5;
      const y = f.fromY + (f.toY - f.fromY) * ease - view.cellSize * 0.5;
      ctx.globalAlpha = 1 - t * 0.9;
      if (f.cell === CELL_PLUS) drawGem(x, y, view.cellSize, true);
      else if (f.cell === CELL_MINUS) drawGem(x, y, view.cellSize, false);
      else if (isCoin(f.cell)) drawCoin(x, y, view.cellSize, tierOf(f.cell));
      ctx.globalAlpha = 1;
    }
    for (const p of anim.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = 'rgba(253,230,138,0.9)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, '#081b31');
  g.addColorStop(0.48, '#0d2f44');
  g.addColorStop(1, '#0a1f2e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const pulse = 0.5 + Math.sin(game.fx.phase * 0.7) * 0.5;
  ctx.fillStyle = `rgba(56,189,248,${0.04 + pulse * 0.03})`;
  ctx.beginPath();
  ctx.ellipse(canvas.width * 0.5, canvas.height * 0.8, canvas.width * 0.46, canvas.height * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawField() {
  const x = view.originX;
  const y = view.originY;
  const w = view.fieldW;
  const h = view.fieldH;

  ctx.fillStyle = 'rgba(3,10,20,0.78)';
  ctx.fillRect(x - 8, y - 8, w + 16, h + 16);

  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, 'rgba(12,36,52,0.95)');
  g.addColorStop(1, 'rgba(7,17,29,0.96)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(148, 197, 241, 0.38)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let c = 1; c < COLS; c++) {
    const gx = x + c * view.cellSize;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS_VISIBLE; r++) {
    const gy = y + r * view.cellSize;
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }
}

function drawColumnHighlight() {
  const x = view.originX + game.hand.col * view.cellSize;
  ctx.fillStyle = 'rgba(56,189,248,0.14)';
  ctx.fillRect(x, view.originY, view.cellSize, view.fieldH);
  ctx.strokeStyle = 'rgba(125,211,252,0.38)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 1, view.originY + 1, view.cellSize - 2, view.fieldH - 2);

  const remaining = 1 - game.timers.descentElapsed / descentIntervalMs(game.level, settings.difficulty);
  ctx.fillStyle = '#284057';
  ctx.fillRect(view.originX, 9, view.fieldW, 7);
  ctx.fillStyle = remaining < 0.22 ? '#ff796e' : remaining < 0.5 ? '#ffd468' : '#64e7c4';
  ctx.fillRect(view.originX, 9, view.fieldW * clamp(remaining, 0, 1), 7);
  if (lowestOccupiedRow() >= ROWS - 2) {
    ctx.strokeStyle = '#ff796e';
    ctx.strokeRect(view.originX, gridToPx(ROWS - 2, 0).y, view.fieldW, view.cellSize * 2);
  }
}

function outline(r, c, color, fill = false) {
  const { x, y } = gridToPx(r, c);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, view.cellSize - 4, view.cellSize - 4, 10);
  if (fill) {
    ctx.fillStyle = color + '38';
    ctx.fill();
  }
  ctx.stroke();
}

function drawTarget() {
  if (game.resolving) return '';
  const { col, stack } = game.hand;
  if (!stack.length) {
    const bottom = findBottomOccupiedRow(game.board, col);
    if (bottom < 0) return '';
    for (let r = bottom; r >= 0 && game.board[r][col] === game.board[bottom][col]; r--) {
      outline(r, col, '#88dfff');
    }
    return '';
  }
  // While holding a stack only descent can change the board.
  if (game.preview?.col !== col) {
    game.preview = { col, shot: previewThrow(game.board, stack, col) };
  }
  const { shot } = game.preview;
  if (shot.overflow) {
    for (let r = 0; r < ROWS; r++) outline(r, col, '#ff766f', true);
    return 'Overflow!';
  }
  const group = shot.matches.length > 0;
  for (const [r, c] of shot.matches) outline(r, c, '#64e7a0');
  for (const [r, c] of shot.placed) outline(r, c, group ? '#64e7a0' : '#95cbff', true);
  return group ? 'Match!' : '';
}

function drawHandAndLauncher() {
  const label = drawTarget();
  const { stack, col } = game.hand;
  const cx = view.originX + (col + 0.5) * view.cellSize;
  const by = view.launcherY;
  ctx.fillStyle = label === 'Overflow!' ? '#ff766f' : '#8bdcff';
  ctx.beginPath();
  ctx.moveTo(cx, by - 31);
  ctx.lineTo(cx - 9, by - 20);
  ctx.lineTo(cx + 9, by - 20);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px "Segoe UI", sans-serif';
  if (!stack.length) {
    ctx.fillText(game.resolving ? 'Resolving' : 'Tap or drag a stack', canvas.width / 2, by + 4);
    return;
  }
  const cell = stack[0];
  const value = isCoin(cell) ? numerals()[tierOf(cell)] : cell === CELL_PLUS ? '+' : '-';
  const held = value + ' \u00d7 ' + stack.length;
  ctx.fillText('Held  ' + held + (label ? '    ' + label : ''), canvas.width / 2, by + 4);
  if (gesture && gesture.y != null) {
    const y = Math.max(30, gesture.y - 84);
    const x = clamp(cx, 56, canvas.width - 56);
    ctx.fillStyle = '#071423ed';
    ctx.beginPath();
    ctx.roundRect(x - 51, y - 18, 102, 36, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(held, x, y);
  }
}

function drawTransfer() {
  const motion = game.fx.transfer;
  if (!motion) return;
  const t = Math.min(1, motion.elapsed / motion.duration);
  const row = motion.grab ? motion.row + (ROWS - motion.row) * t : ROWS + (motion.row - ROWS) * t;
  ctx.globalAlpha = motion.grab ? 1 - t : 1;
  drawCell(row, motion.col, motion.cell);
  ctx.globalAlpha = 1;
  if (!motion.grab && t === 1) outline(motion.row, motion.col, '#fff0ad', true);
}

function drawTextOverlay() {
  if (game.paused || game.gameOver) {
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return;
  }

  for (const b of game.fx.banners) {
    const t = b.life / b.ttl;
    ctx.globalAlpha = Math.max(0, Math.min(1, t));
    ctx.fillStyle = 'rgba(148,223,255,0.92)';
    ctx.strokeStyle = 'rgba(8,30,46,0.88)';
    ctx.lineWidth = 5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 30px "Trebuchet MS", "Segoe UI", sans-serif';
    const y = view.originY + 16 + (1 - t) * 14;
    ctx.strokeText(b.text, canvas.width * 0.5, y);
    ctx.fillText(b.text, canvas.width * 0.5, y);
    ctx.globalAlpha = 1;
  }

  for (const sp of game.fx.scorePopups) {
    const t = sp.life / sp.ttl;
    ctx.globalAlpha = Math.max(0, Math.min(1, t));
    ctx.fillStyle = 'rgba(255,243,180,0.95)';
    ctx.strokeStyle = 'rgba(40,24,6,0.9)';
    ctx.lineWidth = 4;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 24px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.strokeText(sp.text, sp.x, sp.y);
    ctx.fillText(sp.text, sp.x, sp.y);
    ctx.globalAlpha = 1;
  }
}

function draw() {
  drawBackground();
  drawField();
  drawColumnHighlight();
  const anim = game.resolve?.anim ?? null;
  const animTargets = anim?.kind === 'gravity' ? anim.targetSet : anim?.kind === 'match' ? anim.hideSet : null;
  for (let r = VISIBLE_START; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const motion = game.fx.transfer;
      if (motion && !motion.grab && motion.row === r && motion.col === c) continue;
      if (animTargets && animTargets.has(cellKey(r, c))) continue;
      const cell = game.board[r][c];
      if (cell !== CELL_EMPTY) drawCell(r, c, cell);
    }
  }
  drawResolveAnimations();
  drawHandAndLauncher();
  drawTransfer();
  drawTextOverlay();
}

function stepGame(dt) {
  if (blocked()) return;
  if (game.timers.actionCooldown > 0) game.timers.actionCooldown -= dt;
  const motion = game.fx.transfer;
  if (motion) {
    motion.elapsed += dt;
    if (motion.elapsed >= motion.duration && !motion.landed) {
      motion.landed = true;
      if (!motion.grab) playSfx('land');
    }
    if (motion.elapsed >= motion.duration + (motion.grab ? 0 : 50)) game.fx.transfer = null;
  }
  game.fx.phase += dt / 1000;
  game.fx.pulse = Math.max(0, game.fx.pulse - dt / 260);
  for (let i = game.fx.banners.length - 1; i >= 0; i--) {
    const b = game.fx.banners[i];
    b.life -= dt;
    if (b.life <= 0) game.fx.banners.splice(i, 1);
  }
  for (let i = game.fx.scorePopups.length - 1; i >= 0; i--) {
    const sp = game.fx.scorePopups[i];
    sp.life -= dt;
    sp.y += (sp.vy * dt) / 1000;
    if (sp.life <= 0) game.fx.scorePopups.splice(i, 1);
  }

  flushAction(dt);
  if (game.gameOver) return;
  if (game.resolving) {
    if (game.resolve.anim) {
      const anim = game.resolve.anim;
      anim.elapsed += dt;
      if (anim.kind === 'match') {
        const decay = dt / anim.duration;
        for (const p of anim.particles) {
          p.x += (p.vx * dt) / 1000;
          p.y += (p.vy * dt) / 1000;
          p.vx *= 0.97;
          p.vy *= 0.97;
          p.life -= decay;
        }
      }
      if (anim.elapsed >= anim.duration) {
        game.resolve.anim = null;
        game.resolve.delay = 0;
      }
      return;
    }
    game.resolve.delay -= dt;
    if (game.resolve.delay <= 0) {
      processResolveStep();
      if (game.resolve) game.resolve.delay = RESOLVE_STEP_MS;
    }
    return;
  }

  const mult = DIFF_PROGRESS_MULT[settings.difficulty];
  game.levelProgress += (dt / 1000) * TIME_RATE * mult;
  maybeLevelUp();

  game.timers.descentElapsed += dt;
  let interval = descentIntervalMs(game.level, settings.difficulty);
  while (game.timers.descentElapsed >= interval) {
    game.timers.descentElapsed -= interval;
    advanceRow();
    if (game.gameOver) return;
    interval = descentIntervalMs(game.level, settings.difficulty);
  }

  game.timers.dangerCooldown -= dt;
  const lowest = lowestOccupiedRow();
  if (lowest >= ROWS - 2 && game.timers.dangerCooldown <= 0) {
    playSfx('danger');
    game.timers.dangerCooldown = 1000;
    game.status = 'Danger!';
  }
}

function loop() {
  let last = performance.now();
  let acc = 0;
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    acc = 0;
    if (document.hidden && !game.paused && !game.gameOver) togglePause();
  });
  function frame(now) {
    acc += clamp(now - last, 0, 100);
    last = now;
    while (acc >= FIXED_DT) {
      stepGame(FIXED_DT);
      acc -= FIXED_DT;
    }
    updateHud();
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function handleKeyDown(ev) {
  const key = ev.key.toLowerCase();
  if (isSettingsOpen()) {
    if (key === 'escape') {
      closeSettings();
      ev.preventDefault();
    }
    return;
  }
  if (ev.altKey || ev.metaKey || ev.ctrlKey) return;
  if (ev.target.closest?.('input, select, textarea, [contenteditable]')) return;
  if (ev.target.closest?.('button, summary') && (key === ' ' || key === 'enter')) return;
  if (ev.repeat && !['arrowleft', 'arrowright', 'a', 'd'].includes(key)) {
    if (key === ' ') ev.preventDefault();
    return;
  }
  unlockAudio();
  if (gesture && ['arrowleft', 'arrowright', 'a', 'd'].includes(key)) return;
  if (key === 'arrowleft' || key === 'a') {
    game.hand.col = Math.max(0, game.hand.col - 1);
    playSfx('move');
    ev.preventDefault();
  } else if (key === 'arrowright' || key === 'd') {
    game.hand.col = Math.min(COLS - 1, game.hand.col + 1);
    playSfx('move');
    ev.preventDefault();
  } else if (key === ' ' || key === 'z' || key === 'enter') {
    if (!gesture) doAction();
    ev.preventDefault();
  } else if (key === 'p') {
    togglePause();
    ev.preventDefault();
  } else if (key === 'r') {
    newGame();
    ev.preventDefault();
  } else if (key === 'm') {
    settings.audioEnabled = !settings.audioEnabled;
    saveSettings(settings);
    sfx.setEnabled(settings.audioEnabled);
    unlockAudio();
    syncSettingsUI(settings);
    ev.preventDefault();
  }
}

canvas.addEventListener('pointerdown', (ev) => {
  if (blocked() || gesture || !ev.isPrimary || ev.button !== 0) return;
  canvas.focus({ preventScroll: true });
  const col = pointerColumn(ev);
  if (col == null) return;
  canvas.setPointerCapture(ev.pointerId);
  aim(col);
  gesture = { id: ev.pointerId, y: pointerY(ev), source: col, holding: !!game.hand.stack.length };
  if (!gesture.holding) doAction(col, gesture);
});

canvas.addEventListener('pointermove', (ev) => {
  if (blocked() || (gesture ? gesture.id !== ev.pointerId : ev.pointerType !== 'mouse')) return;
  const col = pointerColumn(ev);
  if (gesture) gesture.y = pointerY(ev);
  if (col != null) aim(col);
});

canvas.addEventListener('pointerup', (ev) => {
  if (gesture?.id !== ev.pointerId) return;
  const drag = gesture;
  gesture = null;
  const col = pointerColumn(ev);
  if (col == null || blocked()) {
    if (pending?.drag === drag) pending = null;
    return;
  }
  aim(col);
  if (drag.holding) doAction(col);
  else if (col !== drag.source) {
    if (drag.grabbed) finishTransfer(col);
    else drag.destination = col;
  }
});

for (const event of ['pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(event, (ev) => {
    if (gesture?.id === ev.pointerId) cancelInput();
  });
}

document.addEventListener('keydown', handleKeyDown, { passive: false });
document.addEventListener('pointerdown', unlockAudio, { once: true });
document.getElementById('resume').addEventListener('click', togglePause);
const help = document.querySelector('details');
help.addEventListener('toggle', () => {
  if (help.open && !blocked()) togglePause();
});
newBtn.addEventListener('click', () => newGame());
pauseBtn.addEventListener('click', () => togglePause());
settingsToggle.addEventListener('click', () => openSettings());
settingsClose.addEventListener('click', () => closeSettings());
settingsCancel.addEventListener('click', () => closeSettings());
difficultyInput.addEventListener('input', () => {
  settingsApply.textContent = Number(difficultyInput.value) === settings.difficulty ? 'Apply' : 'Apply & restart';
});
settingsApply.addEventListener('click', () => {
  if (!difficultyInput.reportValidity()) return;
  applySettingsFromUI();
  closeSettings();
});
settingsModal.addEventListener('close', () => settingsToggle.setAttribute('aria-expanded', 'false'));
settingsModal.addEventListener('click', (ev) => {
  if (ev.target === settingsModal) closeSettings();
});

renderGuide();
setupView();
syncSettingsUI(settings);
sfx.setEnabled(settings.audioEnabled);
newGame();
loop();
