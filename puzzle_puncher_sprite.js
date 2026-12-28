// Aurora Cut artwork, centered on a 43-unit cell.
const COLORS = { R: '#ff507c', G: '#26f1b0', B: '#48baff', Y: '#ffce38' };
const WHITE = '#fffaff';
const WELL = '#030d1c';
const TAU = Math.PI * 2;
const CELL = 43;
const crown = new Path2D('M-8 -12 L-10 -18 L-4 -15 L0 -21 L4 -15 L10 -18 L8 -12Z');
const bolt = new Path2D('M2 -12 L-9 2 H-2 L-5 12 L9 -3 H2 L7 -12Z');
const diamond = new Path2D('M-20 -6 L-11 -17 H11 L20 -6 L0 19Z');
const facets = new Path2D('M-20 -6 H20 M-11 -17 L-7 -6 L0 19 L7 -6 L11 -17 M-7 -6 L0 -17 L7 -6');
const star = new Path2D('M0 -1 Q.1 -.1 1 0 Q.1 .1 0 1 Q-.1 .1 -1 0 Q-.1 -.1 0 -1');

function gradient(ctx, y, ...stops) {
  const g = ctx.createLinearGradient(0, -y, 0, y);
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
  return g;
}

function cut(x, y, bevel) {
  const p = new Path2D();
  p.moveTo(-x + bevel, -y);
  p.lineTo(x - bevel, -y);
  p.lineTo(x, -y + bevel);
  p.lineTo(x, y - bevel);
  p.lineTo(x - bevel, y);
  p.lineTo(-x + bevel, y);
  p.lineTo(-x, y - bevel);
  p.lineTo(-x, -y + bevel);
  p.closePath();
  return p;
}

function oval(ctx, x, y, w, h, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function sparkle(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = WHITE;
  ctx.fill(star);
  ctx.restore();
}

function face(ctx, key, power) {
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = WHITE;
  ctx.lineCap = 'round';
  if (power) {
    ctx.scale(1.6, 1.6);
    ctx.translate(0, 3);
    ctx.fill(crown);
  }
  ctx.translate(0, 2);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.lineWidth = 2.5;
    if (key === 'G') {
      ctx.stroke(new Path2D('M4 0 Q7 -6 10 0'));
    } else if (key === 'B') {
      ctx.stroke(new Path2D('M5 -1 H9'));
    } else {
      oval(ctx, 7, -1, 2.1, 3.4, WHITE);
      if (key === 'R') ctx.stroke(new Path2D('M4 -5 L9 -7'));
    }
    oval(ctx, 10, 3.7, 2.7, 1.3, '#ffd1f494');
    ctx.restore();
  }
  if (key === 'Y') oval(ctx, 0, 4, 1.8, 2.4, WHITE);
  else {
    ctx.lineWidth = 1.7;
    ctx.stroke(new Path2D('M-3 3 Q0 7 3 3'));
  }
  ctx.restore();
}

function crystal(ctx, key, x, y, power, light) {
  const color = COLORS[key];
  const bevel = power ? 12 : 7;
  const d = power ? 10 : 5;
  const body = cut(x, y, bevel);
  ctx.shadowColor = color + '85';
  ctx.shadowBlur = power ? 20 : 10;
  ctx.fillStyle = gradient(ctx, y, color, WELL, color + 'cf');
  ctx.fill(body);
  ctx.shadowBlur = 0;
  ctx.save();
  ctx.clip(body);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    ctx.beginPath();
    ctx.moveTo(-x, -y);
    ctx.lineTo(x, -y);
    ctx.lineTo(x - d, -y + d);
    ctx.lineTo(-x + d, -y + d);
    ctx.fillStyle = side === 1 ? '#ffffff66' : color + '77';
    ctx.fill();
    ctx.restore();
  }
  const core = cut(x - d, y - d, bevel * 0.55);
  ctx.fillStyle = gradient(ctx, y, color + 'b0', WELL, color + 'bd');
  ctx.fill(core);
  ctx.strokeStyle = '#ffffff65';
  ctx.lineWidth = 1;
  ctx.stroke(core);
  const shine = ctx.createLinearGradient(-x + light * 10, -y, x + light * 10, y);
  shine.addColorStop(0.18, '#ffffff00');
  shine.addColorStop(0.23, '#ffffff4a');
  shine.addColorStop(0.39, '#ffffff00');
  ctx.fillStyle = shine;
  ctx.fill(body);
  ctx.restore();
  ctx.strokeStyle = gradient(ctx, y, WHITE, color, color, WHITE);
  ctx.lineWidth = 1.5;
  ctx.stroke(body);
  if (power) sparkle(ctx, x - 7, -y + 6, 7 + light * 2);
  face(ctx, key, power);
}

// Only the four standard gem colors use the fixed-size reflection cache.
const tiles = new Map();
function normal(ctx, key, light) {
  const step = Math.round(light * 8);
  const id = key + step;
  if (!tiles.has(id)) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 120;
    const brush = tile.getContext('2d');
    brush.setTransform(2, 0, 0, 2, 60, 60);
    crystal(brush, key, 19.5, 19.5, false, step / 8);
    tiles.set(id, tile);
  }
  ctx.drawImage(tiles.get(id), -30, -30, 60, 60);
}

function crash(ctx, color, angle) {
  ctx.shadowColor = color;
  ctx.shadowBlur = 20 + 6 * Math.sin(angle);
  oval(ctx, 0, 0, 18.5, 18.5, gradient(ctx, 19, color, WELL, color));
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.shadowBlur = 0;
  oval(ctx, 0, 0, 14, 14, WELL);
  ctx.strokeStyle = '#ffffffbc';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = WHITE;
  ctx.fill(bolt);
  ctx.rotate(angle);
  for (let k = 0; k < 4; k++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillRect(-3, -20, 6, 4);
  }
}

function drawDiamond(ctx, light) {
  const rainbow = ctx.createLinearGradient(-17, -15, 14, 17);
  ['#fff', '#71ffec', '#96aaff', '#f398ff', '#ffdb74'].forEach((color, n) => rainbow.addColorStop(n / 4, color));
  ctx.shadowColor = '#c896ff';
  ctx.shadowBlur = 20;
  ctx.fillStyle = rainbow;
  ctx.fill(diamond);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 2;
  ctx.stroke(diamond);
  ctx.fillStyle = '#4328ca66';
  ctx.fill(new Path2D('M-20 -6 L-7 -6 L0 19Z'));
  ctx.lineWidth = 1.5;
  ctx.stroke(facets);
  sparkle(ctx, 11, -12, 7 + light);
}

function counter(ctx, gem) {
  const body = cut(19, 19, 5);
  ctx.fillStyle = gradient(ctx, 19, '#8892b4', '#394366', '#262640');
  ctx.fill(body);
  ctx.strokeStyle = '#a2acbe';
  ctx.lineWidth = 1.4;
  ctx.stroke(body);
  ctx.fillStyle = '#171a34';
  ctx.fill(cut(14, 14, 4));
  for (const x of [-15, 15]) {
    for (const y of [-15, 15]) oval(ctx, x, y, 1.5, 1.5, '#bbc6dd');
  }
  // Preserve the preview of the color the counter will turn into.
  if (COLORS[gem.color]) {
    ctx.fillStyle = COLORS[gem.color];
    ctx.fillRect(-8, 11, 16, 2);
  }
  ctx.fillStyle = WHITE;
  ctx.textAlign = 'center';
  ctx.font = '900 20px "Arial Black", sans-serif';
  if (gem.counter > 0) ctx.fillText(String(gem.counter), 0, 7, 25);
}

export function drawGem(ctx, gem, x, y, size, phase) {
  const angle = TAU * (phase + (gem.shine || 0));
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.scale(size / CELL, size / CELL);
  switch (gem.kind) {
    case 'CRASH': crash(ctx, COLORS[gem.color], angle); break;
    case 'DIAMOND': drawDiamond(ctx, Math.sin(angle)); break;
    case 'GARBAGE': counter(ctx, gem); break;
    case 'NORMAL': normal(ctx, gem.color, Math.sin(angle)); break;
  }
  ctx.restore();
}

export function drawPowerGem(ctx, key, x, y, w, h, size, phase) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(size / CELL, size / CELL);
  crystal(ctx, key, w * CELL / (2 * size) - 2, h * CELL / (2 * size) - 2, true, Math.sin(TAU * phase));
  ctx.restore();
}
