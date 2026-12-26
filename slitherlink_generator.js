import { grid, inspect, solve } from './slitherlink_engine.js';

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Grow a connected region. Toggling the four edges of each added cell
// cancels shared sides. Reject additions that pinch or split its boundary.
function grow(board, random) {
  const cells = board.cells;
  const remaining = new Set(cells);
  const blank = '.'.repeat(cells.length);
  const marks = new Uint8Array(board.edges.length);
  for (let i = 0; i < cells.length * 0.61; i++) {
    let added = false;
    const candidates = shuffle([...remaining], random);
    // Favor narrow extensions for longer, more varied loops.
    if (i && random() < 0.7) {
      const shared = cell => cell.reduce((n, edge) => n + marks[edge], 0);
      candidates.sort((a, b) => shared(a) - shared(b));
    }
    for (const cell of candidates) {
      if (i && !cell.some(e => marks[e])) continue;
      for (const e of cell) marks[e] ^= 1;
      if (inspect(board, blank, marks).solved) {
        remaining.delete(cell);
        added = true;
        break;
      }
      for (const e of cell) marks[e] ^= 1;
    }
    if (!added) break;
  }
  if (marks.reduce((a, b) => a + b) < board.vertices.length * 0.66) return null;
  return cells.map(cell => cell.reduce((sum, e) => sum + marks[e], 0));
}

export const SIZES = [5, 7, 9, 10, 12, 15];

// Grades are based on search work after cell and vertex deductions, with
// lower clue density for harder puzzles. Easy requires no search at all.
const profiles = {
  easy:    { min: 1, max: 1, density: 0.85 },
  medium:  { min: 3, max: 15, density: 0.75 },
  hard:    { min: 17, max: 65, density: 0.68 },
  extreme: { min: 67, max: 500, density: 0.60 },
};

// The offline packs and the worker use the same deterministic clue removal.
// Stop only after reaching the search band or exhausting possible removals.
export function candidate(board, random, { min, max, density }) {
  const target = Math.floor(board.cells.length * density);
  const clues = grow(board, random);
  if (!clues) return null;
  let last = solve(board, clues.join(''), max);
  if (last.solutions !== 1 || last.exhausted) return null;
  let count = clues.length;
  for (const i of shuffle(clues.map((_, i) => i), random)) {
    const saved = clues[i];
    clues[i] = '.';
    const result = solve(board, clues.join(''), max);
    if (result.solutions !== 1 || result.exhausted) clues[i] = saved;
    else {
      count--;
      last = result;
    }
    if (count <= target && last.nodes >= min) break;
  }
  if (last.nodes < min) return null;
  return { clues: clues.join(''), solution: last.solution, count, target };
}

export function generate(size, level, seed) {
  if (!SIZES.includes(size) || !Object.hasOwn(profiles, level) ||
      !Number.isInteger(seed) || seed < 1 || seed > 0xffffffff) throw new Error('Invalid puzzle parameters');
  let state = seed;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const board = grid(size);
  for (let trial = 0; trial < 100; trial++) {
    const puzzle = candidate(board, random, profiles[level]);
    if (puzzle && puzzle.count <= puzzle.target + 2) {
      return { size, level, seed, clues: puzzle.clues, solution: puzzle.solution };
    }
  }
  throw new Error('No verified puzzle found. Try another seed.');
}
