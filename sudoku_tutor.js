import { ROWS, COLS, BOXES, row, col, boxIndex } from './sudoku_engine.js';

const lessons = {
  'naked-single': ['Naked Single', 'Check the shaded row, column and box. After any earlier eliminations, which digit is left for the amber cell?'],
  'hidden-single': ['Hidden Single', 'Which digit can go only in the amber cell within the shaded area?'],
  'locked-candidates': ['Locked Candidates', 'Which candidate is confined to the intersection of the shaded line and box? Rule it out in amber.'],
  'naked-pair': ['Naked Pair', 'Two cells need the same two digits. Which candidates can you remove from the amber cells?'],
  'hidden-pair': ['Hidden Pair', 'Find two digits that appear only in the outlined pair. Which other candidates can you remove?'],
  'naked-triple': ['Naked Triple', 'Three cells share just three digits. Which candidates does that rule out in amber?'],
  'hidden-triple': ['Hidden Triple', 'Find three digits confined to the three outlined cells. Which other candidates can you remove?'],
  'x-wing': ['X-Wing', 'Look for a candidate confined to the same two positions in two parallel lines. Where can you rule it out?'],
  skyscraper: ['Skyscraper', 'Two pairs line up at one end. At least one unaligned end must hold the shared digit. What does that rule out in amber?'],
  'two-string-kite': ['Two-String Kite', 'A row pair and a column pair meet in a box. Which candidate must occur at one of the far ends?'],
  'xy-wing': ['XY-Wing', 'Try each candidate in the purple pivot. Which digit must appear in one of the two teal wings?'],
  'xyz-wing': ['XYZ-Wing', 'Which digit must occur in the purple pivot or one of its wings, and so cannot occur in amber?'],
  swordfish: ['Swordfish', 'Find a candidate restricted to three crossing lines across three parallel lines. What can you eliminate in amber?'],
  'w-wing': ['W-Wing', 'Find the matching pairs. A strong link forces one pair to take the other digit. Which digit can you rule out in amber?'],
  'simple-coloring': ['Simple Coloring', 'Follow the alternating groups. Look for a group that conflicts with itself, or a cell that sees both groups.'],
  jellyfish: ['Jellyfish', 'Find a candidate confined to four crossing lines across four parallel lines. Where can you eliminate it?'],
  'xy-chain': ['XY-Chain', 'Follow the paired candidates between the purple ends. Which digit must appear at one end?'],
};

const box = i => BOXES[boxIndex(row(i), col(i))];

function tutorNotes(move, context) {
  const { technique, premises, candidates, assignments, eliminations } = move;
  // Zero hides player notes. Missing entries preserve notes outside the lesson.
  const notes = new Map();
  for (const i of context) notes.set(i, 0);
  if (assignments.length) {
    // Compare the other cells in a hidden single's unit without giving away the answer.
    if (technique === 'hidden-single') {
      for (const i of premises) notes.set(i, candidates[i]);
    }
    for (const { i } of assignments) notes.set(i, 0);
    return notes;
  }

  const focus = eliminations[0].mask;
  for (const i of premises) {
    let mask = candidates[i];
    if (technique === 'w-wing') {
      // The first two cells are matching pairs. The others form the strong link.
      if (i !== premises[0] && i !== premises[1]) mask &= candidates[premises[0]] & ~focus;
    } else if (!move.unit && !['xy-wing', 'xyz-wing', 'xy-chain'].includes(technique)) {
      // Locked candidates, fish, coloring and single-digit chains.
      mask &= focus;
    }
    notes.set(i, mask);
  }
  // Show the candidate under consideration before the elimination. Hidden
  // subsets also need their retained digits because the targets are premises.
  for (const { i, mask } of eliminations) notes.set(i, (notes.get(i) ?? 0) | mask);
  return notes;
}

export function describeTutorMove(move) {
  const { technique, premises: cells, assignments, eliminations } = move;
  const [name, prompt] = lessons[technique];
  const targets = new Set([...assignments, ...eliminations].map(entry => entry.i));
  const context = new Set();
  const support = new Set(assignments.length ? [] : cells);
  const keys = new Set(move.groups?.[1]);
  const shade = unit => unit.forEach(i => context.add(i));
  function connect(a, b) {
    if (row(a) === row(b)) shade(ROWS[row(a)]);
    else if (col(a) === col(b)) shade(COLS[col(a)]);
    else if (box(a) === box(b)) shade(box(a));
  }

  const [first, second, third] = cells;
  if (assignments.length) {
    const i = assignments[0].i;
    if (cells.length) shade(cells);
    else {
      shade(ROWS[row(i)]);
      shade(COLS[col(i)]);
      shade(box(i));
    }
  } else if (move.unit) {
    shade(move.unit);
  } else if (technique === 'locked-candidates') {
    shade(box(first));
    connect(first, second);
  } else if (technique === 'xy-wing' || technique === 'xyz-wing') {
    keys.add(first);
    connect(first, second);
    connect(first, third);
    for (const i of targets) {
      connect(second, i);
      connect(third, i);
      if (technique === 'xyz-wing') connect(first, i);
    }
  } else if (technique === 'xy-chain') {
    keys.add(first);
    keys.add(cells.at(-1));
    for (let j = 1; j < cells.length; j++) connect(cells[j - 1], cells[j]);
    for (const i of targets) for (const end of keys) connect(i, end);
  } else if (['x-wing', 'swordfish', 'jellyfish'].includes(technique)) {
    for (const i of cells) {
      shade(ROWS[row(i)]);
      shade(COLS[col(i)]);
    }
  } else {
    for (const i of cells) {
      for (const j of cells) if (i < j) connect(i, j);
      for (const j of targets) if (i !== j) connect(i, j);
    }
  }

  return { name, prompt, targets, context, support, keys, notes: tutorNotes(move, context) };
}
