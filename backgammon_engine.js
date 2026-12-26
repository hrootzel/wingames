// Positive checkers move from point 24 to 1. Negative checkers go the other way.
// In move records 25 means the bar and 0 means borne off, for either player.
export const BAR = 25;
export const OFF = 0;

export function initialBoard() {
  const points = Array(25).fill(0);
  for (const [point, count] of [[24, 2], [13, 5], [8, 3], [6, 5]]) {
    points[point] = count;
    points[25 - point] = -count;
  }
  return { points, bar: { 1: 0, '-1': 0 }, off: { 1: 0, '-1': 0 } };
}

function pointAt(distance, side) {
  return side === 1 ? distance : 25 - distance;
}

export function pips(board, side) {
  let total = board.bar[side] * 25;
  for (let d = 1; d <= 24; d++) {
    total += d * Math.max(0, board.points[pointAt(d, side)] * side);
  }
  return total;
}

function farthest(board, side) {
  if (board.bar[side]) return BAR;
  for (let d = 24; d > 0; d--) {
    if (board.points[pointAt(d, side)] * side > 0) return d;
  }
  return 0;
}

function steps(board, side, die) {
  const moves = [];
  const last = farthest(board, side);
  for (let d = last; d > 0; d--) {
    const from = d === BAR ? BAR : pointAt(d, side);
    if (from !== BAR && board.points[from] * side <= 0) continue;
    if (d <= die) {
      if (last <= 6 && (d === die || d === last)) moves.push({ from, to: OFF, die });
      continue;
    }
    const to = pointAt(d - die, side);
    if (board.points[to] * side >= -1) moves.push({ from, to, die });
    if (from === BAR) break;
  }
  return moves;
}

// Moves are picked from legalTurns. Never mutate a saved position (Undo).
export function play(board, side, { from, to }) {
  const points = board.points.slice();
  const bar = { ...board.bar };
  const off = { ...board.off };
  if (from === BAR) bar[side]--;
  else points[from] -= side;
  if (to === OFF) off[side]++;
  else {
    if (points[to] === -side) {
      bar[-side]++;
      points[to] = 0;
    }
    points[to] += side;
  }
  return { points, bar, off };
}

export function expandRoll(a, b) {
  return a === b ? [a, a, a, a] : [a, b];
}

// Enumerate both die orders. Keep only complete plays using the most dice,
// breaking a one-die tie in favor of the higher roll. [] means a forced pass.
export function legalTurns(board, side, dice) {
  let best = 0;
  let turns = [];
  function visit(position, left, moves) {
    let extended = false;
    for (const die of new Set(left)) {
      const rest = left.slice();
      rest.splice(rest.indexOf(die), 1);
      for (const move of steps(position, side, die)) {
        extended = true;
        visit(play(position, side, move), rest, [...moves, move]);
      }
    }
    if (extended || !moves.length) return;
    const priority = moves.length === 1 ? moves[0].die : moves.length * 10;
    if (priority < best) return;
    if (priority > best) {
      turns = [];
      best = priority;
    }
    turns.push({ moves, board: position });
  }
  visit(board, dice, []);
  return turns;
}

export function winMultiplier(board, winner) {
  if (board.off[-winner]) return 1;
  if (board.bar[-winner]) return 3;
  for (let d = 1; d <= 6; d++) {
    if (board.points[pointAt(d, winner)] * winner < 0) return 3;
  }
  return 2;
}

// Compare complete turns. Once the armies have passed, blocking and blot
// exposure no longer matter and the priority is a fast, even bear-off.
export function advantage(board, side) {
  const race = farthest(board, side) + farthest(board, -side) <= 25;
  function value(s) {
    let score = -pips(board, s) + board.off[s] * 2;
    if (!race) score -= board.bar[s] * 10;
    let prime = 0;
    for (let d = 1; d <= 24; d++) {
      const count = board.points[pointAt(d, s)] * s;
      if (race) {
        if (count > 3) score -= (count - 3) * 0.7;
        continue;
      }
      prime = count >= 2 ? prime + 1 : 0;
      if (prime) score += (d <= 6 ? 5 : 2) + 1.5 * prime;
      if (count === 1) {
        // Direct shots from an opposing checker or the bar.
        let exposed = d <= 6 && board.bar[-s] > 0;
        for (let step = 1; !exposed && step <= Math.min(d - 1, 6); step++) {
          exposed = board.points[pointAt(d - step, s)] * s < 0;
        }
        if (exposed) score -= 4 + (25 - d) * 0.35;
      }
    }
    return score;
  }
  return value(side) - value(-side);
}

export function bestTurn(turns, side) {
  let best = null;
  let rating = -Infinity;
  for (const turn of turns) {
    const score = turn.board.off[side] === 15 ? Infinity : advantage(turn.board, side);
    if (score > rating) {
      best = turn;
      rating = score;
    }
  }
  return best;
}
