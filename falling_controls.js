// Shared controls for falling pieces. Each game still owns collision, gravity,
// repeat timing, wall kicks and locking.
const keys = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowdown: 'down', s: 'down', arrowup: 'cw', x: 'cw',
  z: 'ccw', q: 'ccw', ' ': 'hardDrop', p: 'pause', r: 'restart',
};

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
    <div class="pair-message"><span class="pair-hint">Slide to move &middot; Tap to turn &middot; Pull down to fall</span></div>
    <div class="pair-buttons pair-move">
      <button data-action="left" aria-label="Move left">&#8592;</button>
      <button data-action="right" aria-label="Move right">&#8594;</button>
      <button data-action="down" aria-label="Hold for soft drop">&#8595;<small>Soft</small></button>
    </div>
    <div class="pair-buttons pair-turn">
      <button data-action="ccw" aria-label="Rotate counterclockwise">&#8634;</button>
      <button data-action="cw" aria-label="Rotate clockwise">&#8635;</button>
      <button data-action="hardDrop" aria-label="Hard drop">&#10515;<small>Drop</small></button>
    </div>
    <section class="pair-break" hidden>
      <h2></h2>
      <p>Tap the board to turn clockwise. Slide sideways to move. Pull down and hold to fall faster.</p>
      <p>Hold an arrow with one thumb and turn with the other. Drop locks the piece immediately.</p>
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
  const panel = pad.querySelector('.pair-break');
  const resume = pad.querySelector('.pair-resume');
  const buttons = [...pad.querySelectorAll('[data-action]')];
  const pause = document.getElementById('pause');
  const bindings = { ...keys, ...extraKeys };
  const presses = new Map();
  const { held, pressed } = input;
  let lastPiece = game.active;
  let drag = null;
  const falling = () => !document.hidden && !game.paused && !isSettingsOpen() &&
    isFalling() && game.active;

  function release(id) {
    const action = presses.get(id);
    if (!action) return;
    presses.delete(id);
    if ([...presses.values()].includes(action)) return;
    if (Object.hasOwn(held, action)) held[action] = false;
    if (action === 'left' || action === 'right') resetRepeat(action);
    buttons.find(b => b.dataset.action === action)?.classList.remove('held');
  }

  function clear() {
    drag = null;
    for (const id of presses.keys()) release(id);
    input.clearPressed();
  }

  function press(id, action) {
    if (presses.has(id)) return;
    const direction = action === 'left' || action === 'right' || action === 'down';
    // A held keyboard direction may span pieces. Pointer input belongs to one piece.
    const keyboardHold = direction && typeof id === 'string' && Object.hasOwn(bindings, id);
    if (!falling() && !(keyboardHold && !game.paused && !isOver())) return;
    presses.set(id, action);
    buttons.find(b => b.dataset.action === action)?.classList.add('held');
    if (action === 'left' || action === 'right') {
      if (!held[action]) {
        held[action] = true;
        resetRepeat(action, true);
        if (falling()) move(action === 'left' ? -1 : 1);
      }
    } else if (action === 'down') {
      held.down = true;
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

  for (const button of buttons) {
    const action = button.dataset.action;
    button.addEventListener('pointerdown', ev => {
      if (ev.button !== 0 || !falling()) return;
      ev.preventDefault();
      button.setPointerCapture(ev.pointerId);
      press(ev.pointerId, action);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(name, ev => release(ev.pointerId));
    }
    // Keyboard and assistive technology can activate a button without a pointer.
    button.addEventListener('click', ev => {
      if (ev.detail !== 0) return;
      press('click', action);
      release('click');
    });
  }

  canvas.addEventListener('pointerdown', ev => {
    if (drag || ev.button !== 0 || !falling()) return;
    canvas.setPointerCapture(ev.pointerId);
    // On dense grids, give each column at least 16 CSS pixels of travel.
    const cell = Math.max(16, cellSize() * canvas.getBoundingClientRect().width / canvas.width);
    drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, cell, moved: false };
  });

  function track(ev) {
    if (drag?.id !== ev.pointerId || !falling()) return;
    const dx = ev.clientX - drag.x;
    const dy = ev.clientY - drag.y;
    if (Math.hypot(dx, dy) > Math.max(8, drag.cell * 0.24)) drag.moved = true;
    const steps = Math.trunc(dx / drag.cell + Math.sign(dx) * 0.4);
    if (steps) {
      for (let i = 0; i < Math.abs(steps); i++) {
        if (!move(Math.sign(steps))) break;
      }
      drag.x += steps * drag.cell;
    }
    if (dy >= Math.max(16, drag.cell * 0.8)) press('pull', 'down');
    else if (dy < drag.cell * 0.4) release('pull');
  }

  canvas.addEventListener('pointermove', track);
  canvas.addEventListener('pointerup', ev => {
    if (drag?.id !== ev.pointerId) return;
    track(ev);
    if (!drag.moved && falling()) pressed[clockwise] = true;
    drag = null;
    release('pull');
  });
  for (const name of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, ev => {
      if (drag?.id !== ev.pointerId) return;
      drag = null;
      release('pull');
    });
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
  function resize() {
    pad.style.setProperty('--pair-width', (100 * canvas.width / canvas.height) + 'cqh');
  }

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

  function update() {
    // Blocks can lock and spawn in one tick, without leaving the falling state.
    const changed = game.active !== lastPiece;
    lastPiece = game.active;
    if ((drag || presses.size) && (changed || !falling())) {
      drag = null;
      for (const id of presses.keys()) {
        if (typeof id === 'number' || id === 'pull') release(id);
      }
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
  return { clear, update, resize };
}
