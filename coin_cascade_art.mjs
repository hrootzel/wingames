// Coin Cascade artwork. Each tile is painted once at 3x resolution.
import { REQUIRE } from './coin_cascade_engine.mjs';

const metals = [
  ['#fff2c7', '#ffac69', '#d55d28', '#843513', '#521b09'],
  ['#ddfff4', '#62efbd', '#0ba780', '#006556', '#003b34'],
  ['#ffffff', '#e0edff', '#92a9c8', '#526884', '#1b2e4c'],
  ['#fff4ff', '#e7afff', '#a459e4', '#6428a0', '#390e63'],
  ['#fffde3', '#ffdf5c', '#f99c0d', '#af5a09', '#613007'],
  ['#e5fdff', '#77d4ff', '#347bed', '#1f40a7', '#0e2063'],
];

const sprites = new Map();
const TAU = Math.PI * 2;

function tile(key, paint) {
  if (!sprites.has(key)) {
    const image = document.createElement('canvas');
    image.width = image.height = 180;
    const pen = image.getContext('2d');
    pen.scale(3, 3);
    pen.translate(30, 28.5);
    paint(pen);
    sprites.set(key, image);
  }
  return sprites.get(key);
}

function gradient(pen, colors, reverse = false) {
  const g = pen.createLinearGradient(-13, -22, 13, 22);
  colors.forEach((color, i) => {
    const stop = i / (colors.length - 1);
    g.addColorStop(reverse ? 1 - stop : stop, color);
  });
  return g;
}

function polygon(pen, points, fill) {
  pen.beginPath();
  for (const [x, y] of points) pen.lineTo(x, y);
  pen.closePath();
  pen.fillStyle = fill;
  pen.fill();
}

function glint(pen, x, y, size) {
  pen.save();
  pen.translate(x, y);
  pen.scale(size, size);
  polygon(pen, [[0,-1.3],[0.2,-0.2],[1,0],[0.2,0.2],[0,1.3],[-0.2,0.2],[-1,0],[-0.2,-0.2]], '#fffef4');
  pen.restore();
}

export function coinSprite(tier, numeral) {
  return tile('coin-' + tier + '-' + numeral, pen => {
    const [light, base, mid, deep, ink] = metals[tier];
    const sides = REQUIRE[tier] === 2 ? 8 : 0;
    function disc(radius, fill, y = 0) {
      if (sides) {
        const points = [];
        for (let i = 0; i < sides; i++) {
          const angle = TAU * (i + 0.5) / sides;
          points.push([radius * Math.cos(angle), y + radius * Math.sin(angle)]);
        }
        polygon(pen, points, fill);
      } else {
        pen.beginPath();
        pen.arc(0, y, radius, 0, TAU);
        pen.fillStyle = fill;
        pen.fill();
      }
    }

    // Struck edge, raised rim and recessed enamel face.
    const radius = sides ? 28.9 : 27;
    disc(radius + 1, '#030a18', 3);
    disc(radius, ink, 2.6);
    disc(radius, gradient(pen, [deep, mid, deep, ink, deep]), 1.6);
    disc(radius, gradient(pen, [light, base, light, mid, deep, base, light]));
    disc(radius - 1.3, gradient(pen, [base, mid, deep, base, mid, deep]));
    disc(radius - 2.6, gradient(pen, [light, base, mid, light, mid, base, light]));
    disc(21.9, gradient(pen, [ink, deep, mid, light]));
    disc(20.3, gradient(pen, [mid, base, light, base, mid]));
    disc(19, gradient(pen, [light, base, mid, base], true));

    // Mill marks and diamond stamps encode the exchange threshold.
    for (let i = 0; i < 40; i++) {
      pen.save();
      pen.rotate(i * TAU / 40);
      if (i % (40 / REQUIRE[tier]) === 0) {
        polygon(pen, [[0,-27],[3.4,-24],[0,-21],[-3.4,-24]], ink);
        polygon(pen, [[0,-26],[2.1,-24],[0,-22],[-2.1,-24]], light);
      } else {
        pen.fillStyle = deep + 'a8';
        pen.fillRect(-0.55, -24.9, 1.1, 2.2);
      }
      pen.restore();
    }

    const roman = /^[IVXLCD]+$/.test(numeral);
    const fontSize = numeral.length === 3 ? 21 : numeral.length === 2 ? 26 : 31;
    pen.font = '900 ' + fontSize + 'px ' + (roman ? 'Georgia, serif' : '"Arial Black", "Segoe UI", sans-serif');
    pen.textAlign = 'center';
    const metrics = pen.measureText(numeral);
    const baseline = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    pen.fillStyle = light;
    pen.fillText(numeral, 0, baseline + 1.35, 35);
    pen.fillStyle = ink;
    pen.fillText(numeral, 0, baseline, 35);
    glint(pen, -16, -18, 4.4);
  });
}

export function gemSprite(plus) {
  return tile(plus ? 'sky' : 'ruby', pen => {
    const colors = plus
      ? ['#d7ffff','#45efff','#00a9ff','#2053cb','#102169']
      : ['#fff2d7','#ffac94','#ff435c','#c71250','#6c123d'];
    const [light, bright, base, dark, ink] = colors;
    const points = [[-12,-25],[12,-25],[27,-8],[24,8],[0,29],[-24,8],[-27,-8]];
    const face = points.map(([x,y]) => [x * 0.65, y * 0.63]);
    polygon(pen, points.map(([x,y]) => [x,y+2]), ink);
    const facets = [light, bright, base, dark, ink, base, bright];
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length;
      polygon(pen, [points[i], points[j], face[i]], facets[i]);
      polygon(pen, [points[j], face[j], face[i]], facets[(i+2) % facets.length]);
    }
    polygon(pen, face, gradient(pen, [bright, base, dark, ink]));
    pen.strokeStyle = light;
    pen.lineWidth = 1;
    pen.stroke();
    pen.lineCap = 'round';
    for (const offset of [2, 0]) {
      pen.strokeStyle = offset ? ink : '#fff';
      pen.lineWidth = 5.4;
      pen.beginPath();
      pen.moveTo(-9, offset);
      pen.lineTo(9, offset);
      if (plus) {
        pen.moveTo(0, -9 + offset);
        pen.lineTo(0, 9 + offset);
      }
      pen.stroke();
    }
    glint(pen, -13, -17, 6);
  });
}
