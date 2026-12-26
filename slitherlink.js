import { setupGeneration, codeOf, parseCode } from './slitherlink_generation.js';
import { SLITHERLINK_PACKS as packs } from './slitherlink_packs.js';
import { grid, inspect, solve, hint, LINE, CROSS, EMPTY } from './slitherlink_engine.js';

const $ = id => document.getElementById(id);
const surface = $('surface');
const viewport = $('viewport');
const zoom = $('btn-zoom');
const diff = $('diff-select');
const puzzle = $('puzzle-select');
const settings = $('settings-modal');
const win = $('win-modal');
const generator = $('generator');
let custom = null;
const generation = setupGeneration({
  pause, resume,
  load: generated => load(generated.level, codeOf(generated), false, generated),
});
const tools = ['cycle', 'cross', 'erase'];
const names = ['blank', 'line', 'cross'];
const cell = 48;
const prefix = 'slitherlink:v1:';
const undo = [], redo = [];
let board, clues, solution, marks, key, completed, elapsed, since;
let tool = 'cycle', preview, stroke, checked, cursor;
let edgeNodes, dots, numbers;

function read(id) {
  try { return JSON.parse(localStorage.getItem(prefix + id)); } catch { return null; }
}

function write(id, data) {
  try { localStorage.setItem(prefix + id, JSON.stringify(data)); } catch { /* In-memory play still works. */ }
}

function seconds() {
  return elapsed + (since ? (Date.now() - since) / 1000 : 0);
}

function timeLabel() {
  const t = Math.floor(seconds());
  return [Math.floor(t / 60), t % 60].map(n => String(n).padStart(2, '0')).join(':');
}

function save() {
  write(key, { marks, elapsed: seconds() });
}

function pause() {
  elapsed = seconds();
  since = null;
  save();
}

function resume() {
  if (!completed && !document.hidden && !settings.open && !generator.open && !since && (elapsed || marks.some(Boolean))) since = Date.now();
}

function point(vertex) {
  const stride = board.size + 1;
  return [vertex % stride * cell, Math.floor(vertex / stride) * cell];
}

function svg(tag, props = {}) {
  const node = document.createElementNS(surface.namespaceURI, tag);
  for (const [attr, value] of Object.entries(props)) node.setAttribute(attr, value);
  return node;
}

function updateZoom(active) {
  viewport.classList.toggle('zoomed', active);
  zoom.textContent = active ? 'Fit board' : 'Zoom in';
  zoom.setAttribute('aria-pressed', String(active));
  if (!active) viewport.scrollTo(0, 0);
  zoom.hidden = !active && viewport.clientWidth >= board.size * 42;
}

zoom.onclick = () => {
  updateZoom(!viewport.classList.contains('zoomed'));
  paint();
};
new ResizeObserver(() => updateZoom(viewport.classList.contains('zoomed'))).observe(viewport);

function buildSurface() {
  surface.replaceChildren();
  const width = board.size * cell + 36;
  surface.style.setProperty('--grid-width', width);
  surface.style.setProperty('--full-size', width + 'px');
  updateZoom(false);
  surface.setAttribute('viewBox', '-18 -18 ' + width + ' ' + width);
  numbers = board.cells.map((_, i) => {
    const node = svg('text', { x: (i % board.size + 0.5) * cell, y: (Math.floor(i / board.size) + 0.5) * cell + 7.5 });
    node.textContent = clues[i] === '.' ? '' : clues[i];
    surface.append(node);
    return node;
  });
  edgeNodes = board.edges.map(([a, b], i) => {
    const [x, y] = point(a);
    const group = svg('g', {
      role: 'button', tabindex: i === cursor ? 0 : -1, 'data-edge': i,
      transform: 'translate(' + x + ' ' + y + ') rotate(' + (b === a + 1 ? 0 : 90) + ')',
    });
    group.append(
      svg('path', { class: 'hit', d: 'M0 0 L14 -14 H34 L48 0 34 14 H14Z' }),
      svg('line', { x1: 0, y1: 0, x2: cell, y2: 0 }),
      svg('path', { class: 'x', d: 'M18 -6 L30 6 M18 6 L30 -6' }),
    );
    surface.append(group);
    return group;
  });
  dots = board.vertices.map((_, i) => {
    const [cx, cy] = point(i);
    const node = svg('circle', { cx, cy, r: 3.2 });
    surface.append(node);
    return node;
  });
}

function conflictMessage(result) {
  if (result.badDots.length) return 'A highlighted dot cannot finish with zero or two lines.';
  if (result.badCells.length) return 'A marked clue cannot be satisfied.';
  if (result.premature) return 'A closed loop leaves part of the puzzle unfinished.';
  return '';
}

function paint(message = '') {
  const result = inspect(board, clues, marks);
  const errors = $('opt-errors').checked || checked;
  surface.classList.toggle('grid', $('opt-grid').checked);
  edgeNodes.forEach((node, i) => {
    const [a, b] = board.edges[i];
    const [x, y] = point(a);
    const wrong = checked && marks[i] && marks[i] !== solution[i];
    const loopError = errors && result.premature && marks[i] === LINE;
    node.setAttribute('class', 'edge ' + names[marks[i]] + (wrong || loopError ? ' error' : '') +
      (preview?.edge === i ? ' hint' : ''));
    node.setAttribute('aria-label', (b === a + 1 ? 'Horizontal' : 'Vertical') +
      ', row ' + (y / cell + 1) + ', column ' + (x / cell + 1) + ', ' + names[marks[i]]);
  });
  numbers.forEach((node, i) => {
    node.classList.toggle('reason', !!preview?.cells?.includes(i));
    node.classList.toggle('done', $('opt-done').checked && result.satisfied.includes(i));
    node.classList.toggle('conflict', errors && result.badCells.includes(i));
  });
  dots.forEach((node, i) => {
    node.classList.toggle('joined', board.vertices[i].some(e => marks[e] === LINE));
    node.classList.toggle('conflict', errors && result.badDots.includes(i));
  });
  $('lines').textContent = result.lines;
  $('satisfied').textContent = result.satisfied.length + '/' + clues.replaceAll('.', '').length;
  $('time').textContent = timeLabel();
  $('btn-undo').disabled = !undo.length;
  $('btn-redo').disabled = !redo.length;
  $('btn-reset').disabled = !marks.some(Boolean);
  $('btn-hint').disabled = result.solved;
  $('btn-hint').textContent = preview ? 'Apply' : 'Hint';
  const help = viewport.classList.contains('zoomed') ? 'Swipe to pan. Tap an edge to mark it.' : 'Tap edges or drag from dot to dot.';
  $('status').textContent = result.solved ? 'Solved! One continuous loop.' :
    message || (errors && conflictMessage(result)) || help;
  return result.solved;
}

function finishEdit() {
  checked = preview = null;
  const solved = paint();
  const won = solved && !completed;
  completed = solved;
  if (solved) pause();
  else {
    if (!since) since = Date.now();
    save();
  }
  if (won) {
    $('win-message').textContent = diff.selectedOptions[0].textContent + ' · ' + puzzle.selectedOptions[0].textContent + ' · ' + timeLabel();
    win.showModal();
  }
}

function commit(before) {
  if (before.every((n, i) => n === marks[i])) return;
  undo.push(before);
  redo.length = 0;
  finishEdit();
}

function restore(from, to) {
  if (!from.length || stroke) return;
  to.push(marks);
  marks = from.pop();
  finishEdit();
}

// Keep a short list of generated boards in the puzzle selector. The stable
// puzzle code keys progress independently of the order of recent entries.
const recent = new Map();
const stored = read('recent');
if (Array.isArray(stored)) {
  for (const item of stored.slice(0, 12)) {
    const params = parseCode(item?.code);
    if (!params || typeof item.clues !== 'string' || !/^[0-3.]+$/.test(item.clues) ||
        item.clues.length !== params.size ** 2 || !Array.isArray(item.solution)) continue;
    const layout = grid(params.size);
    if (item.solution.length === layout.edges.length &&
        item.solution.every(value => value === LINE || value === CROSS) &&
        inspect(layout, item.clues, item.solution).solved) {
      recent.set(item.code, { ...params, clues: item.clues, solution: item.solution });
    }
  }
}

function remember(generated) {
  const code = codeOf(generated);
  recent.delete(code);
  recent.set(code, generated);
  if (recent.size > 12) {
    const oldest = recent.keys().next().value;
    recent.delete(oldest);
    // Keep actual progress accessible by seed even after a board leaves the menu.
    if (!read(oldest)?.marks?.some?.(Boolean)) {
      try { localStorage.removeItem(prefix + oldest); } catch { /* Storage disabled. */ }
    }
  }
  write('recent', Array.from(recent, ([code, p]) => ({
    code, clues: p.clues, solution: Array.from(p.solution),
  })));
}

function load(level, number, reset = false, generated = null) {
  if (key) pause();
  if (generated) remember(generated);
  custom = recent.get(number);
  key = custom ? number : level + ':' + number;
  diff.value = level;
  const n = Math.sqrt(packs[level][0].length);
  puzzle.replaceChildren(...packs[level].map((_, i) =>
    new Option('#' + (i + 1) + ' · ' + n + '×' + n, String(i + 1))));
  let sequence = 0;
  for (const [code, p] of recent) {
    if (p.level === level) {
      const entry = new Option('G' + (++sequence) + ' · ' + p.size + '×' + p.size, code);
      entry.title = 'Seed ' + p.seed;
      puzzle.add(entry);
    }
  }
  puzzle.value = String(number);
  clues = custom ? custom.clues : packs[level][number - 1];
  board = grid(Math.sqrt(clues.length));
  solution = custom ? custom.solution : solve(board, clues).solution;
  $('btn-share').hidden = !custom;
  puzzle.title = custom ? 'Generated v' + custom.version + ' · Seed ' + custom.seed : puzzle.selectedOptions[0].textContent;
  $('current-seed').textContent = custom ? 'Current seed: ' + custom.seed + (custom.version === 1 ? ' (legacy · use Copy link to share)' : '') : '';
  const url = new URL(location.href);
  url.hash = custom ? key : '';
  history.replaceState(null, '', url);
  generation.prepare(custom);
  const saved = reset ? null : read(key);
  const valid = Array.isArray(saved?.marks) && saved.marks.length === board.edges.length &&
    saved.marks.every(v => [EMPTY, LINE, CROSS].includes(v));
  marks = valid ? saved.marks : Array(board.edges.length).fill(EMPTY);
  elapsed = valid && Number.isFinite(saved.elapsed) ? Math.max(0, saved.elapsed) : 0;
  undo.length = redo.length = 0;
  cursor = 0;
  stroke = preview = checked = null;
  buildSurface();
  completed = paint(valid && marks.some(Boolean) ? 'Resumed saved puzzle.' : '');
  resume();
  write('last', { level, number });
  save();
}

function next() {
  win.close();
  if (custom) generation.open({ size: custom.size, level: custom.level }, true);
  else load(diff.value, Number(puzzle.value) % puzzle.length + 1);
}

function reset() {
  win.close();
  load(diff.value, custom ? key : Number(puzzle.value), true);
}

function tap(index, reverse = false) {
  if (completed) return;
  const before = marks.slice();
  if (reverse || tool === 'cross') marks[index] = marks[index] === CROSS ? EMPTY : CROSS;
  else if (tool === 'erase') marks[index] = EMPTY;
  else marks[index] = (marks[index] + 1) % 3;
  commit(before);
}

function focusEdge(i, keyboard = false) {
  edgeNodes[cursor].setAttribute('tabindex', -1);
  cursor = i;
  edgeNodes[i].setAttribute('tabindex', 0);
  if (keyboard) edgeNodes[i].focus({ preventScroll: !viewport.classList.contains('zoomed') });
}

// Work in SVG coordinates so hit testing follows CSS scaling and rotation.
function nearestDot(event) {
  const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(surface.getScreenCTM().inverse());
  const x = Math.round(p.x / cell), y = Math.round(p.y / cell);
  if (x < 0 || y < 0 || x > board.size || y > board.size ||
      Math.hypot(p.x - x * cell, p.y - y * cell) > cell * 0.36) return null;
  return y * (board.size + 1) + x;
}

surface.addEventListener('pointerdown', event => {
  if (completed || stroke || !event.isPrimary || event.button !== 0) return;
  const target = event.target.closest('[data-edge]');
  const dot = nearestDot(event);
  if (!target && dot === null) return;
  surface.setPointerCapture(event.pointerId);
  stroke = { id: event.pointerId, dot, index: target ? Number(target.dataset.edge) : null, before: marks.slice() };
});

function extend(event) {
  if (!stroke || stroke.id !== event.pointerId || stroke.dot === null) return;
  const nextDot = nearestDot(event);
  if (nextDot === null || nextDot === stroke.dot) return;
  const stride = board.size + 1;
  const vertical = nextDot % stride === stroke.dot % stride;
  if (!vertical && Math.floor(nextDot / stride) !== Math.floor(stroke.dot / stride)) return;
  const step = Math.sign(nextDot - stroke.dot) * (vertical ? stride : 1);
  while (stroke.dot !== nextDot) {
    const next = stroke.dot + step;
    const e = board.vertices[stroke.dot].find(index => board.edges[index].includes(next));
    stroke.value ??= tool === 'erase' ? EMPTY : tool === 'cross' ? CROSS : LINE;
    marks[e] = stroke.value;
    stroke.dot = next;
    focusEdge(e);
  }
  checked = preview = null;
  paint();
}

surface.addEventListener('pointermove', extend);
surface.addEventListener('pointerup', event => {
  if (stroke?.id !== event.pointerId) return;
  extend(event);
  const { before, index, value } = stroke;
  stroke = null;
  if (value !== undefined) commit(before);
  else if (index !== null) {
    focusEdge(index);
    tap(index);
  }
});
surface.addEventListener('pointercancel', event => {
  if (stroke?.id !== event.pointerId) return;
  marks = stroke.before;
  stroke = null;
  paint();
});
surface.addEventListener('contextmenu', event => {
  event.preventDefault();
  const edge = event.target.closest('[data-edge]');
  if (edge && !stroke) tap(Number(edge.dataset.edge), true);
});
surface.addEventListener('click', event => {
  // Keyboard and assistive technology activation, without repeating pointerup.
  const edge = event.target.closest('[data-edge]');
  if (!event.detail && edge) tap(Number(edge.dataset.edge));
});
surface.addEventListener('keydown', event => {
  if (stroke) return;
  const n = board.size;
  const split = n * (n + 1);
  const horizontal = cursor < split;
  const width = horizontal ? n : n + 1;
  const offset = horizontal ? 0 : split;
  const index = cursor - offset;
  const x = index % width, y = Math.floor(index / width);
  let next = cursor;
  switch (event.key.toLowerCase()) {
    case 'arrowleft': if (x) next--; break;
    case 'arrowright': if (x < width - 1) next++; break;
    case 'arrowup': if (y) next -= width; break;
    case 'arrowdown': if (y < (horizontal ? n : n - 1)) next += width; break;
    case 'r': next = horizontal ? split + Math.min(y, n - 1) * (n + 1) + x : y * n + Math.min(x, n - 1); break;
    case ' ':
    case 'enter': tap(cursor); break;
    case 'x': tap(cursor, true); break;
    case 'backspace':
    case 'delete': {
      if (completed) break;
      const before = marks.slice();
      marks[cursor] = EMPTY;
      commit(before);
      break;
    }
    default: return;
  }
  event.preventDefault();
  focusEdge(next, true);
});

$('btn-undo').onclick = () => restore(undo, redo);
$('btn-redo').onclick = () => restore(redo, undo);
$('btn-new').onclick = next;
$('btn-reset').onclick = reset;
$('win-next').onclick = next;
$('win-replay').onclick = reset;
$('win-close').onclick = () => win.close();
$('btn-random').onclick = () => {
  const count = packs[diff.value].length;
  const offset = custom ? 0 : Number(puzzle.value);
  load(diff.value, (offset + Math.floor(Math.random() * (custom ? count : count - 1))) % count + 1);
};
diff.onchange = () => load(diff.value, 1);
puzzle.onchange = () => load(diff.value, recent.has(puzzle.value) ? puzzle.value : Number(puzzle.value));
$('btn-generate').onclick = () => generation.open({ level: diff.value, size: board.size });
window.addEventListener('hashchange', () => {
  const code = location.hash.slice(1);
  const params = parseCode(code);
  if (!params || code === key || document.querySelector('dialog[open]')) return;
  if (recent.has(code)) load(params.level, code);
  else generation.open(params, true);
});
$('btn-share').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('status').textContent = 'Puzzle link copied. Your marks stay private.';
  } catch {
    window.prompt('Copy this puzzle link', location.href);
  }
};
$('btn-check').onclick = () => {
  checked = true;
  preview = null;
  const wrong = marks.some((v, i) => v && v !== solution[i]);
  paint(wrong ? 'Check the red edges. They conflict with the solution.' : 'No mistakes so far.');
};
$('btn-hint').onclick = () => {
  if (preview) {
    const before = marks.slice();
    marks[preview.edge] = preview.value;
    commit(before);
    return;
  }
  preview = hint(board, clues, marks, solution);
  if (!preview) return;
  const action = ['Clear', 'Draw on', 'Cross out'][preview.value];
  paint(preview.text + ' ' + action + ' the highlighted edge.');
  if (viewport.classList.contains('zoomed')) edgeNodes[preview.edge].scrollIntoView({ block: 'nearest', inline: 'nearest' });
};

function theme(light) {
  document.body.dataset.theme = light ? 'light' : 'dark';
  $('settings-theme').textContent = light ? 'Dark Theme' : 'Light Theme';
}
$('settings-toggle').onclick = () => {
  pause();
  settings.showModal();
};
$('settings-theme').onclick = () => theme(document.body.dataset.theme !== 'light');
$('settings-close').onclick = $('settings-apply').onclick = () => settings.close();
settings.onclose = () => {
  write('options', { light: document.body.dataset.theme === 'light', errors: $('opt-errors').checked,
    done: $('opt-done').checked, grid: $('opt-grid').checked });
  preview = null;
  paint();
  resume();
};
document.addEventListener('keydown', event => {
  if (settings.open || generator.open || win.open || !(event.ctrlKey || event.metaKey)) return;
  const k = event.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  event.preventDefault();
  if (k === 'y' || event.shiftKey) restore(redo, undo);
  else restore(undo, redo);
});
for (const id of tools) {
  $(id).onclick = () => {
    tool = id;
    for (const other of tools) $(other).setAttribute('aria-pressed', String(other === tool));
  };
}
const options = read('options');
theme(options?.light === true);
for (const option of ['errors', 'done', 'grid']) $('opt-' + option).checked = options?.[option] !== false;
const last = read('last');
const shared = location.hash.slice(1);
const request = parseCode(shared);
if (request && recent.has(shared)) {
  load(request.level, shared);
} else {
  if (last && Object.hasOwn(packs, last.level) &&
      ((Number.isInteger(last.number) && packs[last.level][last.number - 1]) ||
       recent.get(last.number)?.level === last.level)) {
    load(last.level, last.number);
  } else load('easy', 1);
  if (request) generation.open(request, true);
}
setInterval(() => {
  if (since) $('time').textContent = timeLabel();
}, 1000);
document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
window.addEventListener('pagehide', pause);
window.addEventListener('pageshow', resume);
