import { deductions } from './slitherlink_logic.js';
import { EMPTY, LINE, CROSS, count, connectivity, inspect, rule, constraints } from './slitherlink_rules.js';
export { grid, inspect, EMPTY, LINE, CROSS } from './slitherlink_rules.js';
export { hint } from './slitherlink_logic.js';

// Stop after two solutions. A search that reaches its budget never certifies
// uniqueness. The generator stores only puzzles verified within that budget.
export function solve(board, clues, budget = 10000) {
  return searchLoops(board, clues, budget, deductions(board, clues));
}

// sl1 uses the old traversal and node counts to reproduce shared seeds.
export function legacySolve(board, clues, budget) {
  return searchLoops(board, clues, budget, null);
}

function searchLoops(board, clues, budget, deduce) {
  const groups = constraints(board, clues);
  let nodes = 0, solutions = 0, solution = null;
  function search(marks) {
    if (solutions >= 2 || nodes > budget) return;
    nodes++;
    if (nodes > budget) return;
    if (deduce && deduce(marks).invalid) return;
    let changed;
    do {
      changed = false;
      for (const { edges, target } of groups) {
        const forced = rule(edges, marks, target);
        if (forced === -1) return;
        if (!forced) continue;
        for (const edge of edges) if (!marks[edge]) marks[edge] = forced;
        changed = true;
      }
    } while (changed);
    if (connectivity(board, marks).cycles) {
      if (inspect(board, clues, marks).solved) {
        solutions++;
        solution = marks.map(value => value || CROSS);
      }
      return;
    }
    // Branch on an edge shared by tight constraints.
    const weights = new Uint8Array(marks.length);
    let best = -1;
    for (const { edges, target } of groups) {
      const free = count(edges, marks, EMPTY);
      if (!free) continue;
      const weight = (target === null && !count(edges, marks, LINE)) ? 1 : 7 - free;
      for (const e of edges) {
        if (marks[e]) continue;
        weights[e] += weight;
        if (best === -1 || weights[e] > weights[best]) best = e;
      }
    }
    if (best < 0) return;
    for (const choice of [LINE, CROSS]) {
      const branch = marks.slice();
      branch[best] = choice;
      search(branch);
    }
  }
  search(new Uint8Array(board.edges.length));
  return { solution, solutions, nodes, exhausted: nodes > budget };
}
