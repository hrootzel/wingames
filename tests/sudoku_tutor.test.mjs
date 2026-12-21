import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_MASK, ROWS, COLS, bit, findTutorMove, TECHNIQUE_LEVELS } from '../sudoku_engine.js';
import { describeTutorMove } from '../sudoku_tutor.js';

// Isolate a pattern by restricting candidate masks on an otherwise open grid.
function pattern(configure, notes) {
  const excluded = Array(81).fill(0);
  function only(i, digits) {
    excluded[i] = ALL_MASK ^ digits.reduce((mask, d) => mask | bit(d), 0);
  }
  function restrict(unit, positions, digits = [1]) {
    unit.forEach((i, pos) => {
      if (!positions.includes(pos)) for (const d of digits) excluded[i] |= bit(d);
    });
  }
  configure(only, restrict);
  return findTutorMove(Array(81).fill(0), excluded, notes);
}

const examples = {
  'naked-single': only => only(0, [1]),
  'hidden-single': (_, restrict) => restrict(ROWS[0], [0]),
  'locked-candidates': (_, restrict) => restrict(ROWS[0], [0, 1]),
  'naked-pair': only => [0, 4].forEach(i => only(i, [1, 2])),
  'hidden-pair': (_, restrict) => restrict(ROWS[0], [0, 4], [1, 2]),
  'naked-triple': only => [0, 4, 8].forEach(i => only(i, [1, 2, 3])),
  'hidden-triple': (_, restrict) => restrict(ROWS[0], [0, 4, 8], [1, 2, 3]),
  'x-wing': (_, restrict) => [0, 4].forEach(r => restrict(ROWS[r], [0, 4])),
  skyscraper: (_, restrict) => {
    restrict(ROWS[0], [0, 4]);
    restrict(ROWS[4], [1, 4]);
  },
  'two-string-kite': (_, restrict) => {
    restrict(ROWS[0], [0, 4]);
    restrict(COLS[1], [1, 4]);
  },
  'xy-wing': only => {
    only(0, [1, 2]);
    only(4, [1, 3]);
    only(36, [2, 3]);
  },
  'xyz-wing': only => {
    only(0, [1, 2, 3]);
    only(10, [1, 3]);
    only(4, [2, 3]);
  },
  swordfish: (_, restrict) => [0, 3, 6].forEach(r => restrict(ROWS[r], [0, 3, 6])),
  'w-wing': (only, restrict) => {
    only(0, [1, 2]);
    only(40, [1, 2]);
    restrict(ROWS[7], [0, 4]);
  },
  'simple-coloring': (_, restrict) => {
    restrict(ROWS[0], [0, 4]);
    restrict(COLS[4], [0, 4]);
    restrict(ROWS[4], [4, 7]);
    restrict(COLS[7], [4, 7]);
    restrict(ROWS[7], [7, 1]);
  },
  jellyfish: (_, restrict) => [0, 2, 4, 6].forEach(r => restrict(ROWS[r], [0, 2, 4, 6])),
  'xy-chain': only => {
    only(0, [1, 2]);
    only(3, [2, 3]);
    only(39, [3, 4]);
    only(43, [4, 1]);
  },
};

for (const technique of Object.keys(TECHNIQUE_LEVELS)) {
  test('Tutor explains ' + technique, () => {
    const move = pattern(examples[technique]);
    assert.equal(move?.technique, technique);
    const lesson = describeTutorMove(move);
    assert.ok(lesson.name && lesson.prompt && lesson.context.size);
    assert.ok(lesson.targets.size);
    for (const i of [...lesson.context, ...lesson.support, ...lesson.targets]) {
      assert.ok(lesson.notes.has(i));
      assert.equal(lesson.notes.get(i) & ~move.candidates[i], 0);
      if (lesson.support.has(i)) assert.ok(lesson.notes.get(i));
      if (!lesson.support.has(i) && !lesson.targets.has(i)) {
        assert.equal(lesson.notes.get(i), technique === 'hidden-single' ? move.candidates[i] : 0);
      }
    }
    for (const { i } of move.assignments) assert.equal(lesson.notes.get(i), 0);
    for (const { i, mask } of move.eliminations) {
      assert.equal(lesson.notes.get(i), lesson.support.has(i) ? move.candidates[i] : mask);
    }
    if (technique === 'w-wing') {
      assert.deepEqual(move.premises.map(i => lesson.notes.get(i)), [3, 3, 1, 1]);
    }
    if (move.assignments.length) assert.equal(lesson.support.size, 0);
    else assert.ok(lesson.support.size >= 2);
    if (technique === 'xy-wing') {
      assert.deepEqual([...lesson.keys], [0]);
      assert.deepEqual([...lesson.targets], [40]);
      assert.ok([...ROWS[0], ...ROWS[4], ...COLS[0], ...COLS[4]].every(i => lesson.context.has(i)));
    }
  });
}

test('Tutor skips recorded eliminations and narrows a partially recorded X-Wing', () => {
  const board = Array.from('680534002950862003243791800304009500106350000598040030862973100419005300735410009', Number);
  const notes = Array(81).fill(0);
  notes[34] = bit(2) | bit(6) | bit(7) | bit(8);
  notes[70] = bit(6) | bit(7) | bit(8);
  notes[48] = bit(1) | bit(2);
  notes[53] = bit(1) | bit(6) | bit(7);
  const move = findTutorMove(Object.freeze(board), Object.freeze([]), Object.freeze(notes));
  assert.equal(move.technique, 'x-wing');
  assert.deepEqual(move.eliminations, [{ i: 53, mask: bit(6) }, { i: 79, mask: bit(6) }]);
  const lesson = describeTutorMove(move);
  assert.equal(lesson.targets.has(48), false);
  assert.equal(lesson.notes.get(48), 0);
  assert.equal(lesson.notes.get(53), bit(6));
});

test('Tutor filters individual digits without trusting missing or incorrect pencil marks', () => {
  const notes = Array(81).fill(0);
  notes[0] = bit(9); // Incorrect note in a supporting cell
  notes[1] = bit(2) | bit(3);
  const move = pattern(examples['naked-pair'], notes);
  assert.equal(move.technique, 'naked-pair');
  assert.equal(move.candidates[0], bit(1) | bit(2));
  assert.equal(move.candidates[1], ALL_MASK & ~bit(1));
  assert.equal(describeTutorMove(move).notes.get(1), bit(2));
});

test('Tutor skips only matching sole pencil marks for singles', () => {
  const twoSingles = only => {
    only(0, [1]);
    only(4, [2]);
  };
  assert.equal(pattern(twoSingles, [bit(1)]).assignments[0].i, 4);
  assert.equal(pattern(twoSingles, [bit(9)]).assignments[0].i, 0);
  assert.equal(pattern(twoSingles, [bit(1) | bit(2)]).assignments[0].i, 0);
  const board = Array.from('081534792957862413243791856374289561126357984598146237862973145419625378735418629', Number);
  assert.equal(findTutorMove(board, [], [bit(6)]), null);
});

test('Tutor stops on invalid, solved or stuck boards', () => {
  const blank = Array(81).fill(0);
  assert.equal(findTutorMove(blank), null);
  assert.equal(findTutorMove([1, 1, ...blank.slice(2)]), null);
  assert.equal(findTutorMove([...'681534792957862413243791856374289561126357984598146237862973145419625378735418629'].map(Number)), null);
});
