// Shared controls for falling pieces. Each game still owns collision, gravity,
// repeat timing, wall kicks and locking.
export const TOUCH_MODES = {
  GESTURES: 'gestures',
  SPLIT: 'split',
};

const TOUCH_MODE_STORAGE_KEY = 'fallingControls.touchMode';

const keys = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowdown: 'down', s: 'down', arrowup: 'cw', x: 'cw',
  z: 'ccw', q: 'ccw', ' ': 'hardDrop', p: 'pause', r: 'restart',
};

const MODE_COPY = {
  [TOUCH_MODES.GESTURES]: {
    hint: 'Slide to move \u00b7 Tap L/R to turn \u00b7 Pull or flick down to drop',
    help: [
      'Slide left or right anywhere to move. Tap the left or right half to turn counterclockwise or clockwise.',
      'Pull down and hold to soft drop, or flick down quickly to hard drop. Use two thumbs to move and turn together.',
    ],
  },
  [TOUCH_MODES.SPLIT]: {
    hint: 'Left thumb: slide & pull down \u00b7 Right thumb: flick L/R to turn, down to drop',
    help: [
      'Left half: slide anywhere to move and pull down to soft drop.',
      'Right half: flick left or right to turn, flick down to hard drop, or quick-tap to turn clockwise.',
    ],
  },
};

export function sanitizeTouchMode(mode) {
  return mode === TOUCH_MODES.SPLIT ? TOUCH_MODES.SPLIT : TOUCH_MODES.GESTURES;
}

export function loadTouchMode() {
  try {
    return sanitizeTouchMode(localStorage.getItem(TOUCH_MODE_STORAGE_KEY));
  } catch {
    return TOUCH_MODES.GESTURES;
  }
}

export function saveTouchMode(mode) {
  const next = sanitizeTouchMode(mode);
  try {
    localStorage.setItem(TOUCH_MODE_STORAGE_KEY, next);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
  return next;
}

function createPad() {
  const pad = document.createElement('section');
  pad.className = 'pair-touch';
  pad.hidden = true;
  pad.innerHTML = `
    <header class="pair-info">
      <div class="pair-next" aria-label="Upcoming pieces"></div>
      <div class="pair-stats"></div>
      <div class="pair-menu"></div>
    </header>
    <div class="pair-play"></div>
    <div class="pair-message"><span class="pair-hint"></span></div>
    <section class="pair-break" hidden>
      <h2></h2>
      <p class="pair-help-1"></p>
      <p class="pair-help-2"></p>
      <div class="pair-actions"><button class="pair-resume">Resume</button></div>
    </section>`;
  document.body.append(pad);
  return pad;
}

export function initFallingControls({
  canvas, game, view, GameState, move, resetRepeat, clockwise, counterclockwise,
  togglePause, newGame, unlockAudio, isSettingsOpen = () => false, extraKeys = {},
  input = game.input, cellSize = () => view.cellSize,
  isFalling = () => game.state === GameState.FALLING,
  isOver = () => game.state === GameState.GAME_OVER,
}) {
  const pad = createPad();
  const app = document.getElementById('app');
  const compact = matchMedia('(any-pointer: coarse)');
  const hint = pad.querySelector('.pair-hint');
  const help1 = pad.querySelector('.pair-help-1');
  const help2 = pad.querySelector('.pair-help-2');
  const panel = pad.querySelector('.pair-break');
  const resume = pad.querySelector('.pair-resume');
  const pause = document.getElementById('pause');
  const bindings = { ...keys, ...extraKeys };
  const presses = new Map();
  const gestures = new Map();
  const { held, pressed } = input;
  let touchMode = loadTouchMode();
  let lastPiece = game.active;

  const isSuspended = () => document.hidden || game.paused || isSettingsOpen() || isOver();
  const falling = () => !isSuspended() && isFalling() && Boolean(game.active);

  function applyModeCopy() {
    const copy = MODE_COPY[touchMode];
    hint.textContent = copy.hint;
    help1.textContent = copy.help[0];
    help2.textContent = copy.help[1];
  }
  applyModeCopy();

  function syncSoftDrop() {
    let active = false;
    for (const action of presses.values()) {
      if (action === 'down') {
        active = true;
        break;
      }
    }
    if (!active) {
      for (const g of gestures.values()) {
        if (g.softDropping) {
          active = true;
          break;
        }
      }
    }
    held.down = active;
  }

  function release(id) {
    const action = presses.get(id);
    if (!action) return;
    presses.delete(id);
    if ([...presses.values()].includes(action)) return;
    if (action === 'down') {
      syncSoftDrop();
    } else if (Object.hasOwn(held, action)) {
      held[action] = false;
    }
    if (action === 'left' || action === 'right') resetRepeat(action);
  }

  function clear() {
    gestures.clear();
    for (const id of [...presses.keys()]) release(id);
    held.down = false;
    input.clearPressed();
  }

  function press(id, action) {
    if (presses.has(id)) return;
    const direction = action === 'left' || action === 'right' || action === 'down';
    const keyboardHold = direction && typeof id === 'string' && Object.hasOwn(bindings, id);
    if (!falling() && !(keyboardHold && !game.paused && !isOver() && !isSettingsOpen())) return;
    presses.set(id, action);
    if (action === 'left' || action === 'right') {
      if (!held[action]) {
        held[action] = true;
        resetRepeat(action, true);
        if (falling()) move(action === 'left' ? -1 : 1);
      }
    } else if (action === 'down') {
      syncSoftDrop();
    } else {
      const name = action === 'cw' ? clockwise : action === 'ccw' ? counterclockwise : 'hardDrop';
      pressed[name] = true;
    }
  }

  document.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.altKey || ev.metaKey || isSettingsOpen() ||
        ev.target.closest?.('input, select, textarea, [contenteditable]')) return;
    const key = ev.key.toLowerCase();
    if (!Object.hasOwn(bindings, key)) return;
    if (key === ' ' && ev.target.closest?.('button')) return;
    ev.preventDefault();
    if (ev.repeat) return;
    unlockAudio();
    const action = bindings[key];
    if (action === 'pause') togglePause();
    else if (action === 'restart') newGame();
    else press(key, action);
  });
  document.addEventListener('keyup', ev => release(ev.key.toLowerCase()));

  function getStride() {
    const rect = canvas.getBoundingClientRect();
    // Touch layouts may crop the empty horizontal margins with object-fit.
    const raw = rect.height > 0 && canvas.height > 0 ? cellSize() * rect.height / canvas.height : 28;
    return Math.max(22, Math.min(42, raw));
  }

  function getMidX() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0) return rect.left + rect.width / 2;
    return window.innerWidth / 2;
  }

  function stepHorizontal(g, clientX, clientY, resetY) {
    let stepped = false;
    for (let i = 0; i < 24; i++) {
      const dx = clientX - g.anchorX;
      if (dx === 0) break;
      const dir = Math.sign(dx);
      const threshold = g.lastDir === 0
        ? g.stride * 0.55
        : dir === g.lastDir
          ? g.stride
          : g.stride * 0.72;
      if (Math.abs(dx) < threshold) break;
      if (!move(dir)) {
        // Re-anchor at walls/stacks so reversing responds immediately.
        g.anchorX = clientX;
        g.lastDir = 0;
        break;
      }
      g.anchorX += dir * threshold;
      if (resetY) g.anchorY = clientY;
      g.lastDir = dir;
      g.hadHorizontal = true;
      stepped = true;
    }
    return stepped;
  }

  function updateVelocity(g, ev, now) {
    const dt = now - g.lastTime;
    const stepDy = ev.clientY - g.lastY;
    if (stepDy > 0) {
      if (!g.downStartTime) g.downStartTime = g.lastTime;
      const instVy = stepDy / Math.max(1, dt);
      g.vy = g.vy > 0 ? g.vy * 0.4 + instVy * 0.6 : instVy;
      g.lastDownTime = now;
    } else if (stepDy < -2) {
      g.vy = 0;
      g.downStartTime = 0;
    }
    g.lastX = ev.clientX;
    g.lastY = ev.clientY;
    g.lastTime = now;
  }

  function trackMovement(g, ev) {
    const totalDx = ev.clientX - g.startX;
    const totalDy = ev.clientY - g.startY;
    if (Math.hypot(totalDx, totalDy) > Math.max(10, g.stride * 0.3)) g.moved = true;

    if (g.mode === 'pending') {
      if (Math.abs(totalDx) >= Math.max(12, g.stride * 0.5) &&
          Math.abs(totalDx) >= Math.abs(totalDy) * 0.85) {
        g.mode = 'horizontal';
        stepHorizontal(g, ev.clientX, ev.clientY, true);
      } else if (totalDy >= Math.max(22, g.stride * 0.8) &&
                 totalDy > Math.abs(totalDx) * 1.35) {
        g.mode = 'softDrop';
        g.softDropping = true;
        syncSoftDrop();
      }
      return;
    }

    if (g.mode === 'horizontal') {
      const stepped = stepHorizontal(g, ev.clientX, ev.clientY, true);
      if (!stepped) {
        const pullDy = ev.clientY - g.anchorY;
        const driftDx = Math.abs(ev.clientX - g.anchorX);
        if (pullDy >= Math.max(28, g.stride * 1.1) && driftDx < g.stride * 0.55) {
          g.mode = 'softDrop';
          g.softDropping = true;
          syncSoftDrop();
        }
      }
      return;
    }

    if (g.mode === 'softDrop') {
      if (ev.clientY - g.anchorY < g.stride * 0.35) {
        g.softDropping = false;
        g.mode = 'horizontal';
        syncSoftDrop();
        return;
      }
      if (Math.abs(ev.clientX - g.anchorX) >= g.stride * 0.72) {
        stepHorizontal(g, ev.clientX, ev.clientY, false);
      }
    }
  }

  function trackSplitAction(g, ev) {
    const totalDx = ev.clientX - g.startX;
    const totalDy = ev.clientY - g.startY;
    if (Math.hypot(totalDx, totalDy) > Math.max(10, g.stride * 0.3)) g.moved = true;
    if (g.fired) return;

    const thresh = Math.max(24, g.stride * 0.85);
    if (Math.abs(totalDx) >= thresh && Math.abs(totalDx) >= Math.abs(totalDy) * 0.9) {
      pressed[totalDx < 0 ? counterclockwise : clockwise] = true;
      g.fired = true;
    } else if (totalDy >= thresh && totalDy > Math.abs(totalDx) * 1.1) {
      if (g.canHardDrop && g.piece === game.active) {
        pressed.hardDrop = true;
      }
      g.fired = true;
    }
  }

  const INTERACTIVE = 'button, a, input, select, textarea, .pair-info, .pair-break';

  function onPointerDown(surface, ev) {
    if (surface === canvas && !pad.hidden) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    if (surface === pad && ev.target.closest?.(INTERACTIVE)) return;
    unlockAudio();
    if (!falling()) return;
    if (gestures.has(ev.pointerId)) return;

    ev.preventDefault();
    try { surface.setPointerCapture(ev.pointerId); } catch {}
    const now = ev.timeStamp || performance.now();
    const stride = getStride();
    const side = ev.clientX < getMidX() ? 'left' : 'right';
    gestures.set(ev.pointerId, {
      id: ev.pointerId,
      surface,
      mode: 'pending',
      engine: touchMode,
      side,
      stride,
      piece: game.active,
      startX: ev.clientX,
      startY: ev.clientY,
      startTime: now,
      anchorX: ev.clientX,
      anchorY: ev.clientY,
      lastX: ev.clientX,
      lastY: ev.clientY,
      lastTime: now,
      downStartTime: 0,
      lastDownTime: 0,
      vy: 0,
      lastDir: 0,
      moved: false,
      hadHorizontal: false,
      softDropping: false,
      canHardDrop: true,
      fired: false,
    });
  }

  function onPointerMove(surface, ev) {
    const g = gestures.get(ev.pointerId);
    if (!g || g.surface !== surface) return;
    const now = ev.timeStamp || performance.now();
    updateVelocity(g, ev, now);
    if (!falling()) return;

    if (g.engine === TOUCH_MODES.SPLIT && g.side === 'right') {
      trackSplitAction(g, ev);
    } else {
      trackMovement(g, ev);
    }
  }

  function onPointerUp(surface, ev) {
    const g = gestures.get(ev.pointerId);
    if (!g || g.surface !== surface) return;
    const now = ev.timeStamp || performance.now();
    updateVelocity(g, ev, now);

    if (falling()) {
      if (g.engine === TOUCH_MODES.SPLIT) {
        if (g.side === 'right') {
          trackSplitAction(g, ev);
          if (!g.moved && !g.fired) pressed[clockwise] = true;
        } else {
          trackMovement(g, ev);
        }
      } else {
        trackMovement(g, ev);
        if (!g.moved && g.mode === 'pending') {
          pressed[g.startX < getMidX() ? counterclockwise : clockwise] = true;
        } else if (g.canHardDrop && g.piece === game.active && !g.hadHorizontal) {
          const totalDx = ev.clientX - g.startX;
          const totalDy = ev.clientY - g.startY;
          const downElapsed = g.downStartTime ? now - g.downStartTime : now - g.startTime;
          const flickDist = Math.max(44, g.stride * 1.45);
          const avgVy = totalDy / Math.max(1, downElapsed);
          const stillMovingDown = g.lastDownTime > 0 && (now - g.lastDownTime) <= 100;
          if (totalDy >= flickDist &&
              totalDy > Math.abs(totalDx) * 1.4 &&
              downElapsed <= 300 &&
              stillMovingDown &&
              Math.max(g.vy, avgVy) >= 0.45) {
            pressed.hardDrop = true;
          }
        }
      }
    }

    gestures.delete(ev.pointerId);
    syncSoftDrop();
  }

  function onPointerCancel(surface, ev) {
    const g = gestures.get(ev.pointerId);
    if (!g || g.surface !== surface) return;
    gestures.delete(ev.pointerId);
    syncSoftDrop();
  }

  for (const surface of [pad, canvas]) {
    surface.addEventListener('pointerdown', ev => onPointerDown(surface, ev));
    surface.addEventListener('pointermove', ev => onPointerMove(surface, ev));
    surface.addEventListener('pointerup', ev => onPointerUp(surface, ev));
    for (const name of ['pointercancel', 'lostpointercapture']) {
      surface.addEventListener(name, ev => onPointerCancel(surface, ev));
    }
  }
  // Suppress native touch scroll/fling gestures on playfield touches so a quick
  // downward flick never leaves a compositor fling that swallows the next button tap.
  for (const name of ['touchstart', 'touchmove']) {
    pad.addEventListener(name, ev => {
      if (!ev.target.closest?.(INTERACTIVE)) ev.preventDefault();
    }, { passive: false });
  }

  function reanchorGesturesForNextPiece() {
    let anySoft = false;
    for (const g of gestures.values()) {
      if (g.softDropping) {
        g.softDropping = false;
        anySoft = true;
      }
      g.piece = game.active;
      g.canHardDrop = false;
      g.anchorX = g.lastX;
      g.anchorY = g.lastY;
      g.startX = g.lastX;
      g.startY = g.lastY;
      g.lastDir = 0;
      g.vy = 0;
      g.downStartTime = 0;
      g.lastDownTime = 0;
      g.moved = true;
      if (g.engine === TOUCH_MODES.SPLIT && g.side === 'right') {
        g.fired = true;
      } else if (g.mode === 'softDrop') {
        g.mode = 'horizontal';
      }
    }
    if (anySoft) syncSoftDrop();
  }

  // Reuse the live canvases, counters and buttons. Leave their desktop slots
  // in place so resizing or attaching a display does not restart a game.
  const slots = new Map();
  function place(selector, destination) {
    const target = pad.querySelector(destination);
    for (const node of app.querySelectorAll(selector)) {
      const slot = document.createComment('desktop slot');
      node.before(slot);
      slots.set(node, slot);
      target.append(node);
    }
  }
  let available;
  function resize() {
    if (!available || pad.hidden) return;
    const { width, height } = available;
    // Keep a little room for board outlines. Blocks draws to the canvas edges.
    const visibleWidth = view?.boardWidth
      ? Math.min(canvas.width, view.boardWidth + cellSize() * 0.4)
      : canvas.width;
    const ratio = visibleWidth / canvas.height;
    pad.style.setProperty('--pair-ratio', ratio);

    // A header costs at least a button row and the hint below the board.
    // Keep it on narrow screens where a sidebar would cost more play area.
    const gap = 10;
    const minSidebar = 136;
    const boardWidth = Math.min(height * ratio, width - minSidebar - gap);
    const side = boardWidth >= (height - 72) * ratio && height >= 280;
    pad.classList.toggle('pair-side', side);
    if (side) {
      pad.style.setProperty('--board-width', boardWidth + 'px');
      const sidebar = Math.min(width - boardWidth - gap, Math.max(156, height * .32), 210);
      pad.style.setProperty('--side-width', sidebar + 'px');
    }
  }
  new ResizeObserver(([entry]) => {
    available = entry.contentRect;
    resize();
  }).observe(pad);

  function layout() {
    clear();
    const touch = compact.matches || navigator.maxTouchPoints > 0;
    if (touch === !pad.hidden) return;
    pad.hidden = !touch;
    app.hidden = touch;
    if (touch) {
      place('.gs-surface > canvas', '.pair-play');
      place('.preview-canvas', '.pair-next');
      place('.quick-stats', '.pair-stats');
      place('#pause, #settings-toggle', '.pair-menu');
      place('#status', '.pair-message');
      place('#new-game', '.pair-actions');
      place('.tips', '.pair-break');
      resize();
    } else {
      for (const [node, slot] of slots) slot.replaceWith(node);
      slots.clear();
    }
  }
  layout();
  compact.addEventListener('change', layout);
  resume.addEventListener('click', togglePause);
  window.addEventListener('blur', clear);
  window.addEventListener('orientationchange', clear);
  document.addEventListener('visibilitychange', () => {
    clear();
    if (document.hidden && !game.paused) togglePause();
  });

  function setTouchMode(nextMode) {
    const sanitized = saveTouchMode(nextMode);
    if (sanitized === touchMode) return touchMode;
    touchMode = sanitized;
    clear();
    applyModeCopy();
    return touchMode;
  }

  function getTouchMode() {
    return touchMode;
  }

  function update() {
    // Blocks can lock and spawn in one tick, without leaving the falling state.
    const changed = game.active !== lastPiece;
    lastPiece = game.active;
    if (isSuspended()) {
      if (gestures.size) {
        gestures.clear();
        syncSoftDrop();
      }
    } else if (gestures.size && (changed || !falling())) {
      reanchorGesturesForNextPiece();
    }
    if (pad.hidden) return;
    const showHint = game.status === 'Ready.' || game.status === 'Stage 1' || game.status === 'Playing.';
    if (hint.hidden === showHint) hint.hidden = !showHint;
    const over = isOver();
    const stopped = over || game.paused;
    if (panel.hidden === stopped || resume.hidden !== over) {
      panel.hidden = !stopped;
      panel.querySelector('h2').textContent = over ? 'Game over' : 'Paused';
      resume.hidden = over;
      pause.disabled = over;
    }
  }
  return { clear, update, resize, getTouchMode, setTouchMode };
}
