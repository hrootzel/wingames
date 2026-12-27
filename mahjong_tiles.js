// Transparent faces share the canvas tile body, selection outlines and hint effects.
import { geometricFaces } from './mahjong_geometric.js';
import { givernyFaces } from './mahjong_giverny.js';
import { arlesFaces } from './mahjong_arles.js';

const red = '#bd2426';
const green = '#00724c';
const blue = '#14478c';
const ink = '#142844';
const ivory = '#fff8e4';
const gold = '#e79a23';

function line(d, color, width = 4) {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
}

function circle(x, y, r, color) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
}

function label(value, color, x = 9, y = 24) {
  return `<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="20" font-weight="bold" fill="${color}">${value}</text>`;
}

function radial(count, petal) {
  return Array.from({ length: count }, (_, i) =>
    `<g transform="rotate(${360 * i / count})">${petal}</g>`).join('');
}

function dots(rank) {
  if (rank === 1) {
    return `<g transform="translate(40 50)">${circle(0, 0, 32, green)}
      ${circle(0, 0, 28, ivory)}${circle(0, 0, 26, blue)}
      ${radial(12, '<ellipse cy="-18" rx="3" ry="6" fill="#fff8e4"/>')}
      ${circle(0, 0, 12, ivory)}${circle(0, 0, 10, red)}${circle(0, 0, 4, gold)}</g>`;
  }
  const rows = [
    null, null, ['G','B'], ['G..','.R.','..B'], ['BG','GB'], ['B.G','.R.','G.B'],
    ['GG','RR','RR'], ['G..','.G.','..G','R.R','R.R'], ['BB','BB','BB','BB'], ['GGG','RRR','BBB'],
  ][rank];
  const radius = [0, 0, 17, 12, 14, 11, 12, 7.5, 9.5, 9.5][rank];
  const colors = { R: red, G: green, B: blue };
  const step = [0, 0, 40, 26, 34, 26, 26, 17, 21, 26][rank];
  return rows.map((row, i) => [...row].map((key, j) => {
    if (key === '.') return '';
    const x = 40 + (j - (row.length - 1) / 2) * (row.length === 2 ? 31 : 21);
    const y = 50 + (i - (rows.length - 1) / 2) * step;
    return circle(x, y, radius, colors[key]) + circle(x, y, radius * .6, ivory)
      + circle(x, y, radius * .4, colors[key]);
  }).join('')).join('');
}

function bird() {
  return `
    ${line('M18 78Q42 71 66 77M32 75l4-13M46 75l-3-14', ink, 3)}
    <path fill="${green}" d="M51 45Q68 56 68 90Q52 82 41 64Z"/>
    ${line('M53 57L63 82', gold, 3)}
    <path fill="${blue}" d="M22 29C13 56 29 72 47 65Q62 60 55 48C48 37 37 39 38 28Z"/>
    <path fill="${red}" d="M21 37Q17 61 40 64L30 39Z"/>
    <path fill="${green}" stroke="${ivory}" stroke-width="2" d="M32 42Q49 35 60 63Q31 59 32 42Z"/>
    ${line('M38 46L51 56', gold, 3)}
    ${line('M29 22Q31 12 43 11M32 24L48 18', red, 3)}
    <path fill="${gold}" d="M20 24L7 32L23 33Z"/>
    ${circle(29, 29, 11, green)}${circle(25, 27, 4, ivory)}${circle(25, 27, 2, ink)}`;
}

function bamboo(rank) {
  if (rank === 1) return bird();
  const rows = [null, null, ['B','G'], ['B','GG'], ['BG','GB'], ['BG','R','GB'],
    ['GGG','GGG'], ['R','GGG','GGG'], ['GG','BB','BB','GG'], ['GBG','GRG','GBG']][rank];
  const colors = { R: red, G: green, B: blue };
  const height = rows.length === 2 ? 36 : rows.length === 3 ? 24 : 19;
  return rows.map((row, i) => [...row].map((key, j) => {
    const x = 40 + (j - (row.length - 1) / 2) * (row.length === 2 ? 28 : 22);
    const y = 50 + (i - (rows.length - 1) / 2) * (height + 3);
    const angle = rank === 8 ? (i % 2 === j ? 26 : -26) : 0;
    const length = rank === 8 ? 16 : height;
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(1 ${length / 24})">
      ${line('M0 -8V8', colors[key], 10)}
      ${line('M-1 -8V8', ivory, 2)}
      ${line('M-5 -10H5M-5 0H5M-5 10H5', colors[key], 4)}</g>`;
  }).join('')).join('');
}

// Draw the Chinese glyphs as strokes so they also work without installed CJK fonts.
const numerals = [
  '', 'M26 25L64 23', 'M32 16L58 14M24 35L65 33',
  'M31 12L59 11M34 23L56 22M24 36L65 34',
  'M27 13V37M27 14L63 12V36M28 35L63 34M40 14Q40 27 32 30M50 14V26H59',
  'M29 12L60 11M43 12L37 35M31 23L55 22L54 35M24 36L65 35',
  'M41 10L46 15M25 22L64 20M38 27L28 37M52 27L62 36',
  'M24 25L65 17M40 10V31Q40 39 62 34L63 29',
  'M39 15Q37 30 24 37M49 11Q54 31 66 36',
  'M28 20L56 18L52 33Q51 38 65 34L66 28M42 10Q42 32 25 38',
];

function characters(rank) {
  const wan = 'M15 51L65 49M30 45V55M51 44V54M23 59V73H57V58L23 59M24 66L56 65M40 59V85M15 90V79L65 78V90L59 89M26 86L53 84M51 82L55 87';
  return label(rank, red) + line(numerals[rank], ink, 5) + line(wan, red, 3.7);
}

const winds = {
  E: 'M14 35L66 33M20 44V65L60 64V43L20 44M21 54L59 53M40 26V86M39 64Q29 77 12 82M42 63Q54 77 68 80',
  S: 'M14 35L66 33M40 25L39 45M16 85V46L64 44V85L56 83M30 51L34 57M50 50L45 58M26 60L54 59M25 71L55 70M40 60V82',
  W: 'M12 31L68 29M15 46V84M15 46L65 44V84M16 81L65 80M33 32V51Q33 65 22 70M47 31V62Q47 68 58 64',
  N: 'M31 29V84M12 48L31 46M11 77L30 67M47 28V76Q47 85 67 79L68 68M47 55L66 39',
};

function dragon(rank) {
  if (rank === 'W') {
    return `<rect x="15" y="15" width="50" height="70" rx="4" fill="none" stroke="${blue}" stroke-width="6"/>
      ${line('M23 34V23H34M46 23H57V34M23 66V77H34M46 77H57V66', blue, 3)}`;
  }
  if (rank === 'R') return line('M14 32V65M14 33L66 30V63M14 60L66 58M40 14V86', red, 7);
  return line('M15 18H35Q29 34 10 43M14 26L21 32M42 15Q51 34 70 40M55 15L48 23M65 24L57 31M28 39H52M14 47H32V59H17L15 69H33L29 86L21 84M40 56L46 46H57V54H67M42 62H63Q57 79 37 86M44 66Q52 80 68 85', green, 4.5);
}

function flower(rank) {
  const color = [red, '#853c86', '#cf6616', '#d3416c'][rank - 1];
  const petals = [5, 6, 12, 8][rank - 1];
  return label('F', red) + label(rank, red, 59, 24) + `
    ${line('M37 86Q50 68 41 45', green, 4)}
    <path fill="${green}" d="M42 78Q16 79 12 55Q33 57 42 78M41 84Q47 63 69 60Q63 80 41 84"/>
    <g transform="translate(40 39)">
      ${radial(petals, `<ellipse cy="-12" rx="${rank === 3 ? 4 : 8}" ry="11" fill="${color}" stroke="${ivory}" stroke-width="1"/>`)}
      ${circle(0, 0, 8, gold)}${circle(0, 0, 4, red)}
    </g>`;
}

function season(rank) {
  const symbols = [
    `<path fill="${green}" d="M39 8Q3 6 10 -22Q35 -23 39 8M40 -3Q43 -33 68 -31Q68 -4 40 -3"/>${line('M38 22Q43 3 36 -8M39 1L53 -16M19 23Q40 18 60 23', green)}`,
    `<g transform="translate(40 -4)">${radial(12, line('M0 -23V-29', gold))}${circle(0, 0, 18, red)}</g>`,
    `<path fill="#ce491d" d="M39 14L15 17L19 9L7 -6L20 -5L19 -16L31 -9L40 -34L49 -9L61 -16L60 -5L73 -6L61 9L65 17Z"/>${line('M40 24V-14M26 0L40 10L54 0', gold, 3)}`,
    `<g transform="translate(40 -4)">${radial(6, line('M0 0V-29M-8 -21L0 -13L8 -21', blue))}</g>`,
  ];
  return label('S', blue) + label(rank, blue, 59, 24) + `<g transform="translate(0 61)">${symbols[rank - 1]}</g>`;
}

const faces = {
  DOTS: dots, BAMBOO: bamboo, CHARACTERS: characters,
  WIND: rank => label(rank, blue) + line(winds[rank], ink, 5),
  DRAGON: dragon, FLOWER: flower, SEASON: season,
};

function createTileImage(artwork, viewBox) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="200" viewBox="0 0 ${viewBox}">${artwork}</svg>`;
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return image;
}

export function createTileImages(group, rank) {
  const key = `${group}-${rank}`;
  return {
    traditional: createTileImage(faces[group](rank), '80 100'),
    geometric: createTileImage(geometricFaces[key], '100 125'),
    giverny: createTileImage(givernyFaces[key], '100 125'),
    arles: createTileImage(arlesFaces[key], '100 125'),
  };
}
