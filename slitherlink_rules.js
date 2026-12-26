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

export function count(group, marks, value) {
  let n = 0;
  for (const e of group) if (marks[e] === value) n++;
  return n;
}

// A cycle cannot be extended without creating a branch. Union-find also
// distinguishes two disjoint closed loops from a single finished loop.
export function connectivity({ edges, vertices }, marks) {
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
export function rule(group, marks, target) {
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

export function constraints(board, clues) {
  const groups = [];
  board.cells.forEach((edges, i) => {
    if (clues[i] !== '.') groups.push({ edges, target: Number(clues[i]) });
  });
  for (const edges of board.vertices) groups.push({ edges, target: null });
  return groups;
}
