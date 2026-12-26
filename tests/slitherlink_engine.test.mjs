import { generate, SIZES } from '../slitherlink_generator.js';
import { LEVELS, rate } from '../slitherlink_logic.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY, LINE, CROSS, grid, inspect, solve, hint } from '../slitherlink_engine.js';
import { SLITHERLINK_PACKS as packs } from '../slitherlink_packs.js';

test('a single closed loop satisfies numbered cells and does not need crosses', () => {
  const b = grid(3);
  const marks = Array(b.edges.length).fill(EMPTY);
  for (const e of b.cells[0]) marks[e] = LINE;
  assert.equal(inspect(b, '.10100000', marks).solved, true);
  assert.equal(inspect(b, '310100000', marks).solved, false);
  assert.equal(inspect(b, '.........', marks).solved, true);
  for (const e of b.cells[8]) marks[e] = LINE;
  const two = inspect(b, '.101.101.', marks);
  assert.equal(two.badCells.length, 0);
  assert.equal(two.premature, true);
  assert.equal(two.solved, false);
});

test('lines cannot fork, dead-end, or satisfy an impossible clue', () => {
  const b = grid(2);
  const marks = Array(b.edges.length).fill(EMPTY);
  for (const e of b.vertices[4]) marks[e] = LINE;
  assert.deepEqual(inspect(b, '....', marks).badDots, [4]);
  marks.fill(CROSS);
  marks[0] = LINE;
  const result = inspect(b, '32..', marks);
  assert.deepEqual(result.badCells, [0, 1]);
  assert.deepEqual(result.badDots, [0, 1]);
  assert.equal(result.solved, false);
});

test('solver distinguishes impossible, ambiguous and limited searches', () => {
  const b = grid(2);
  assert.equal(solve(b, '0000').solutions, 0);
  assert.equal(solve(b, '....').solutions, 2);
  assert.equal(solve(b, '....', 1).exhausted, true);
  assert.equal(solve(b, '2222').solutions, 1);
});

test('hints catch incorrect marks before offering deductions', () => {
  const b = grid(5);
  const c = packs.easy[0];
  const marks = Array(b.edges.length).fill(EMPTY);
  const { solution } = solve(b, c);
  marks[1] = solution[1] === LINE ? CROSS : LINE;
  const move = hint(b, c, marks, solution);
  assert.equal(move.edge, 1);
  assert.equal(move.value, EMPTY);
});

for (const [level, puzzles] of Object.entries(packs)) {
  test(level + ' pack contains 20 distinct unique loops with consistent hints', () => {
    assert.equal(new Set(puzzles).size, 20);
    const loops = new Set();
    for (const clues of puzzles) {
      assert.match(clues, /^[0-3.]+$/);
      const b = grid(Math.sqrt(clues.length));
      const result = solve(b, clues);
      assert.equal(result.exhausted, false);
      assert.equal(result.solutions, 1);
      const solution = result.solution;
      assert.ok(inspect(b, clues, solution).solved);
      loops.add(solution.join(''));
      const marks = Array(b.edges.length).fill(EMPTY);
      for (let i = 0; i < marks.length && !inspect(b, clues, marks).solved; i++) {
        const move = hint(b, clues, marks, solution);
        assert.ok(move);
        assert.equal(marks[move.edge], EMPTY);
        assert.equal(move.value, solution[move.edge]);
        marks[move.edge] = move.value;
      }
      assert.equal(inspect(b, clues, marks).solved, true);
    }
    assert.equal(loops.size, puzzles.length);
  });
}

test('all 24 generated combinations are unique and match the requested technique grade', () => {
  assert.deepEqual(SIZES, [5, 7, 9, 10, 12, 15]);
  for (const size of SIZES) {
    const board = grid(size);
    for (const level of LEVELS) {
      const { clues, solution } = generate(size, level, 4201);
      assert.equal(clues.length, size * size);
      const result = solve(board, clues);
      assert.equal(result.solutions, 1);
      assert.equal(result.exhausted, false);
      const grade = rate(board, clues);
      assert.equal(grade.level, level);
      assert.equal(rate(board, [...clues].reverse().join(''), 4, 500).level, level);
      assert.deepEqual(grade.solution, solution);
      assert.ok(clues.replaceAll('.', '').length <= Math.ceil(size * size * 0.62));
      if (size === 10) assert.ok(clues.replaceAll('.', '').length <= 54);
      assert.deepEqual(result.solution, solution);
      assert.ok(inspect(board, clues, solution).solved);
    }
  }
});

test('seeds reproduce boards and invalid generation requests are rejected', () => {
  const a = generate(7, 'extreme', 1);
  assert.deepEqual(generate(7, 'extreme', 1), a);
  assert.notEqual(generate(7, 'extreme', 4294967295).clues, a.clues);
  assert.throws(() => generate(99, 'easy', 42));
  assert.throws(() => generate(7, 'constructor', 42));
  for (const seed of [0, -1, 4.5, 4294967296]) assert.throws(() => generate(7, 'easy', seed));
});
