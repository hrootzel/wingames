import { LEVELS, rate } from './slitherlink_logic.js';
import { grid, inspect, solve, legacySolve } from './slitherlink_engine.js';

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Grow a connected region. Toggling the four edges of each added cell
// cancels shared sides. Reject additions that pinch or split its boundary.
function grow(board, random, area = 0.61, narrow = 0.7, coverage = 0.66) {
  const cells = board.cells;
  const remaining = new Set(cells);
  const blank = '.'.repeat(cells.length);
  const marks = new Uint8Array(board.edges.length);
  for (let i = 0; i < cells.length * area; i++) {
    let added = false;
    const candidates = shuffle([...remaining], random);
    // Favor narrow extensions for longer, more varied loops.
    if (i && random() < narrow) {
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
  if (marks.reduce((a, b) => a + b) < board.vertices.length * coverage) return null;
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
  let last = legacySolve(board, clues.join(''), max);
  if (last.solutions !== 1 || last.exhausted) return null;
  let count = clues.length;
  for (const i of shuffle(clues.map((_, i) => i), random)) {
    const saved = clues[i];
    clues[i] = '.';
    const result = legacySolve(board, clues.join(''), max);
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

export function generate(size, level, seed, version = 2) {
  if (!SIZES.includes(size) || !Object.hasOwn(profiles, level) ||
      !Number.isInteger(seed) || seed < 1 || seed > 0xffffffff) throw new Error('Invalid puzzle parameters');
  let state = seed;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const board = grid(size);
  if (version === 2) return generateV2(board, level, seed, random);
  if (version !== 1) throw new Error('Invalid generator version');
  // Preserve the sl1 random stream, solver budgets and clue order verbatim.
  for (let trial = 0; trial < 100; trial++) {
    const puzzle = candidate(board, random, profiles[level]);
    if (puzzle && puzzle.count <= puzzle.target + 2) {
      return { size, level, seed, version, clues: puzzle.clues, solution: puzzle.solution };
    }
  }
  throw new Error('No verified puzzle found. Try another seed.');
}
﻿
// Soft targets in percent, indexed by LEVELS. A valid proof takes priority
// over a particular clue count, especially on small boards.
const densities = {
  5: [60, 56, 48, 44], 7: [56, 50, 46, 42], 9: [54, 49, 45, 41],
  10: [52, 48, 44, 40], 12: [51, 47, 43, 39], 15: [50, 46, 42, 38],
};

function neighborhoods(n) {
  const blocks = [], rows = [], quadrants = [[], [], [], []];
  for (let i = 0; i < n * n; i++) {
    const x = i % n, y = Math.floor(i / n);
    if (x + 1 < n && y + 1 < n) blocks.push([i, i + 1, i + n, i + n + 1]);
    if (x + 3 < n) rows.push([i, i + 1, i + 2, i + 3]);
    if (y + 3 < n) rows.push([i, i + n, i + 2*n, i + 3*n]);
    quadrants[(x < n / 2 ? 0 : 1) + (y < n / 2 ? 0 : 2)].push(i);
  }
  return { blocks, rows, quadrants };
}

// Recompute after each removal. Prefer a clue that breaks several clusters,
// then long runs and dense quadrants. Shuffled order breaks ties.
function crowded(clues, pending, regions) {
  const weights = new Float32Array(clues.length);
  for (const groups of [regions.blocks, regions.rows, regions.quadrants]) {
    for (const group of groups) {
      let filled = 0;
      for (const i of group) if (clues[i] !== '.') filled++;
      const weight = groups === regions.quadrants ? filled / group.length :
        filled < group.length ? 0 : groups === regions.blocks ? 8 : 1;
      if (weight) for (const i of group) weights[i] += weight;
    }
  }
  let best = -1;
  for (const i of pending) if (best < 0 || weights[i] > weights[best]) best = i;
  return best;
}

function quality(clues, regions, target, counts) {
  const density = group => group.filter(i => clues[i] !== '.').length / group.length;
  const spread = regions.quadrants.map(density);
  const full = regions.blocks.filter(g => density(g) === 1).length;
  const empty = regions.blocks.filter(g => density(g) === 0).length;
  const runs = regions.rows.filter(g => density(g) === 1).length;
  const distance = Math.abs(clues.replaceAll('.', '').length - target);
  return 4 * full + runs + empty + distance * 2 + 10 * (Math.max(...spread) - Math.min(...spread))
    + counts[3];
}

function generateV2(board, level, seed, random) {
  const size = board.size;
  const regions = neighborhoods(size);
  const tier = LEVELS.indexOf(level) + 1;
  const target = Math.round(size * size * densities[size][tier - 1] / 100);
  let best, accepted = 0;
  for (let trial = 0; trial < 80 && accepted < 2; trial++) {
    const clues = grow(board, random, .48 + random() * .17, .28 + random() * .64, .56);
    if (!clues) continue;
    const pending = new Set(shuffle(clues.map((_, i) => i), random));
    const deferred = [];
    let count = clues.length;
    let proof = rate(board, clues.join(''), Math.min(tier, 3));
    if (!proof) continue;
    function remove(i, limit) {
      const old = clues[i];
      clues[i] = '.';
      const result = rate(board, clues.join(''), limit, 32);
      if (!result || (proof.level === level && result.level !== level)) {
        clues[i] = old;
        return false;
      }
      proof = result;
      count--;
      return true;
    }
    // Thin dense regions in batches while the board has many spare clues.
    // If a batch goes too far, retry those cells separately.
    while (count > clues.length * .72 && pending.size >= 8) {
      const batch = [];
      for (let k = 0; k < 8; k++) {
        const i = crowded(clues, pending, regions);
        pending.delete(i);
        batch.push([i, clues[i]]);
        clues[i] = '.';
      }
      const result = rate(board, clues.join(''), Math.min(tier, 3));
      if (result) {
        proof = result;
        count -= batch.length;
      } else {
        for (const [i, v] of batch) clues[i] = v;
        for (const [i] of batch) if (!remove(i, Math.min(tier, 3))) deferred.push(i);
      }
    }
    while (pending.size && (count > target || proof.level !== level)) {
      const i = crowded(clues, pending, regions);
      pending.delete(i);
      if (!remove(i, Math.min(tier, 3))) deferred.push(i);
    }
    // Keep trial deductions off the hot path. Only revisit blocked removals
    // once simpler techniques have reached their limit.
    if (tier === 4) {
      for (const i of deferred) {
        if (remove(i, 4) && (count <= target || proof.counts[3] >= 2)) break;
      }
    }
    if (proof.level !== level) continue;
    const text = clues.join('');
    const score = quality(text, regions, target, proof.counts);
    if (best && score >= best.score) {
      accepted++;
      continue;
    }
    const verified = solve(board, text, 2000);
    if (verified.exhausted || verified.solutions !== 1 ||
        !proof.solution.every((v, i) => v === verified.solution[i])) continue;
    accepted++;
    best = { score, clues: text, solution: proof.solution };
  }
  if (!best) throw new Error('No verified puzzle found. Try another seed.');
  return { size, level, seed, version: 2, clues: best.clues, solution: best.solution };
}
