// Aurora artwork uses a 43-unit cell, centered on the origin.
const TAU = Math.PI * 2;
const CELL = 43;
const FRAME_COUNT = 20;
const TILE = 60;

function gradient(ctx, top, bottom, ...colors) {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function silhouette(t, u) {
  const p = new Path2D();
  p.moveTo(-19, 2);
  p.bezierCurveTo(-19, -9, -11 + u * 4, -19, 1 + t * 3, -19);
  p.bezierCurveTo(12 + t * 3, -19, 19, -8 + u * 4, 19, 1);
  p.bezierCurveTo(19, 14 + u * 2, 10, 18.7, 0, 18.7);
  p.bezierCurveTo(-12, 18.7, -19, 14 + t * 4, -19, 2);
  return p;
}

function oval(ctx, x, y, w, h, color, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, angle, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawFace(ctx, key) {
  const white = '#fffaff';
  ctx.translate(0, 2);
  ctx.strokeStyle = white;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x = side * 6;
    ctx.beginPath();
    if (key === 'G') {
      ctx.moveTo(x - 2.5, 0);
      ctx.quadraticCurveTo(x, -5, x + 2.5, 0);
      ctx.lineWidth = 2.35;
      ctx.stroke();
    } else if (key === 'B' || key === 'X') {
      ctx.moveTo(x - 1.7, -0.6);
      ctx.lineTo(x + 1.7, -0.6);
      ctx.lineWidth = 2.8;
      ctx.stroke();
    } else {
      oval(ctx, x, -1, 2, 3.4, white);
    }
    if (key !== 'X') oval(ctx, side * 11, 3, 2.6, 1.45, '#ffdbf295');
  }
  if (key === 'R') {
    oval(ctx, 0, 4, 1.8, 2.3, white);
  } else if (key !== 'X') {
    ctx.lineWidth = 1.65;
    ctx.stroke(new Path2D('M-2 3 Q0 6 2 3'));
  }
}

// Cache the clipped reflections and halo so a crowded board only needs blits.
function makeTile(key, color, angle) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = TILE * 2;
  const ctx = tile.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, TILE, TILE);
  const t = Math.sin(angle);
  const u = Math.cos(angle);
  const shell = silhouette(t, u);
  ctx.shadowColor = color + '90';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#131135';
  ctx.fill(shell);
  ctx.shadowBlur = 0;
  ctx.fillStyle = gradient(ctx, -19, 19, color, color + '33', color + '28', color);
  ctx.fill(shell);
  ctx.save();
  ctx.clip(shell);

  function light(x, y, w, h, tint) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, tint);
    glow.addColorStop(1, tint.slice(0, 7) + '00');
    oval(ctx, 0, 0, 1, 1, glow);
    ctx.restore();
  }

  light(1, 5, 18, 14, color + '40');
  light(-3, 16, 17, 5, color);
  light(-2, 16, 12, 3, '#ffffffaf');
  light(-10 + 4 * u, -13, 13, 11, '#ffffff66');
  light(16, 0, 4, 14, color);
  ctx.fillStyle = gradient(ctx, -17, 0, '#ffffff8c', '#ffffff05');
  ctx.fill(new Path2D('M-17 1 Q-14 -19 3 -17 Q14 -16 16 -5 Q4 -10 -17 1'));
  ctx.fillStyle = '#ffffffdc';
  ctx.fill(new Path2D('M-15 -5 Q-11 -16 -2 -15 Q1 -14 -5 -12 Q-10 -10 -13 -5 Q-15 -3 -15 -5'));
  oval(ctx, 1 + t, -14, 1.8, 1.15, '#ffffffdc', -0.2);
  ctx.fillStyle = '#ffffffad';
  ctx.fill(new Path2D('M16 -4 Q19 10 6 15 Q15 9 16 -4'));
  ctx.fillStyle = '#8fffff';
  ctx.fill(new Path2D('M-16 4 Q-15 13 -5 15 Q-14 11 -16 4'));
  oval(ctx, 12, 10, 1.5, 1, '#ffffffdd', -0.8);
  ctx.restore();
  ctx.strokeStyle = gradient(ctx, -19, 19, '#ffffff', color, '#b1faff', color, '#fffaff');
  ctx.lineWidth = 1.5;
  ctx.stroke(shell);
  drawFace(ctx, key);
  return tile;
}

export function createPlopPlopSprite(palette) {
  const tiles = new Map();
  const ghostShell = silhouette(0, 0);

  function drawPlop(ctx, x, y, size, key, opts = {}) {
    const { phase = 0, seed = 0, squash = 0, popScale = 1, ghost = false } = opts;
    const color = palette[key];
    const scale = size / CELL * popScale;
    ctx.save();
    ctx.translate(x + size / 2, y + size / 2);
    if (ghost) {
      ctx.scale(scale * 0.9, scale * 0.9);
      ctx.fillStyle = color + '22';
      ctx.fill(ghostShell);
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = color;
      ctx.stroke(ghostShell);
    } else {
      const angle = phase + seed * 1.7;
      const frame = Math.round(angle * FRAME_COUNT / TAU) % FRAME_COUNT;
      const id = key + frame;
      if (!tiles.has(id)) tiles.set(id, makeTile(key, color, frame * TAU / FRAME_COUNT));
      const swell = 0.028 * Math.sin(angle * 2);
      ctx.rotate(Math.sin(angle) * 0.09);
      ctx.scale(scale * (1 + swell + squash * 0.18), scale * (1 - swell - squash * 0.14));
      ctx.drawImage(tiles.get(id), -TILE / 2, -TILE / 2, TILE, TILE);
    }
    ctx.restore();
  }

  function drawBridge(ctx, ax, ay, bx, by, key, size, opts = {}) {
    const color = palette[key];
    const pinch = 4 + Math.sin((opts.phase || 0) + (opts.seed || 0));
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.atan2(by - ay, bx - ax));
    ctx.scale(Math.hypot(bx - ax, by - ay) / CELL, size / CELL);
    ctx.beginPath();
    ctx.moveTo(12, -14);
    ctx.quadraticCurveTo(21.5, -pinch, 31, -14);
    ctx.lineTo(31, 14);
    ctx.quadraticCurveTo(21.5, pinch, 12, 14);
    ctx.closePath();
    ctx.fillStyle = gradient(ctx, -13, 13, color, color + '76', color);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  return { drawPlop, drawBridge };
}
