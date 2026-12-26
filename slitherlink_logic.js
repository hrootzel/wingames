import { LINE, CROSS, EMPTY, constraints, inspect, rule } from './slitherlink_rules.js';

export const LEVELS = ['easy', 'medium', 'hard', 'extreme'];

// Cache geometry only. Every trial in a clue-removal pass uses the same grid.
const geometry = new WeakMap();
function topology(board) {
  if (geometry.has(board)) return geometry.get(board);
  const { cells, vertices, edges, size: n } = board;
  const outside = cells.length;
  const faces = edges.map(() => []);
  const corners = [];
  const adjacent = [];
  const neighbors = [];
  for (const [i, sides] of cells.entries()) {
    for (const e of sides) faces[e].push(i);
    const x = i % n, y = Math.floor(i / n);
    if (x + 1 < n) adjacent.push([i, i + 1, [sides[2], sides[3], cells[i + 1][3]]]);
    if (y + 1 < n) adjacent.push([i, i + n, [sides[0], sides[1], cells[i + n][1]]]);
    for (const v of [0, 1]) for (const h of [0, 1]) {
      const dot = (y + v) * (n + 1) + x + h;
      const near = [sides[v], sides[2 + h]];
      const far = [sides[1 - v], sides[3 - h]];
      const incoming = vertices[dot].filter(e => !near.includes(e));
      const diagonal = [];
      const dx = h ? 1 : -1, dy = v ? 1 : -1;
      for (let a = x + dx, b = y + dy; a >= 0 && a < n && b >= 0 && b < n; a += dx, b += dy) {
        diagonal.push(b * n + a);
      }
      corners.push({ i, near, far, incoming, diagonal });
    }
  }
  for (const pair of faces) if (pair.length === 1) pair.push(outside);
  for (const [i, sides] of cells.entries()) {
    neighbors.push(sides.map(e => faces[e].find(f => f !== i)));
  }
  const data = { faces, neighbors, corners, adjacent };
  geometry.set(board, data);
  return data;
}

function patterns(board, clues) {
  const { corners, adjacent } = topology(board);
  const basic = [], diagonal = [];
  // With only these two 3s the six-edge perimeter could itself be the
  // entire solution. Another 2 or 3 elsewhere rules out that exception.
  if (clues.replace(/[^23]/g, '').length > 2) {
    for (const [i, j, edges] of adjacent) {
      if (clues[i] === '3' && clues[j] === '3') {
        basic.push({ edges, value: LINE, text: 'Adjacent 3s need the shared edge and both parallel outer edges.', cells: [i, j] });
      }
    }
  }
  for (const { i, near, far, incoming, diagonal: ray } of corners) {
    const c = clues[i];
    if (c !== '1' && c !== '3') continue;
    // No external exit at a corner (including edges blocked by a zero).
    // Its two sides must be taken together or left out together.
    basic.push({
      edges: near, incoming, value: c === '3' ? LINE : CROSS, cells: [i],
      text: c === '3' ? 'No exit at this corner. A 3 must take both sides.' :
        'No exit at this corner. A 1 cannot take both sides.',
    });
    if (c !== '3') continue;
    let k = 0;
    while (clues[ray[k]] === '2') k++;
    if (clues[ray[k]] === '3') {
      diagonal.push({
        edges: far, value: LINE, cells: [i, ...ray.slice(0, k + 1)],
        text: k ? 'The diagonal 2s carry the single line between the 3s. Both far sides are needed.' :
          'Diagonal 3s each use one side at their shared dot, forcing the outer sides.',
      });
    }
    diagonal.push({ edges: far, incoming, value: LINE, cells: [i],
      text: 'A line enters this 3’s corner, leaving room for only one more. Both far sides are needed.' });
  }
  return { basic, diagonal };
}

// A component is a path until its two loose ends meet. Closing it is legal
// only if that closure would solve the entire board.
function paths(ctx) {
  const { board, marks, clues } = ctx;
  const parent = board.vertices.map((_, i) => i);
  function root(i) {
    while (parent[i] !== i) i = parent[i];
    return i;
  }
  let anyLine = -1;
  for (const [e, [a, b]] of board.edges.entries()) {
    if (marks[e] !== LINE) continue;
    anyLine = a;
    const u = root(a), v = root(b);
    if (u === v) {
      ctx.solved = inspect(board, clues, marks).solved;
      ctx.invalid = !ctx.solved;
      return;
    }
    parent[u] = v;
  }
  for (const [e, [a, b]] of board.edges.entries()) {
    if (marks[e] || root(a) !== root(b)) continue;
    marks[e] = LINE;
    const completes = inspect(board, clues, marks).solved;
    marks[e] = EMPTY;
    if (!completes) ctx.set(e, CROSS, 2, 'Joining these dots would close the loop too early.');
  }
  if (ctx.limit < 3 || ctx.total !== ctx.start || anyLine < 0) return;

  // Even with every undecided edge available, a disconnected pocket
  // cannot be part of a loop containing the lines already drawn.
  for (const [e, [a, b]] of board.edges.entries()) {
    if (marks[e] === EMPTY) parent[root(a)] = root(b);
  }
  const main = root(anyLine);
  for (const [e, [a]] of board.edges.entries()) {
    if (marks[e] !== CROSS && root(a) !== main) {
      ctx.set(e, CROSS, 3, 'This pocket cannot connect to the existing path.');
    }
  }
}

// Faces of the grid are inside or outside. A line changes color, a cross
// preserves it. Store relative colors in a disjoint-set forest with XOR parity.
function colorRegions(ctx) {
  const { board, marks, clues } = ctx;
  const { faces, neighbors } = topology(board);
  const parent = Array.from({ length: board.cells.length + 1 }, (_, i) => i);
  const flip = new Uint8Array(parent.length);
  function root(a) {
    const p = parent[a];
    if (p !== a) {
      parent[a] = root(p);
      flip[a] ^= flip[p];
    }
    return parent[a];
  }
  function join(a, b, parity) {
    const u = root(a), v = root(b);
    const delta = parity ^ flip[a] ^ flip[b];
    if (u === v) {
      if (delta) ctx.invalid = true;
      return false;
    }
    parent[u] = v;
    flip[u] = delta;
    return true;
  }
  for (let e = 0; e < marks.length; e++) {
    if (marks[e]) join(faces[e][0], faces[e][1], marks[e] === LINE ? 1 : 0);
  }
  function assign(text) {
    for (let e = 0; e < marks.length; e++) {
      if (marks[e]) continue;
      const [a, b] = faces[e];
      if (root(a) === root(b)) ctx.set(e, flip[a] === flip[b] ? CROSS : LINE, 3, text);
    }
  }
  assign('Trace the inside and outside regions. Only a line separates opposite colors.');
  // XOR of the four neighboring colors equals the clue modulo two:
  // the central color occurs four times and cancels.
  let changed;
  do {
    changed = false;
    for (let i = 0; i < clues.length; i++) {
      if (clues[i] === '.') continue;
      const [a, b, c, d] = neighbors[i];
      for (const [p, q, r, s] of [[a,b,c,d], [a,c,b,d], [a,d,b,c], [b,c,a,d], [b,d,a,c], [c,d,a,b]]) {
        if (root(p) === root(q)) {
          if (join(r, s, (Number(clues[i]) & 1) ^ flip[p] ^ flip[q])) changed = true;
          break;
        }
      }
    }
  } while (changed && !ctx.invalid);
  assign('Region parity: an odd clue needs an odd number of color changes, an even clue an even number.');
}

function propagate(problem, marks, limit, explain = false) {
  const { groups, basic, diagonal, board, clues } = problem;
  const counts = [0, 0, 0, 0];
  const ctx = {
    board, clues, marks, limit, counts, total: 0, start: 0, invalid: false, solved: false, first: null,
    set(edge, value, tier, text, cells) {
      if (marks[edge]) {
        if (marks[edge] !== value) ctx.invalid = true;
        return;
      }
      marks[edge] = value;
      counts[tier - 1]++;
      ctx.total++;
      if (explain && !ctx.first) ctx.first = { edge, value, text, cells, tier };
    },
  };
  function apply(patterns, tier) {
    for (const p of patterns) {
      if (p.incoming && (tier === 1 ? !p.incoming.every(e => marks[e] === CROSS)
        : !p.incoming.some(e => marks[e] === LINE))) continue;
      for (const e of p.edges) ctx.set(e, p.value, tier, p.text, p.cells);
    }
  }
  for (;;) {
    const start = ctx.total;
    ctx.start = start;
    for (const group of groups) {
      const forced = rule(group.edges, marks, group.target);
      if (forced < 0) { ctx.invalid = true; return ctx; }
      if (!forced) continue;
      const text = group.target === null ? 'Each dot needs zero or two lines.' :
        forced === LINE ? 'This clue needs all its remaining sides.' : 'This clue already has enough lines.';
      for (const e of group.edges) if (!marks[e]) ctx.set(e, forced, 1, text, group.cells);
    }
    apply(basic, 1);
    if (ctx.invalid || ctx.first) return ctx;
    if (ctx.total !== start) continue;
    if (!marks.includes(EMPTY)) {
      ctx.solved = inspect(board, clues, marks).solved;
      ctx.invalid = !ctx.solved;
      return ctx;
    }
    if (limit > 1) {
      apply(diagonal, 2);
      if (ctx.total === start) paths(ctx);
      if (ctx.solved || ctx.invalid || ctx.first) return ctx;
      if (ctx.total !== start) continue;
    }
    if (limit > 2) {
      colorRegions(ctx);
      if (ctx.invalid || ctx.first) return ctx;
      if (ctx.total !== start) continue;
    }
    return ctx;
  }
}

// Exact search uses the same sound deductions at each branch. It still
// counts complete loops independently and stops on a second solution.
export function deductions(board, clues) {
  const problem = prepare(board, clues);
  return marks => propagate(problem, marks, 3);
}

function prepare(board, clues) {
  const groups = constraints(board, clues);
  let g = 0;
  for (let i = 0; i < clues.length; i++) {
    if (clues[i] !== '.') groups[g++].cells = [i];
  }
  return { board, clues, groups, ...patterns(board, clues) };
}

// Assume one edge at a time. An assumption is discarded only if the
// lower-tier rules prove it impossible. No speculative mark is committed.
function contradiction(problem, marks, budget) {
  for (let e = 0; e < marks.length; e++) {
    if (marks[e]) continue;
    for (const value of [LINE, CROSS]) {
      if (--budget.left < 0) return null;
      const trial = marks.slice();
      trial[e] = value;
      if (propagate(problem, trial, 3).invalid) {
        return { edge: e, value: value === LINE ? CROSS : LINE, tier: 4,
          text: value === LINE ? 'A line here leads to a contradiction.' : 'Excluding this edge leads to a contradiction.' };
      }
    }
  }
  return null;
}

export function rate(board, clues, limit = 4, maxTrials = 100) {
  const problem = prepare(board, clues);
  const marks = new Uint8Array(board.edges.length);
  const budget = { left: maxTrials };
  const counts = [0, 0, 0, 0];
  for (;;) {
    const result = propagate(problem, marks, limit);
    result.counts.forEach((n, i) => counts[i] += n);
    if (result.invalid) return null;
    // If all lines form a complete loop, unused edges must be crosses.
    if (result.solved || inspect(board, clues, marks).solved) {
      const tier = counts.findLastIndex(n => n > 0) + 1;
      return { level: LEVELS[tier - 1], counts, solution: marks.map(v => v || CROSS) };
    }
    if (limit !== 4) return null;
    const step = contradiction(problem, marks, budget);
    if (!step) return null;
    marks[step.edge] = step.value;
    counts[3]++;
  }
}

export function hint(board, clues, marks, solution) {
  const error = marks.findIndex((v, i) => v && v !== solution[i]);
  if (error >= 0) return { edge: error, value: EMPTY, text: 'This mark conflicts with the solution. Clear it first.' };
  const problem = prepare(board, clues);
  const copy = Uint8Array.from(marks);
  const result = propagate(problem, copy, 3, true);
  if (result.first) return result.first;
  const step = contradiction(problem, copy, { left: 100 });
  if (step) return step;
  const edge = marks.findIndex((v, i) => !v && solution[i] === LINE);
  return edge < 0 ? null : { edge, value: LINE, text: 'The unique loop uses this edge.' };
}
