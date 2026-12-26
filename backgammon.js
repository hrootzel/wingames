import { bindCardSettings } from './card_settings.js';
import {
  BAR, OFF, initialBoard, pips, expandRoll, legalTurns, play,
  bestTurn, advantage, winMultiplier,
} from './backgammon_engine.js';

const $ = id => document.getElementById(id);
const sideName = side => side === 1 ? 'Ivory' : 'Red';
const color = side => sideName(side).toLowerCase();
const placeName = point => point === BAR ? 'Bar' : point === OFF ? 'Off' : String(point);
const rollDie = () => 1 + Math.floor(Math.random() * 6);
const spots = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

let board, turn, phase, available, rolled, history, score, cube, owner;
let selected, preferred, hint, notice, cpu, timer, opening;
const places = [];

function makePoint(container, point, bottom, barSide = 0) {
  const el = document.createElement('button');
  el.className = 'place' + (bottom ? ' bottom' : '');
  el.dataset.place = point;
  el.innerHTML = '<span class="number"></span><span class="stack"></span>';
  container.append(el);
  places.push({ el, point, barSide });
}

for (let i = 0; i < 12; i++) {
  makePoint(document.querySelector('.upper'), 13 + i, false);
  makePoint(document.querySelector('.lower'), 12 - i, true);
}
makePoint(document.querySelector('.bar'), BAR, false, -1);
makePoint(document.querySelector('.bar'), BAR, true, 1);

function resetChoice() {
  selected = preferred = hint = null;
}

function startGame(resetScore = false) {
  clearTimeout(timer);
  if (resetScore) score = { 1: 0, '-1': 0 };
  cpu = $('opponent').value === 'cpu';
  $('level').disabled = !cpu;
  board = initialBoard();
  turn = 0;
  phase = 'opening';
  owner = 0;
  cube = 1;
  rolled = available = history = [];
  opening = false;
  notice = '';
  resetChoice();
  render();
}

function roll() {
  opening = phase === 'opening';
  let a = rollDie();
  let b = rollDie();
  if (opening) {
    while (a === b) { a = rollDie(); b = rollDie(); }
    turn = a > b ? 1 : -1;
    notice = sideName(turn) + ' opens.';
  } else notice = '';
  available = rolled = expandRoll(a, b);
  phase = 'move';
  resetChoice();
  render();
}

function finish(winner, multiplier) {
  const points = cube * multiplier;
  score[winner] += points;
  const kind = multiplier === 3 ? 'Backgammon! ' : multiplier === 2 ? 'Gammon! ' : '';
  notice = kind + sideName(winner) + ' wins ' + points + (points === 1 ? ' point.' : ' points.');
  phase = 'won';
  resetChoice();
}

function moveChecker(move) {
  history.push({ board, available, notice, move });
  const hit = board.points[move.to] === -turn;
  board = play(board, turn, move);
  available = available.slice();
  available.splice(available.indexOf(move.die), 1);
  notice = sideName(turn) + ' ' + placeName(move.from) + ' → ' + placeName(move.to) + (hit ? ' · Hit!' : '.');
  resetChoice();
  if (board.off[turn] === 15) finish(turn, winMultiplier(board, turn));
  render();
}

function endTurn() {
  const summary = history.map(({ move }) => placeName(move.from) + '?' + placeName(move.to));
  notice = sideName(turn) + (summary.length ? ' ' + summary.join(', ') + '.' : ' passed.');
  turn *= -1;
  phase = 'roll';
  history = rolled = available = [];
  opening = false;
  resetChoice();
  render();
}

function canDouble() {
  return phase === 'roll' && (!owner || owner === turn);
}

function respond(accept) {
  if (accept) {
    owner = -turn;
    cube *= 2;
    phase = 'roll';
    notice = sideName(owner) + ' accepts.';
  } else finish(turn, 1);
  render();
}

function computerTurn() {
  return cpu && (phase === 'offer' ? turn === 1 : turn === -1);
}

function computerPlay() {
  if ($('options-modal').open || !computerTurn()) return;
  const normal = $('level').value === 'normal';
  if (phase === 'offer') {
    respond(!normal || advantage(board, -1) > -45);
  } else if (phase === 'roll') {
    if (normal && canDouble() && advantage(board, -1) > 32) {
      phase = 'offer';
      render();
    } else roll();
  } else if (phase === 'move') {
    if (!turns.length) return endTurn();
    const plan = normal ? bestTurn(turns, turn) : turns[Math.floor(Math.random() * turns.length)];
    moveChecker(plan.moves[0]);
  }
}

// Each step and Undo replace the board object. Selection changes can reuse
// the complete plans, which can number in the thousands on doubles.
let evaluatedBoard;
let turns = [];
let moves = [];
function updateMoves() {
  if (phase !== 'move') {
    evaluatedBoard = null;
    turns = [];
    moves = [];
  } else if (board !== evaluatedBoard) {
    evaluatedBoard = board;
    turns = legalTurns(board, turn, available);
    const unique = new Map();
    for (const plan of turns) {
      const move = plan.moves[0];
      unique.set(move.from + ':' + move.die, move);
    }
    moves = [...unique.values()];
  }
}

function select(point) {
  if (phase !== 'move' || computerTurn()) return;
  const options = moves.filter(move => move.from === selected && move.to === point);
  if (options.length) {
    moveChecker(options.find(move => move.die === preferred) ?? options[0]);
    return;
  }
  hint = null;
  selected = selected !== point && moves.some(move => move.from === point) ? point : null;
  render();
}

function drawPieces() {
  const interactive = phase === 'move' && !computerTurn();
  for (const { el, point, barSide } of places) {
    const count = barSide ? board.bar[barSide] : Math.abs(board.points[point]);
    const side = barSide || Math.sign(board.points[point]);
    const source = interactive && side === turn && moves.some(m => m.from === point);
    const target = interactive && moves.some(m => m.from === selected && m.to === point);
    const chosen = source && selected === point;
    el.classList.toggle('recent', !selected && history.at(-1)?.move.to === point);
    el.classList.toggle('suggested', hint?.to === point);
    el.classList.toggle('selected', chosen);
    el.classList.toggle('target', target);
    el.classList.toggle('playable', source && !selected && $('guides').checked);
    el.toggleAttribute('data-live', source || target);
    el.tabIndex = source || target ? 0 : -1;
    el.setAttribute('aria-disabled', String(!source && !target));
    el.setAttribute('aria-label', placeName(point) + (count ? ', ' + count + ' ' + sideName(side) : ', empty')
      + (target ? ', destination' : chosen ? ', selected' : ''));
    el.firstElementChild.textContent = barSide ? (count ? 'Bar' : '') : point;
    const stack = el.lastElementChild;
    const key = side + ':' + count;
    if (stack.dataset.key === key) continue;
    stack.dataset.key = key;
    stack.replaceChildren();
    const visible = Math.min(count, 5);
    for (let i = 0; i < visible; i++) {
      const piece = document.createElement('span');
      piece.className = 'disc ' + color(side);
      piece.style.setProperty('--i', i);
      if (i === visible - 1 && count > visible) piece.innerHTML = '<b>' + count + '</b>';
      stack.append(piece);
    }
  }
  for (const side of [1, -1]) {
    const row = $(color(side));
    row.classList.toggle('active', side === (phase === 'offer' ? -turn : turn));
    row.querySelector('.role').textContent = cpu ? (side === 1 ? 'You' : 'CPU') : '';
    row.querySelector('.score').textContent = score[side] + ' pts';
    row.querySelector('.pips-left').textContent = pips(board, side) + ' pips';
    const off = row.querySelector('.off');
    off.textContent = 'Off ' + board.off[side];
    off.disabled = !interactive || turn !== side || !moves.some(m => m.from === selected && m.to === OFF);
    off.classList.toggle('target', !off.disabled);
    off.setAttribute('aria-label', sideName(side) + ' bear off, ' + board.off[side] + ' off');
  }
}

function drawDice() {
  $('dice').replaceChildren();
  const left = available.slice();
  rolled.forEach((value, i) => {
    const die = document.createElement('button');
    const index = left.indexOf(value);
    const used = index < 0;
    if (!used) left.splice(index, 1);
    const side = opening ? (i ? -1 : 1) : turn;
    die.className = 'die ' + color(side);
    die.classList.toggle('used', used);
    die.classList.toggle('preferred', !used && value === preferred);
    die.setAttribute('aria-label', sideName(side) + ' die ' + value + (used ? ' used' : ''));
    for (const spot of spots[value]) {
      const pip = document.createElement('i');
      pip.style.gridArea = (1 + Math.floor(spot / 3)) + ' / ' + (spot % 3 + 1);
      die.append(pip);
    }
    if (!computerTurn() && !used && moves.some(m => m.die === value)) {
      die.classList.add('available');
      die.onclick = () => {
        preferred = preferred === value ? null : value;
        hint = null;
        render();
      };
    } else {
      die.tabIndex = -1;
      die.setAttribute('aria-disabled', 'true');
    }
    $('dice').append(die);
  });
}

function message() {
  if (phase === 'opening') return 'Roll one die each. The higher roll plays first.';
  if (phase === 'won') return notice;
  if (phase === 'offer') return sideName(turn) + ' offers ' + cube * 2 + '×. ' + sideName(-turn) + ' can take or pass.';
  if (phase === 'roll') return (notice ? notice + ' ' : '') + sideName(turn) + ' to roll.';
  if (!turns.length) return available.length ? sideName(turn) + ' has no legal moves. Pass the turn.' : notice + ' Turn complete.';
  if (hint) return 'Hint: ' + placeName(hint.from) + ' → ' + placeName(hint.to) + ' using ' + hint.die + '.';
  if (selected) return 'From ' + placeName(selected) + ' · Choose a highlighted destination.';
  const prompt = board.bar[turn] ? 'Enter from the bar.' : 'Choose a checker.';
  if (computerTurn()) return notice + ' Red is playing.';
  return (notice || sideName(turn) + ' to move.') + ' ' + prompt;
}

function render() {
  clearTimeout(timer);
  updateMoves();
  drawPieces();
  drawDice();
  $('cube').textContent = cube + '× ' + (owner ? sideName(owner) : 'Cube');
  $('direction').textContent = !turn ? '24 → 1' : turn === 1 ? '24 → 1' : '1 → 24';
  $('status').textContent = message();
  const busy = computerTurn() && phase !== 'won';
  const offer = phase === 'offer';
  $('action').textContent = busy ? 'Computer…' : ({
    opening: 'Opening roll', roll: 'Roll dice', move: available.length ? 'Pass turn' : 'End turn',
    offer: 'Take', won: 'Next Game',
  })[phase];
  if (turns.length && !busy) $('action').textContent = 'End turn';
  $('action').disabled = busy || turns.length > 0;
  $('double').textContent = offer ? 'Pass' : 'Double';
  $('double').disabled = busy || !(offer || canDouble());
  $('hint').disabled = busy || !turns.length;
  $('undo').disabled = busy || phase !== 'move' || !history.length;
  if (busy && !$('options-modal').open) timer = setTimeout(computerPlay, 670);
}

$('action').onclick = () => {
  if (phase === 'won') startGame();
  else if (phase === 'offer') respond(true);
  else if (phase === 'move') endTurn();
  else roll();
};
$('double').onclick = () => {
  if (phase === 'offer') respond(false);
  else {
    phase = 'offer';
    render();
  }
};
$('undo').onclick = () => {
  ({ board, available, notice } = history.pop());
  resetChoice();
  render();
};
$('hint').onclick = () => {
  hint = bestTurn(turns, turn).moves[0];
  selected = hint.from;
  preferred = hint.die;
  render();
};
$('new-game').onclick = () => {
  if ((phase === 'opening' && !score[1] && !score[-1]) || window.confirm('Reset the board and both scores?')) startGame(true);
};

function livePlace(el) {
  return el?.closest('.place[data-live], .off:not(:disabled)');
}

let drag = null;
$('table').addEventListener('pointerdown', event => {
  const el = livePlace(event.target);
  if (!el || event.button !== 0 || !event.isPrimary || el.classList.contains('target')) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: Number(el.dataset.place) };
});
document.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  if (!drag.piece) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
    selected = drag.from;
    hint = null;
    drawPieces();
    drag.piece = document.createElement('span');
    drag.piece.className = 'disc floating ' + color(turn);
    document.body.append(drag.piece);
  }
  drag.piece.style.left = event.clientX + 'px';
  drag.piece.style.top = event.clientY + 'px';
});

function stopDrag(event) {
  if (drag?.id !== event.pointerId) return;
  const piece = drag.piece;
  drag = null;
  if (!piece) return;
  piece.remove();
  if (event.type === 'pointerup') {
    const target = livePlace(document.elementFromPoint(event.clientX, event.clientY));
    if (target?.classList.contains('target')) select(Number(target.dataset.place));
    // Touch browsers may also synthesize a click on the starting checker.
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
  }
}
let suppressClick = false;
document.addEventListener('pointercancel', stopDrag);
document.addEventListener('pointerup', stopDrag);

$('table').addEventListener('click', event => {
  if (suppressClick) return;
  const el = livePlace(event.target);
  if (el) select(Number(el.dataset.place));
});

bindCardSettings({ storageKey: 'wingames.backgammon', onRedeal: () => startGame(true) });
$('opponent').onchange = () => { $('level').disabled = $('opponent').value === 'local'; };
$('guides').onchange = render;
$('options-modal').addEventListener('close', () => {
  $('level').disabled = !cpu;
  render();
});
startGame(true);
