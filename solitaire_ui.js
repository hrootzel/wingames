// Shared controls for the solitaire pages. Use each game's existing Undo
// button so its rules about when undo is available stay in one place.
const settings = document.getElementById('options');

const instructions = document.getElementById('instructions');
const tools = document.createElement('div');
tools.className = 'table-tools';
const help = document.createElement('button');
help.className = 'icon-button';
help.textContent = '?';
help.title = 'How to play';
help.setAttribute('aria-label', help.title);
help.setAttribute('aria-haspopup', 'dialog');
help.setAttribute('aria-controls', 'how-to-play');
settings.before(tools);
tools.append(help, settings);

const dialog = document.createElement('dialog');
dialog.className = 'card-settings ms-modal-card';
dialog.id = 'how-to-play';
dialog.setAttribute('aria-labelledby', 'help-title');
dialog.innerHTML = `
  <header class="ms-modal-header"><h2 id="help-title">How to play</h2></header>
  <p>Use Ctrl or Command with Z to undo and Shift+Z to redo. H toggles a hint. Hold a card to inspect it. Restart replays the same deal.</p>
  <form method="dialog" class="ms-modal-actions"><button>Close</button></form>`;
instructions.hidden = false;
dialog.querySelector('header').after(instructions);
document.body.append(dialog);
help.addEventListener('click', () => dialog.showModal());
dialog.addEventListener('keydown', event => event.stopPropagation());

import { readSetting, writeSetting } from './card_settings.js';
import { motionEnabled } from './card_effects.js';

const byId = id => document.getElementById(id);
const board = document.querySelector('.board');
const controls = document.querySelector('.bottom-controls');
const undo = byId('undo');
const status = byId('status');
const tip = document.createElement('span');
tip.setAttribute('role', 'status');
tip.id = 'hint-text';
tip.hidden = true;
status.after(tip);

function button(id, text, name) {
  const node = document.createElement('button');
  node.id = id;
  node.textContent = text;
  node.title = name;
  node.setAttribute('aria-label', name);
  return node;
}

const restart = button('restart-deal', '↻', 'Restart deal');
const hint = button('hint', 'Hint', 'Hint');
hint.setAttribute('aria-pressed', 'false');
const redo = button('redo', '↷', 'Redo');
undo.setAttribute('aria-label', 'Undo');
undo.title = 'Undo';
undo.setAttribute('aria-keyshortcuts', 'Control+z Meta+z');
redo.setAttribute('aria-keyshortcuts', 'Control+Shift+z Meta+Shift+z');
undo.textContent = '↶';
byId('new-game').after(restart);
controls.append(hint, undo, redo);

const records = button('records', '▥', 'Statistics');
records.className = 'icon-button';
records.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-7m7 7V4m7 16V9" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>';
records.setAttribute('aria-haspopup', 'dialog');
tools.prepend(records);
const stats = document.createElement('dialog');
stats.className = 'card-settings ms-modal-card';
stats.id = 'records-modal';
stats.setAttribute('aria-labelledby', 'records-title');
stats.innerHTML = `
  <header class="ms-modal-header"><h2 id="records-title">Statistics</h2></header>
  <p id="records-mode"></p>
  <dl></dl>
  <p>Wins and abandoned deals count once. Restart replays the same deal. Hint use carries over on restart.</p>
  <form method="dialog" class="ms-modal-actions"><button>Close</button></form>`;
document.body.append(stats);
stats.onkeydown = event => event.stopPropagation();

const instantLabel = document.createElement('label');
instantLabel.className = 'checkbox';
instantLabel.innerHTML = '<input type="checkbox" id="instant"> Instant play';
byId('options-modal').querySelector('.ms-modal-body').append(instantLabel);
const instant = byId('instant');
instant.checked = readSetting('wingames.solitaire.instant') === 'true';
instant.onchange = () => writeSetting('wingames.solitaire.instant', String(instant.checked));

const confirmDialog = document.createElement('dialog');
confirmDialog.className = 'card-settings ms-modal-card';
confirmDialog.id = 'confirm-deal';
confirmDialog.setAttribute('aria-labelledby', 'confirm-title');
confirmDialog.innerHTML = `
  <header class="ms-modal-header"><h2 id="confirm-title"></h2></header>
  <p>Your current moves and undo history will be cleared.</p>
  <form method="dialog" class="ms-modal-actions">
    <button value="cancel" class="secondary" autofocus>Keep playing</button>
    <button value="ok">Continue</button>
  </form>`;
document.body.append(confirmDialog);
confirmDialog.onkeydown = event => event.stopPropagation();

export function confirmDeal(title, proceed) {
  byId('confirm-title').textContent = title;
  confirmDialog.returnValue = '';
  confirmDialog.onclose = () => {
    if (confirmDialog.returnValue === 'ok') proceed();
  };
  confirmDialog.showModal();
}

export function bindTable({ travel, toggle, replay, statsData }) {
  undo.onclick = () => travel(false);
  redo.onclick = () => travel(true);
  restart.onclick = replay;
  hint.onclick = toggle;
  records.onclick = () => {
    const { mode, rows } = statsData();
    byId('records-mode').textContent = mode;
    const list = stats.querySelector('dl');
    list.replaceChildren();
    for (const [name, value] of Object.entries(rows)) {
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = name;
      dd.textContent = value;
      list.append(dt, dd);
    }
    stats.showModal();
  };
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.altKey || event.target.isContentEditable ||
        event.target.closest('input,select,textarea') || document.querySelector('dialog[open],.ms-modal:not(.hidden)')) return;
    const key = event.key.toLowerCase();
    let action;
    if (event.ctrlKey || event.metaKey) {
      if (key === 'z') action = event.shiftKey ? redo : undo;
      if (key === 'y') action = redo;
    } else if (key === 'h') action = hint;
    if (!action || action.disabled) return;
    event.preventDefault();
    action.click();
  });
}

export function refreshTable(history, ended) {
  undo.disabled = !history.past.length;
  redo.disabled = !history.future.length;
  restart.disabled = !history.moves && !history.future.length;
  hint.disabled = ended;
}

function findCard(card) {
  return board.querySelector(typeof card === 'string' ? card : '[data-card-id="' + card.id + '"]');
}

export function displayHint(suggestion) {
  board.querySelectorAll('.hint-source,.hint-target').forEach(node => node.classList.remove('hint-source', 'hint-target'));
  hint.setAttribute('aria-pressed', String(!!suggestion));
  status.hidden = !!suggestion;
  tip.hidden = !suggestion;
  if (!suggestion) return;
  tip.textContent = suggestion.message;
  for (const card of [suggestion.source].flat()) {
    if (card) findCard(card)?.classList.add('hint-source');
  }
  if (suggestion.target != null) {
    const target = typeof suggestion.target === 'number'
      ? board.querySelectorAll('.foundation,.foundation-slot')[suggestion.target]
      : findCard(suggestion.target);
    target?.classList.add('hint-target');
  }
}

export function cardPositions() {
  const positions = new Map();
  if (motionEnabled()) {
    for (const node of board.querySelectorAll('[data-card-id]')) {
      positions.set(node.dataset.cardId, { rect: node.getBoundingClientRect(), down: node.classList.contains('face-down') });
    }
    positions.set('stock', { rect: byId('stock')?.getBoundingClientRect() });
  }
  return positions;
}

export function animateTable(before, initial = false) {
  if (!motionEnabled()) return;
  const nodes = board.querySelectorAll('[data-card-id]');
  let i = 0;
  for (const node of nodes) {
    const old = before.get(node.dataset.cardId);
    if (initial) {
      node.animate([{ opacity: 0, translate: '0 -14px' }, { opacity: 1, translate: 'none' }],
        { duration: 135, delay: i++ * 4, fill: 'backwards' });
      continue;
    }
    if (old?.down && !node.classList.contains('face-down')) {
      node.animate([{ transform: 'rotateY(90deg)' }, { transform: 'none' }], { duration: 150 });
    }
    const start = old?.rect ?? before.get('stock')?.rect;
    if (!start) continue;
    const end = node.getBoundingClientRect();
    const x = start.left - end.left, y = start.top - end.top;
    if (Math.abs(x) + Math.abs(y) < 2) continue;
    node.animate([{ translate: x + 'px ' + y + 'px' }, { translate: 'none' }], { duration: 155, easing: 'ease-out' });
    if (node.closest('.foundation,.foundation-slot')) {
      node.animate([{ filter: 'brightness(1.4)' }, { filter: 'none' }], { duration: 320 });
    }
  }
}

// A stationary long press inspects the exposed rank without taking over
// pointer capture from the game's own tap/drag handler.
let press, magnifier, scrollFrame;
function release() {
  clearTimeout(press?.timer);
  press = null;
  magnifier?.remove();
  magnifier = null;
  cancelAnimationFrame(scrollFrame);
}
board.addEventListener('pointerdown', event => {
  const card = event.target.closest('.card:not(.face-down)');
  if (!card || event.button !== 0) return;
  release();
  press = { x: event.clientX, y: event.clientY };
  press.timer = setTimeout(() => {
    magnifier = document.createElement('div');
    magnifier.className = 'rank-lens';
    magnifier.textContent = card.querySelector('.card-content')?.getAttribute('aria-label');
    magnifier.style.left = Math.max(4, Math.min(innerWidth - 90, press.x - 40)) + 'px';
    magnifier.style.top = (press.y > 100 ? press.y - 92 : press.y + 36) + 'px';
    document.body.append(magnifier);
  }, 420);
});
document.addEventListener('pointermove', event => {
  if (!press || Math.hypot(event.clientX - press.x, event.clientY - press.y) < 7) return;
  clearTimeout(press.timer);
  magnifier?.remove();
  cancelAnimationFrame(scrollFrame);
  const speed = event.clientY < 36 ? -7 : event.clientY > innerHeight - 56 ? 7 : 0;
  function scroll() {
    if (!speed || !document.querySelector('.drag-preview')?.offsetWidth) return;
    window.scrollBy(0, speed);
    scrollFrame = requestAnimationFrame(scroll);
  }
  if (speed) scrollFrame = requestAnimationFrame(scroll);
});
for (const name of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(name, release);
