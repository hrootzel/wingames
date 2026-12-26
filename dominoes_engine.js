// Hands contain unordered [low, high] pairs. Chain pairs always run from A to B,
// regardless of how the board folds them to fit the screen.
export const TARGET = 100;
export const RESERVE = 2;
export const isMatador = ([a, b]) => a + b === 7 || a + b === 0;
export const pipCount = hand => hand.reduce((n, [a, b]) => n + a + b, 0);

export function deal(mode = 'traditional', previous = null, random = Math.random) {
  const tiles = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) tiles.push([a, b]);
  }
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  const leader = previous ? 1 - previous.leader : 0;
  return {
    mode, leader, turn: leader, passes: 0, chain: [], result: null,
    scores: previous ? [...previous.scores] : [0, 0],
    hands: [tiles.splice(0, 7), tiles.splice(0, 7)], stock: tiles,
  };
}

export function ends(chain) {
  return chain.length ? [chain[0][0], chain.at(-1)[1]] : [];
}

export function legalMoves({ mode, hands, turn, chain, result }) {
  if (result) return [];
  const open = ends(chain);
  const moves = [];
  hands[turn].forEach(([a, b], index) => {
    if (!open.length) {
      moves.push({ index, end: null, tile: [a, b] });
      return;
    }
    const wild = mode === 'matador' && isMatador([a, b]);
    const orientations = a === b ? [[a, b]] : [[a, b], [b, a]];
    open.forEach((value, end) => {
      for (const tile of orientations) {
        const touching = tile[1 - end];
        if (wild || (mode === 'matador' ? touching + value === 7 : touching === value)) {
          moves.push({ index, end, tile });
        }
      }
    });
  });
  return moves;
}

function settle(state) {
  const totals = state.hands.map(pipCount);
  const points = Math.abs(totals[0] - totals[1]);
  const out = state.hands.findIndex(hand => !hand.length);
  const winner = out >= 0 ? out : !points ? null : totals[0] < totals[1] ? 0 : 1;
  if (winner !== null) state.scores[winner] += points;
  state.result = { winner, points, totals, blocked: out < 0, match: Math.max(...state.scores) >= TARGET };
}

// One action at a time, so a player who draws can inspect the new tile.
// Voluntary draws are allowed, including when saving a matador for later.
export function act(state, action) {
  if (state.result) return false;
  const hand = state.hands[state.turn];
  if (action === 'draw') {
    if (!state.chain.length || state.stock.length <= RESERVE) return false;
    hand.push(state.stock.pop());
    return true;
  }
  const moves = legalMoves(state);
  if (action === 'pass') {
    if (moves.length || state.stock.length > RESERVE) return false;
    state.passes++;
  } else {
    const move = moves.find(m => m.index === action.index && m.end === action.end &&
      m.tile[0] === action.tile[0] && m.tile[1] === action.tile[1]);
    if (!move) return false;
    hand.splice(move.index, 1);
    if (move.end === 0) state.chain.unshift(move.tile);
    else state.chain.push(move.tile);
    state.passes = 0;
  }
  if (!hand.length || state.passes === 2) settle(state);
  else state.turn = 1 - state.turn;
  return true;
}

// The computer and hints only inspect the active hand and public information.
export function recommend(state) {
  const moves = legalMoves(state);
  if (!moves.length) return state.stock.length > RESERVE ? 'draw' : 'pass';
  const hand = state.hands[state.turn];
  let best, highest = -Infinity;
  for (const move of moves) {
    const chain = move.end === 0 ? [move.tile, ...state.chain] : [...state.chain, move.tile];
    const remaining = hand.filter((_, i) => i !== move.index);
    const replies = legalMoves({ mode: state.mode, chain, hands: [remaining], turn: 0 });
    const flexibility = new Set(replies.map(m => m.index)).size;
    let value = pipCount([move.tile]) + flexibility * 3 + replies.length * 0.25;
    if (state.mode === 'matador' && isMatador(move.tile)) value -= 8;
    if (move.tile[0] === move.tile[1]) value += 2;
    if (value > highest) {
      highest = value;
      best = move;
    }
  }
  return best;
}
