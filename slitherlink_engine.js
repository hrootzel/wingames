// Edge states. Crosses are optional annotations, never part of the loop.
export const EMPTY = 0, LINE = 1, CROSS = 2;

export function grid(size) {
  const stride = size + 1;
  const vertices = Array.from({ length: stride * stride }, () => []);
  const edges = [], cells = [];
  function add(a, b) {
    vertices[a].push(edges.length);
    vertices[b].push(edges.length);
    edges.push([a, b]);
  }
  for (let row = 0; row <= size; row++) {
    for (let col = 0; col < size; col++) {
      const a = row * stride + col;
      add(a, a + 1);
    }
  }
  for (let row = 0; row < size; row++) {
    for (let col = 0; col <= size; col++) {
      const a = row * stride + col;
      add(a, a + stride);
      if (col < size) {
        const top = row * size + col;
        cells.push([top, top + size, edges.length - 1, edges.length]);
      }
    }
  }
  return { size, vertices, edges, cells };
}

function count(group, marks, value) {
  let n = 0;
  for (const e of group) if (marks[e] === value) n++;
  return n;
}

// A cycle cannot be extended without creating a branch. Union-find also
// distinguishes two disjoint closed loops from a single finished loop.
function connectivity({ edges, vertices }, marks) {
  const parent = vertices.map((_, i) => i);
  function root(v) {
    while (parent[v] !== v) v = parent[v];
    return v;
  }
  let lines = 0, cycles = 0, components = 0;
  for (let e = 0; e < edges.length; e++) {
    if (marks[e] !== LINE) continue;
    const [a, b] = edges[e];
    const u = root(a), v = root(b);
    lines++;
    if (u === v) cycles++;
    else parent[u] = v;
  }
  for (let v = 0; v < vertices.length; v++) {
    if (parent[v] === v && count(vertices[v], marks, LINE)) components++;
  }
  return { lines, cycles, components };
}

export function inspect(board, clues, marks) {
  const { lines, cycles, components } = connectivity(board, marks);
  const badCells = [], badDots = [], satisfied = [];
  board.cells.forEach((cell, i) => {
    if (clues[i] === '.') return;
    const target = Number(clues[i]);
    const n = count(cell, marks, LINE);
    if (n === target) satisfied.push(i);
    if (n > target || n + count(cell, marks, EMPTY) < target) badCells.push(i);
  });
  let open = false;
  board.vertices.forEach((edges, i) => {
    const degree = count(edges, marks, LINE);
    if (degree === 1) open = true;
    if (degree > 2 || (degree === 1 && !count(edges, marks, EMPTY))) badDots.push(i);
  });
  const solved = cycles === 1 && components === 1 && !open &&
    !badDots.length && satisfied.length === clues.replaceAll('.', '').length;
  return { solved, lines, badCells, badDots, satisfied, premature: cycles > 0 && !solved };
}

// A cell needs exactly its clue. A dot needs either zero or two lines.
// Return a forced mark, a contradiction, or an unresolved constraint.
function rule(group, marks, target) {
  const n = count(group, marks, LINE);
  const free = count(group, marks, EMPTY);
  if (target === null) {
    if (!n) return free === 1 ? CROSS : EMPTY;
    target = 2;
  }
  if (n > target || n + free < target) return -1;
  if (!free) return EMPTY;
  if (n === target) return CROSS;
  return n + free === target ? LINE : EMPTY;
}

function constraints(board, clues) {
  const groups = [];
  board.cells.forEach((edges, i) => {
    if (clues[i] !== '.') groups.push({ edges, target: Number(clues[i]) });
  });
  for (const edges of board.vertices) groups.push({ edges, target: null });
  return groups;
}

// Stop after two solutions. A search that reaches its budget never certifies
// uniqueness. The generator stores only puzzles verified within that budget.
export function solve(board, clues, budget = 10000) {
  const groups = constraints(board, clues);
  let nodes = 0, solutions = 0, solution = null;
  function search(marks) {
    if (solutions >= 2 || nodes > budget) return;
    nodes++;
    if (nodes > budget) return;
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

export function hint(board, clues, marks, solution) {
  const error = marks.findIndex((v, i) => v && v !== solution[i]);
  if (error >= 0) return { edge: error, value: EMPTY, text: 'This mark conflicts with the solution. Clear it first.' };
  for (const { edges, target } of constraints(board, clues)) {
    const forced = rule(edges, marks, target);
    if (forced <= 0) continue;
    const edge = edges.find(e => !marks[e]);
    const text = target === null
      ? 'Each dot must have zero or two lines.'
      : forced === LINE ? 'This ' + target + ' needs all its remaining edges.' : 'This ' + target + ' already has enough lines.';
    return { edge, value: forced, text };
  }
  // At a corner the two incident edges must be used together.
  for (const dot of board.vertices) {
    if (dot.length !== 2 || marks[dot[0]] || marks[dot[1]]) continue;
    const i = board.cells.findIndex(cell => cell.includes(dot[0]) && cell.includes(dot[1]));
    if (clues[i] === '3' || clues[i] === '1') {
      const value = clues[i] === '3' ? LINE : CROSS;
      return { edge: dot[0], value, text: 'A corner ' + clues[i] +
        (value === LINE ? ' needs both outer edges.' : ' cannot use either outer edge.') };
    }
  }
  const edge = marks.findIndex((v, i) => !v && solution[i] === LINE);
  return edge < 0 ? null : { edge, value: LINE, text: 'The unique loop uses this edge.' };
}
