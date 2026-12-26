import { bindCardSettings, writeSetting } from './card_settings.js';
import { RESERVE, deal, act, legalMoves, recommend, ends, isMatador } from './dominoes_engine.js';

const $ = id => document.getElementById(id);
const spots = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const endName = end => end === 0 ? 'A' : 'B';
const tileName = tile => tile.join('–');
const styleName = mode => mode === 'matador' ? 'Matador' : 'Traditional';
let state, local, round, covered, choice, preferredEnd, hint, latest, message, timer;
let requestedMode;
const name = player => local ? 'Player ' + (player + 1) : player ? 'Computer' : 'You';
const cpuTurn = () => !local && state.turn === 1 && !state.result;

function button(text, fn) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = text;
  el.onclick = fn;
  return el;
}

function tileElement(tile) {
  const el = document.createElement('span');
  el.className = 'tile';
  if (state.mode === 'matador' && isMatador(tile)) el.classList.add('wild');
  for (const value of tile) {
    const half = document.createElement('span');
    half.className = 'half';
    for (const pos of spots[value]) {
      const pip = document.createElement('i');
      pip.style.gridArea = (1 + Math.floor(pos / 3)) + ' / ' + (pos % 3 + 1);
      half.append(pip);
    }
    el.append(half);
  }
  return el;
}

// Compare folds in tile-width units. Traditional doubles stand across the
// chain. Matador doubles stay in line. Each extra row reverses direction.
function layout(width, height) {
  const sizes = state.chain.map(([a, b]) => state.mode === 'traditional' && a === b ? 1 : 2);
  let best = { unit: 0 };
  for (let columns = 1; columns <= sizes.length; columns++) {
    const rows = [];
    for (let i = 0; i < sizes.length; i += columns) {
      const row = sizes.slice(i, i + columns);
      const length = row.reduce((sum, n) => sum + n, 0) + (row.length - 1) * 0.12;
      rows.push({ length, sizes: row });
    }
    const span = Math.max(...rows.map(row => row.length));
    const unit = Math.min(62, (width - 68) / span, (height - 10) / (rows.length * 2.35));
    if (unit >= best.unit) best = { rows, unit, span };
  }
  return best;
}

function drawTrain() {
  const train = $('train');
  train.replaceChildren();
  $('empty').hidden = !!state.chain.length;
  if (!state.chain.length) return;
  const width = train.clientWidth;
  const height = train.clientHeight;
  if (width < 70 || !height) return;
  const { rows, unit, span } = layout(width, height);
  const links = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  links.setAttribute('class', 'links');
  links.setAttribute('aria-hidden', 'true');
  train.append(links);
  let index = 0;
  let previous;
  const markers = [];
  rows.forEach((row, i) => {
    const dir = i % 2 ? -1 : 1;
    const y = height / 2 + (i - (rows.length - 1) / 2) * unit * 2.35;
    let x = (width - dir * span * unit) / 2;
    if (i === 0) markers.push([x - 17, y]);
    if (previous) {
      const edge = x - dir * Math.min(24, unit);
      const line = document.createElementNS(links.namespaceURI, 'path');
      line.setAttribute('d', 'M' + previous.x + ' ' + previous.y + ' C' + edge + ' ' + previous.y + ' ' + edge + ' ' + y + ' ' + x + ' ' + y);
      links.append(line);
    }
    for (const size of row.sizes) {
      const tile = state.chain[index];
      const el = tileElement(tile);
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', tileName(tile));
      el.classList.toggle('latest', tile === latest);
      el.style.width = unit + 'px';
      el.style.left = x + dir * size * unit / 2 + 'px';
      el.style.top = y + 'px';
      const rotation = size === 1 ? 0 : -90 * dir;
      el.style.transform = 'translate(-50%, -50%) rotate(' + rotation + 'deg)';
      train.append(el);
      x += dir * (size + 0.12) * unit;
      index++;
    }
    previous = { x: x - dir * 0.12 * unit, y };
    if (i === rows.length - 1) markers.push([previous.x + dir * 17, y]);
  });
  const moves = chosenMoves();
  markers.forEach(([x, y], end) => {
    const options = moves.filter(m => m.end === end);
    const marker = button(endName(end), () => {
      if (options.length === 1) perform(options[0]);
      else {
        preferredEnd = preferredEnd === end ? null : end;
        hint = null;
        render();
      }
    });
    marker.className = 'marker';
    marker.dataset.end = end;
    marker.disabled = !options.length;
    marker.setAttribute('aria-label', 'End ' + endName(end) + ', ' + ends(state.chain)[end]);
    marker.style.left = x + 'px';
    marker.style.top = y + 'px';
    train.append(marker);
  });
}

function resetChoice() {
  choice = preferredEnd = hint = null;
}

function start(newMatch) {
  clearTimeout(timer);
  local = $('opponent').value === 'local';
  round = newMatch ? 1 : round + 1;
  state = deal($('mode').value, newMatch ? null : state);
  covered = local;
  latest = null;
  message = '';
  resetChoice();
  $('traditional').setAttribute('aria-pressed', state.mode === 'traditional');
  $('matador').setAttribute('aria-pressed', state.mode === 'matador');
  const matador = state.mode === 'matador';
  $('rule').textContent = matador ? 'Touching ends total 7. Gold tiles are wild.' : 'Match equal ends, including blanks.';
  $('empty').querySelector('.emblem').replaceChildren(tileElement(matador ? [2, 5] : [2, 4]), tileElement(matador ? [0, 0] : [4, 6]));
  render();
}

function perform(action) {
  const player = state.turn;
  if (!act(state, action)) return;
  if (action === 'draw') {
    message = player === 1 && !local ? 'Computer drew a tile.' : 'Drew ' + tileName(state.hands[player].at(-1)) + '.';
  } else {
    if (action === 'pass') message = name(player) + ' passed.';
    else {
      latest = action.tile;
      message = name(player) + ' played ' + tileName(latest) + (action.end === null ? '.' : ' on ' + endName(action.end) + '.');
    }
    covered = local && !state.result;
  }
  resetChoice();
  render();
}

function chosenMoves() {
  if (choice === null) return [];
  return legalMoves(state).filter(move => move.index === choice);
}

function choose(index) {
  const previous = choice;
  resetChoice();
  if (index !== previous) choice = index;
  render();
  $('hand').children[index]?.focus({ preventScroll: true });
}

function drawChoices() {
  const choices = $('choices');
  choices.replaceChildren();
  const moves = chosenMoves();
  if (state.result || covered) {
    const action = button(covered ? 'Show my tiles' : state.result.match ? 'New Match' : 'Next Round', () => {
      if (covered) {
        covered = false;
        render();
      } else start(state.result.match);
    });
    action.className = 'primary';
    choices.append(action);
    return;
  }
  const open = ends(state.chain);
  if (!open.length && moves.length) {
    const lead = button('Play ' + tileName(moves[0].tile), () => perform(moves[0]));
    lead.className = 'primary';
    choices.append(lead);
  }
  open.forEach((value, end) => {
    if (preferredEnd !== null && preferredEnd !== end) return;
    const options = moves.filter(m => m.end === end);
    const label = endName(end) + ' · ';
    if (!options.length) {
      const el = button(label + value, null);
      el.dataset.end = end;
      el.disabled = true;
      choices.append(el);
    }
    for (const move of options) {
      const text = options.length > 1
        ? endName(end) + ' → ' + move.tile[end]
        : label + value + ' → ' + move.tile[end];
      const el = button(text, () => perform(move));
      el.setAttribute('aria-label', 'Play on ' + endName(end) + ', leaving ' + move.tile[end]);
      el.dataset.end = end;
      if (hint?.end === end && hint.tile[end] === move.tile[end]) el.className = 'suggested';
      choices.append(el);
    }
  });
}

function drawHand(moves) {
  const hand = $('hand');
  hand.replaceChildren();
  hand.classList.toggle('covered', covered);
  const player = local ? state.turn : 0;
  const tiles = state.hands[player];
  $('hand-title').textContent = covered ? 'Hand hidden' : state.result ? 'Remaining tiles' :
    (local ? name(player) : 'Your hand') + ' · ' + tiles.length;
  if (covered) {
    hand.textContent = 'Pass the device to ' + name(player) + '.';
    return;
  }
  if (state.result) {
    state.hands.forEach((tilesLeft, i) => {
      if (!tilesLeft.length) return;
      const label = document.createElement('strong');
      label.textContent = name(i);
      hand.append(label, ...tilesLeft.map(tileElement));
    });
    return;
  }
  tiles.forEach((tile, index) => {
    const el = button('', () => choose(index));
    el.className = 'rack-tile';
    el.setAttribute('aria-label', 'Tile ' + tileName(tile) + (state.mode === 'matador' && isMatador(tile) ? ', matador' : ''));
    el.setAttribute('aria-pressed', choice === index);
    const playable = moves.some(m => m.index === index);
    el.disabled = cpuTurn() || (!playable && $('guides').checked);
    el.append(tileElement(tile));
    hand.append(el);
  });
}

function status(moves) {
  if (state.result) {
    const { totals, winner, points, blocked, match } = state.result;
    const outcome = winner === null ? 'Tie.' : name(winner) + ' +' + points + (match ? ' · Match won!' : '.');
    return (blocked ? 'Blocked' : 'Round over') + ' · ' + totals.join(' vs ') + ' pips. ' + outcome;
  }
  if (covered) return message + ' ' + name(state.turn) + ' is next.';
  if (cpuTurn()) return message + ' Computer is thinking…';
  if (hint) return 'Hint: play ' + tileName(state.hands[state.turn][choice]) + (hint.end === null ? ' to open.' : ' on ' + endName(hint.end) + ', leaving ' + hint.tile[hint.end] + '.');
  if (choice !== null) {
    if (!chosenMoves().length) return 'That tile cannot play on either end.';
    if (!state.chain.length) return 'Play the selected tile to open the round.';
    if (chosenMoves().length > 2) return 'Matador · Choose an end → number to leave open.';
    return 'Choose a highlighted end for ' + tileName(state.hands[state.turn][choice]) + '.';
  }
  if (!moves.length) return message + (state.stock.length > RESERVE ? ' No match. Draw another tile.' : ' No match. Pass your turn.');
  if (!state.chain.length) return 'Choose a tile from your hand.';
  return message + (state.mode === 'matador' ? ' Make 7 or play gold.' : ' Match an open end.');
}

function render() {
  clearTimeout(timer);
  const moves = legalMoves(state);
  $('round').textContent = 'Round ' + round;
  document.querySelectorAll('.player').forEach((el, i) => {
    el.querySelector('strong').textContent = name(i);
    const count = state.hands[i].length;
    el.querySelector('span').textContent = count + (count === 1 ? ' tile' : ' tiles');
    el.querySelector('b').textContent = state.scores[i];
    el.classList.toggle('active', i === (state.result ? state.result.winner : state.turn));
  });
  $('opening').textContent = covered || cpuTurn() ? name(state.turn) + ' opens' : 'Your opening tile';
  $('status').textContent = status(moves);
  const locked = covered || cpuTurn() || !!state.result;
  $('hint').disabled = locked || !moves.length;
  const canDraw = state.stock.length > RESERVE;
  $('draw').textContent = canDraw ? 'Draw · ' + state.stock.length : 'Pass';
  $('draw').disabled = locked || !state.chain.length || (!canDraw && moves.length > 0);
  drawTrain();
  drawChoices();
  drawHand(moves);
  if (cpuTurn() && !document.querySelector('dialog[open]')) {
    timer = setTimeout(() => perform(recommend(state)), 740);
  }
}

$('draw').onclick = () => perform(state.stock.length > RESERVE ? 'draw' : 'pass');
$('hint').onclick = () => {
  hint = recommend(state);
  choice = hint.index;
  preferredEnd = null;
  render();
};
$('guides').onchange = render;
bindCardSettings({ storageKey: 'wingames.dominoes', onRedeal: () => start(true) });
$('options').addEventListener('click', () => clearTimeout(timer));
$('options-modal').addEventListener('close', render);

function requestMatch(mode) {
  requestedMode = mode;
  if (!state.chain.length && round === 1) return resetMatch();
  clearTimeout(timer);
  $('warning').textContent = 'Starting ' + styleName(mode) + ' resets this match and both scores.';
  $('restart').returnValue = '';
  $('restart').showModal();
}
function resetMatch() {
  $('mode').value = requestedMode;
  writeSetting('wingames.dominoes', JSON.stringify({
    mode: requestedMode, opponent: $('opponent').value, guides: $('guides').checked,
  }));
  start(true);
}
$('restart').addEventListener('close', () => {
  if ($('restart').returnValue === 'start') resetMatch();
  else render();
});
$('new-game').onclick = () => requestMatch(state.mode);
for (const mode of ['traditional', 'matador']) {
  $(mode).onclick = () => { if (mode !== state.mode) requestMatch(mode); };
}
new ResizeObserver(drawTrain).observe($('board'));
start(true);
