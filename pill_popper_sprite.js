// Crystal Candy sprites use a 34-unit cell. Cache glossy fills at double size.
const CELL = 34;
const TAU = Math.PI * 2;
const INK = '#301333';
const CANDY = {
  R: { base: '#ff627d', light: '#ffb8c7', dark: '#b6184a' },
  B: { base: '#5fc3ff', light: '#c2edff', dark: '#2554bc' },
  Y: { base: '#ffda4c', light: '#fff6b1', dark: '#df7a0c' },
};
const tiles = new Map();

function tile(key, width, height, paint) {
  if (!tiles.has(key)) {
    const image = document.createElement('canvas');
    image.width = width * 2;
    image.height = height * 2;
    const ctx = image.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, width, height);
    ctx.lineCap = ctx.lineJoin = 'round';
    paint(ctx);
    tiles.set(key, image);
  }
  return tiles.get(key);
}

function oval(ctx, x, y, rx, ry, color, tilt = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, tilt, 0, TAU);
  ctx.fill();
}

function bar(ctx, x, y, width, height, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, Math.min(width, height) / 2);
  ctx.fill();
}

function line(ctx, path, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(path));
}

function capsuleBody(ctx, first, second) {
  const w = second ? 32.3 : 14.65;
  const h = 13.35;
  const shell = new Path2D();
  shell.roundRect(-w, -h, w * 2, h * 2, h);
  ctx.save();
  ctx.translate(0, 1.15);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke(shell);
  ctx.restore();
  ctx.save();
  ctx.clip(shell);
  for (const side of second ? [-1, 1] : [0]) {
    const { base, light, dark } = CANDY[side === 1 ? second : first];
    ctx.save();
    ctx.beginPath();
    ctx.rect(side === 1 ? 0 : -w, -h, side ? w : w * 2, h * 2);
    ctx.clip();
    const body = ctx.createLinearGradient(0, -h, 0, h);
    body.addColorStop(0, light);
    body.addColorStop(0.19, base);
    body.addColorStop(0.48, base);
    body.addColorStop(0.79, dark);
    body.addColorStop(1, base);
    ctx.fillStyle = body;
    ctx.fill(shell);
    const x = side * 16;
    const bloom = ctx.createRadialGradient(x, -2, 1, x, 0, 16);
    bloom.addColorStop(0, base);
    bloom.addColorStop(0.6, base + 'aa');
    bloom.addColorStop(1, base + '00');
    ctx.fillStyle = bloom;
    ctx.fill(shell);
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff35';
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.quadraticCurveTo(-w + 3, -14, -w + 15, -13);
  ctx.lineTo(w, -14);
  ctx.lineTo(w, -6);
  ctx.quadraticCurveTo(0, -2, -w, 0);
  ctx.fill();
  bar(ctx, -w + 10, -10.8, 2 * w - 20, 2.65, '#ffffffca');
  oval(ctx, -w + 6.4, -6.55, 3.1, 1.65, '#fffffff5', -0.75);
  oval(ctx, -w + 4, -2.5, 1.05, 1.05, '#ffffffbb');
  bar(ctx, -w + 10, 9.6, 2 * w - 20, 1.2, '#ffffff80');
  if (second) {
    bar(ctx, -1.7, -14, 3.4, 28, '#4e123587');
    bar(ctx, -1, -14, 1.5, 28, '#fff8e9ef');
  }
  ctx.restore();
  ctx.strokeStyle = '#ffffff99';
  ctx.lineWidth = 1;
  ctx.stroke(shell);
}

// The first color is on the left for horizontal pairs, bottom for vertical pairs.
export function drawCapsule(ctx, cx, cy, size, first, second, vertical, time) {
  const width = second ? CELL * 2 : CELL;
  const image = tile(first + (second || ''), width, CELL, c => capsuleBody(c, first, second));
  ctx.save();
  ctx.translate(cx, cy);
  if (vertical) ctx.rotate(-Math.PI / 2);
  ctx.scale(size / CELL, size / CELL);
  ctx.drawImage(image, -width / 2, -CELL / 2, width, CELL);
  const w = second ? 32 : 14.5;
  ctx.beginPath();
  ctx.roundRect(-w, -13, w * 2, 26, 13);
  ctx.clip();
  const shift = 4 * Math.sin(time * 2 + cy / size);
  const shine = ctx.createLinearGradient(0, -13, 0, 8);
  shine.addColorStop(0, '#ffffff6d');
  shine.addColorStop(1, '#ffffff03');
  ctx.strokeStyle = shine;
  for (const x of second ? [-16, 16] : [0]) {
    for (const offset of [0, 7]) {
      ctx.lineWidth = offset ? 1.5 : 5.5;
      ctx.beginPath();
      ctx.moveTo(x + shift + offset - 9, 8);
      ctx.lineTo(x + shift + offset + 6, -13);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function spikyPath(ctx, cx, cy, r, spikes = 14, spikeDepth = 0.22, wobble = 0.08, phase = 0) {
  const steps = spikes * 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = phase + t * Math.PI * 2;
    const isPeak = (i % 2) === 0;
    const base = isPeak ? 1.0 : (1.0 - spikeDepth);
    const w = 1 + wobble * Math.sin(a * 3.0 + phase * 1.7);
    const rr = r * base * w;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function virusBody(ctx, key) {
  const { light, base, dark } = CANDY[key];
  const g = ctx.createRadialGradient(-5, -6, 1, 0, 0, 16);
  g.addColorStop(0, light);
  g.addColorStop(0.47, base);
  g.addColorStop(0.81, dark);
  g.addColorStop(1, base);
  function spikes(radius, depth, stroke, width) {
    ctx.beginPath();
    spikyPath(ctx, 0, 0, radius, 14, depth, 0.065, 0.35);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.shadowColor = base + '60';
  ctx.shadowBlur = 12;
  spikes(15.55, 0.205, INK, 1.7);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.save();
  ctx.clip();
  spikes(12.9, 0.17, dark + 'b3', 1.15);
  spikes(12.25, 0.16, light + 'b5', 0.72);
  oval(ctx, -4, -7, 10, 4.8, '#ffffff43', -0.37);
  ctx.fillStyle = '#ffffffdb';
  ctx.fill(new Path2D('M-9 -5 Q-7 -11 1 -10 Q-4 -9 -9 -5'));
  oval(ctx, -5, -8, 1.9, 1.1, '#fff', -0.48);
  oval(ctx, 0.2, -9.5, 0.93, 0.72, '#ffffffe6');
  ctx.fillStyle = light;
  ctx.fill(new Path2D('M-6 8 Q1 13 8 5 Q4 12 -6 8'));
  for (const [x, y, r] of [[-8, 3, 1.25], [7.8, 3.6, 1.35], [5, -8, 0.84], [-5, 6, 0.82]]) {
    oval(ctx, x, y + 0.35, r, r, light + 'bf');
    oval(ctx, x, y, r, r, dark + 'a6');
  }
  ctx.restore();
  const rim = ctx.createLinearGradient(0, -15, 0, 15);
  [light, base, dark, light].forEach((color, i) => rim.addColorStop(i / 3, color));
  spikes(15.35, 0.205, rim, 0.92);
  line(ctx, 'M-3 5 Q0 1 3 5', INK, 1.45);
}

export function drawVirus(ctx, x, y, size, key, time) {
  const image = tile('virus' + key, 44, 44, c => virusBody(c, key));
  const phase = time * 2 + x / size * 3.7 + y / size * 1.3;
  const sway = Math.sin(phase);
  const blink = Math.cos(phase * 1.4) > 0.997;
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.scale(size / CELL, size / CELL);
  ctx.rotate(sway * 0.05);
  ctx.drawImage(image, -22, -22, 44, 44);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    if (blink) {
      line(ctx, 'M1 0 L6 -1', INK, 1.6);
    } else {
      oval(ctx, 3.35, -0.8, 2.93, 3.07, INK);
      oval(ctx, 3.35, -0.8, 2.55, 2.7, '#fffaff');
      const pupil = 2.72 + side * 0.42 * sway;
      oval(ctx, pupil, -0.55, 1.39, 1.67, '#201126');
      oval(ctx, pupil - 0.36, -1.13, 0.45, 0.52, 'white');
    }
    line(ctx, 'M1 -2.9 Q3.7 -3.9 6 -4.5', '#32122b', 1.65);
    ctx.restore();
  }
  ctx.restore();
}

const star = new Path2D('M0 -1 Q.1 -.1 1 0 Q.1 .1 0 1 Q-.1 .1 -1 0 Q-.1 -.1 0 -1');

export function drawBurst(ctx, cx, cy, size, key, progress) {
  const color = CANDY[key].base;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / CELL, size / CELL);
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 8 + 12 * progress, 0, TAU);
  ctx.stroke();
  for (let j = 0; j < 8; j++) {
    ctx.save();
    ctx.rotate(j * TAU / 8 + cy / size);
    ctx.translate(5 + progress * (20 + j * 3), 0);
    const r = j % 2 ? 5 : 8;
    ctx.scale(r, r);
    ctx.fillStyle = j % 2 ? '#fffaff' : color;
    ctx.fill(star);
    ctx.restore();
  }
  ctx.restore();
}

