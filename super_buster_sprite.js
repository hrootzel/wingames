function hash32(input) {
  let h = 2166136261 >>> 0;
  const str = String(input);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed) {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Reuse the parsed SVG outlines across frames. Only static path strings belong here.
const outlines = new Map();
const ink = '#101532';

function shape(ctx, d, fill, stroke, width = 1) {
  if (!outlines.has(d)) outlines.set(d, new Path2D(d));
  const path = outlines.get(d);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(path);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
}

function oval(ctx, x, y, rx, ry, color, angle = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fill();
}

function wash(ctx, top, bottom, ...colors) {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

const skies = [
  ['#111640', '#404497', '#cd759e', '#ffbb91', '#635495', '#322e69', '#14193d'],
  ['#081538', '#165381', '#32a9ae', '#ffd58d', '#32668a', '#193f65', '#0d1d40'],
  ['#221244', '#683e96', '#dc6384', '#ffbd76', '#844576', '#482964', '#211635'],
  ['#121942', '#324c9c', '#8193de', '#ffc4d7', '#525390', '#283469', '#101939'],
];

function paintVista(ctx, level) {
  const rng = makeRng(hash32('vista' + level));
  const [night, blue, dusk, sun, far, mid, near] = skies[level % skies.length];
  ctx.fillStyle = wash(ctx, 0, 268, night, blue, dusk, sun);
  ctx.fillRect(0, 0, 640, 360);
  for (let i = 0; i < 145; i++) {
    const radius = 0.25 + rng() * 0.72;
    oval(ctx, rng() * 640, rng() * 180, radius, radius, '#e9faff99');
  }

  // Ringed moon, with the near arc passing in front of the cloud bands.
  ctx.save();
  ctx.translate(level % 2 ? 132 : 508, 76 + rng() * 26);
  ctx.rotate(-0.33);
  const halo = ctx.createRadialGradient(0, 0, 30, 0, 0, 102);
  halo.addColorStop(0, sun + '44');
  halo.addColorStop(1, sun + '00');
  oval(ctx, 0, 0, 102, 102, halo);
  ctx.strokeStyle = sun + '99';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 72, 11, 0, Math.PI, 2 * Math.PI);
  ctx.stroke();
  oval(ctx, 0, 0, 39, 39, wash(ctx, -39, 39, sun, dusk, blue));
  ctx.save();
  ctx.clip();
  shape(ctx, 'M-42 -21 Q-9 -11 42 -22 V-14 Q0 -4 -42 -17Z M-42 -9 Q0 1 42 -10 V-8 Q0 5 -42 -6Z', '#fff3dc40');
  shape(ctx, 'M-16 -39 C14 -25 9 21 -38 23 L-26 44 H44 V-44Z', night + '33');
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(0, 0, 72, 11, 0, 0, Math.PI);
  ctx.strokeStyle = '#ffe1c5bd';
  ctx.stroke();
  oval(ctx, -50, -20, 4, 4, sun);
  ctx.restore();

  for (let i = 0; i < 11; i++) {
    ctx.save();
    ctx.translate(rng() * 760 - 120, 104 + rng() * 129);
    ctx.scale(0.5 + rng(), 0.4 + rng());
    shape(ctx, 'M0 0 Q13 -5 40 -5 Q53 -17 77 -12 Q97 -32 124 -9 Q148 -12 158 -5 L200 0Z', '#ffd6df23');
    ctx.restore();
  }

  // Folded mountain faces and distant islands.
  for (let layer = 0; layer < 2; layer++) {
    for (let x = -45; x < 760; x += 70 + rng() * 80) {
      ctx.save();
      ctx.translate(x, 270);
      ctx.scale(0.7 + rng() * 0.7, (layer ? 0.28 : 0.65) + rng() * 0.58);
      shape(ctx, 'M-128 0 L-72 -30 -55 -50 -44 -47 0 -100 28 -63 39 -67 79 -24 129 0Z', layer ? mid : far);
      shape(ctx, 'M0 -100 L-14 -68 -9 -70 -41 -24 -29 -56 -51 -39Z M39 -67 L27 -46 14 -42 28 -63Z', '#ffd7da40');
      ctx.restore();
    }
  }
  ctx.fillStyle = wash(ctx, 267, 336, dusk, blue, near);
  ctx.fillRect(0, 267, 640, 69);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 3 ? '#fff4df36' : mid + '66';
    ctx.fillRect(rng() * 640, 267 + rng() * 62, 3 + rng() * 40, 0.4 + rng());
  }
  for (const side of [1, -1]) {
    ctx.save();
    if (side < 0) ctx.translate(640, 0);
    ctx.scale(side, 1);
    for (let x = 0; x < 315; x += 4 + rng() * 7) {
      ctx.save();
      ctx.translate(x, 338);
      const size = (1 - x / 330) * (0.6 + rng() * 0.8);
      ctx.scale(size, size);
      shape(ctx, 'M0 -95 L-9 -66 -4 -68 -16 -43 -8 -47 -24 -18 -12 -23 -28 0 H28 L12 -23 24 -18 8 -47 16 -43 4 -68 9 -66Z', near);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.fillStyle = wash(ctx, 336, 360, '#445282', near, ink);
  ctx.fillRect(0, 336, 640, 24);
  for (let x = 0; x < 640; x += 40) {
    ctx.fillStyle = '#829add';
    ctx.fillRect(x, 336, 39, 4);
    ctx.fillStyle = '#c6faff';
    ctx.fillRect(x, 336, 39, 1);
    ctx.fillStyle = ink;
    ctx.fillRect(x, 341, 1, 19);
    ctx.fillRect(x + 6, 345, 28, 5);
    ctx.fillStyle = '#55dfff';
    ctx.fillRect(x + 9, 346, 22, 1.5);
  }
}

// Keep just the current stage at display resolution.
let vista;
export function drawBackground(ctx, worldW, worldH, floorY, levelIndex = 0) {
  const { width, height } = ctx.canvas;
  if (!vista || vista.level !== levelIndex || vista.canvas.width !== width || vista.canvas.height !== height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const layer = canvas.getContext('2d');
    layer.scale(width / 640, height / 360);
    paintVista(layer, levelIndex);
    vista = { level: levelIndex, canvas };
  }
  ctx.drawImage(vista.canvas, 0, 0, worldW, worldH);
  const t = performance.now() * 0.002;
  for (let i = 0; i < 16; i++) {
    ctx.save();
    ctx.translate((i * 173 + 32) % worldW, 15 + (i * 47) % 148);
    const s = 0.65 + 0.34 * Math.sin(t + i * 5);
    ctx.scale(s, s);
    shape(ctx, 'M0 -4 Q0 0 3 0 Q0 0 0 4 Q0 0 -3 0 Q0 0 0 -4', '#fff9ebcc');
    ctx.restore();
  }
}

export function drawHarpoon(ctx, harpoon) {
  if (!harpoon.active) return;
  const t = performance.now() * 0.001;
  const isSticky = harpoon.kind === 'sticky';
  const isDouble = harpoon.kind === 'double';
  const expiring = isSticky && harpoon.state === 'stick' && harpoon.timer < 0.7;
  if (expiring && Math.floor(t * 18) % 2 === 0) {
    return;
  }

  const pulse = 0.55 + 0.45 * Math.sin(t * 14);
  const yBottom = harpoon.yBottom;
  const yTop = harpoon.yTop;
  const length = Math.max(0, yBottom - yTop);

  ctx.save();
  if (isSticky) {
    const shaftGrad = ctx.createLinearGradient(harpoon.x, yBottom, harpoon.x, yTop);
    shaftGrad.addColorStop(0, '#34d399');
    shaftGrad.addColorStop(0.5, '#a7f3d0');
    shaftGrad.addColorStop(1, '#fbbf24');
    ctx.shadowColor = `rgba(52, 211, 153, ${0.48 * pulse})`;
    ctx.shadowBlur = 6 + pulse * 5;
    ctx.strokeStyle = shaftGrad;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const step = 6;
    ctx.moveTo(harpoon.x, yBottom);
    for (let y = yBottom - step; y > yTop; y -= step) {
      const side = Math.floor((yBottom - y) / step) % 2 === 0 ? 1.8 : -1.8;
      ctx.lineTo(harpoon.x + side, y);
    }
    ctx.lineTo(harpoon.x, yTop);
    ctx.stroke();

    // Barbed grappling claw at tip
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(harpoon.x - 6, yTop + 4);
    ctx.lineTo(harpoon.x, yTop - 3);
    ctx.lineTo(harpoon.x + 6, yTop + 4);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(harpoon.x, yTop, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic Pang coiled / zigzag chain harpoon
    const shaftGrad = ctx.createLinearGradient(harpoon.x, yBottom, harpoon.x, yTop);
    if (isDouble) {
      shaftGrad.addColorStop(0, '#fca5a5');
      shaftGrad.addColorStop(0.5, '#fef2f2');
      shaftGrad.addColorStop(1, '#fb923c');
      ctx.shadowColor = `rgba(251, 146, 60, ${0.42 * pulse})`;
    } else {
      shaftGrad.addColorStop(0, '#cbd5e1');
      shaftGrad.addColorStop(0.45, '#f8fafc');
      shaftGrad.addColorStop(1, '#93c5fd');
      ctx.shadowColor = `rgba(125, 211, 252, ${0.42 * pulse})`;
    }
    ctx.shadowBlur = 5 + pulse * 5;
    ctx.strokeStyle = shaftGrad;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(harpoon.x, yBottom);
    const amp = 2.4;
    const waveLen = 9;
    const phase = t * 18;
    const steps = Math.max(2, Math.ceil(length / 4));
    for (let i = 1; i <= steps; i += 1) {
      const ratio = i / steps;
      const y = yBottom - length * ratio;
      const taper = Math.min(1, ratio * 6, (1 - ratio) * 6);
      const xOff = Math.sin((y / waveLen) * Math.PI * 2 + phase) * amp * taper;
      ctx.lineTo(harpoon.x + xOff, y);
    }
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.translate(harpoon.x, yTop);
    ctx.lineJoin = 'round';
    shape(ctx, 'M0 -7 L5 3 0 1 -5 3Z', isDouble ? '#ff9753' : '#72ceff', ink, 1.3);
    shape(ctx, 'M0 -6 V0 L-4 2Z', '#fff');
    shape(ctx, 'M-2 4 H2', null, '#fff', 1.5);
  }
  ctx.restore();
}

export function drawPlatform(ctx, rect) {
  const { x, y, w, h, destructible } = rect;
  const vertical = h > w;
  ctx.save();
  ctx.translate(x, y);
  if (vertical) {
    ctx.translate(w, 0);
    ctx.rotate(Math.PI / 2);
  }
  const length = Math.max(w, h);
  const depth = Math.min(w, h);
  const light = destructible ? '#ffdf82' : '#acf4ff';
  ctx.beginPath();
  ctx.roundRect(0, 0, length, depth, 3);
  ctx.fillStyle = destructible
    ? wash(ctx, 0, depth, '#ffb44c', '#f47339', '#9e3546')
    : wash(ctx, 0, depth, '#739fe1', '#465687', '#252445');
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = light;
  ctx.fillRect(2, 1, length - 4, 2);
  const count = Math.max(1, Math.round(length / 24));
  for (let i = 1; i < count; i++) {
    const seam = length * i / count;
    ctx.fillStyle = '#17183977';
    ctx.fillRect(seam, 0, 1.5, depth);
    ctx.fillStyle = '#ffffff44';
    ctx.fillRect(seam + 1.5, 0, 1, depth);
  }
  if (destructible) {
    const cracks = Math.min(4, Math.max(1, rect._hp || rect.hitPoints || 1) + 1);
    for (let i = 1; i <= cracks; i++) {
      ctx.save();
      ctx.translate(length * i / (cracks + 1), 0);
      ctx.scale(1, depth / 12);
      shape(ctx, 'M-3 0 L2 5 0 7 4 12 -2 7 0 5Z', '#702443');
      ctx.restore();
    }
  }
  for (const end of [5, length - 5]) oval(ctx, end, depth * 0.55, 1.4, 1.4, light);
  ctx.restore();
}

export function drawLadder(ctx, { x, y, w, h }) {
  ctx.fillStyle = '#24193f88';
  ctx.fillRect(x, y, w, h);
  for (let top = y + 5; top < y + h; top += 10) {
    ctx.fillStyle = '#ba6247';
    ctx.fillRect(x, top, w, 3);
    ctx.fillStyle = '#ffdd90';
    ctx.fillRect(x, top, w, 1.4);
  }
  for (const left of [x, x + w - 3]) {
    ctx.fillStyle = '#713850';
    ctx.fillRect(left, y, 3, h);
    ctx.fillStyle = '#ffaf57';
    ctx.fillRect(left, y, 1.8, h);
  }
}

const hexagon = 'M0 -30 L26 -15 26 15 0 30 -26 15 -26 -15Z';

export function drawBall(ctx, ball, radii, palettes, fx = null) {
  const t = performance.now() * 0.001;
  const r = radii[ball.size];
  const { base, highlight, shadow } = palettes[ball.size % palettes.length];
  const frozen = fx?.freezeTimer > 0;
  const hex = ball.type === 'hexa';
  const jitter = frozen && fx.freezeTimer < 1.2 ? Math.sin(t * 58 + ball.size) * 2 : 0;
  ctx.save();
  ctx.translate(ball.x + jitter, ball.y);
  ctx.scale(r / 30, r / 30);
  ctx.lineJoin = 'round';
  const rim = frozen ? '#cefbff' : fx?.slowTimer > 0 ? '#9baaff' : highlight;
  const body = ctx.createRadialGradient(-8, -11, 1, 0, 1, 30);
  body.addColorStop(0, highlight);
  body.addColorStop(0.47, base);
  body.addColorStop(0.86, shadow);
  body.addColorStop(1, base);
  if (hex) {
    ctx.save();
    ctx.rotate(ball.spin || 0);
    shape(ctx, hexagon, body, ink, 4);
    shape(ctx, hexagon, null, rim, 1.8);
    shape(ctx, 'M0 -29 L0 -18 -16 -9 -25 -15Z M25 -15 L16 -9 0 -18 0 -29Z', '#ffffff80');
    shape(ctx, 'M-25 15 L-16 9 0 18 16 9 25 15 0 29Z', '#39185665');
    ctx.restore();
  } else {
    oval(ctx, 0, 0, 31.5, 31.5, ink);
    oval(ctx, 0, 0, 29.8, 29.8, rim);
    oval(ctx, 0, 0, 28, 28, body);
    shape(ctx, 'M-25 -6 C-22 -32 17 -34 24 -10 Q17 -17 2 -10 T-25 -6', '#ffffff42');
    shape(ctx, 'M-23 12 Q-1 32 24 10 Q6 40 -23 12', '#fffaff80');
    oval(ctx, -13, -18, 8, 3.8, '#ffffffed', -0.55);
    oval(ctx, -21, -10, 2.4, 2.4, '#fff');
  }

  if (ball.special) {
    const pulse = 1 + Math.sin(t * 7) * 0.08;
    ctx.scale(pulse, pulse);
    shape(ctx, 'M0 -18 L5 -6 18 -5 8 4 11 16 0 10 -11 16 -8 4 -18 -5 -5 -6Z', '#fff276', '#933b2c', 2.6);
    shape(ctx, 'M0 -14 L0 0 -13 -4 -4 -4Z', '#fff');
  } else if (ball.type === 'seeker') {
    shape(ctx, 'M-19 -9 L-2 -2 Q-14 13 -19 -9 M19 -9 L2 -2 Q14 13 19 -9', '#fff', ink, 2.6);
    oval(ctx, 0, 10, 5, 3, ink);
  } else if (ball.type === 'bouncy') {
    shape(ctx, 'M-16 0 L-10 -6 -4 0 M4 0 L10 -6 16 0', null, ink, 4);
    shape(ctx, 'M-8 5 H8 Q0 22 -8 5', ink);
  } else {
    const gaze = Math.sign(ball.vx || 0) * 2;
    for (const x of [-9, 9]) {
      oval(ctx, x + gaze, 0, 3.5, 5.7, ink);
      oval(ctx, x + gaze - 0.8, -2.5, 1.3, 1.5, '#fff');
      oval(ctx, x * 1.65, 6, 4, 2, '#ff507b88');
    }
    shape(ctx, hex ? 'M-5 9 H5' : 'M-5 7 Q0 13 5 7', null, ink, 2.6);
  }
  if (frozen || fx?.slowTimer > 0) {
    oval(ctx, 0, 0, 31, 31, frozen ? '#9aeaff66' : '#616eff33');
    ctx.strokeStyle = rim;
    ctx.lineWidth = 3;
    ctx.stroke();
    if (frozen) shape(ctx, 'M-19 -22 L-14 -13 -17 -9 -11 -6 M20 19 L14 13 18 9', null, '#fff', 2);
  }
  ctx.restore();
}

export function drawPowerup(ctx, p) {
  const t = performance.now() * 0.001;
  if (p.ttl < 2.5 && Math.floor(t * 14) % 2 === 0) {
    return;
  }
  const x = p.x;
  const y = p.y + Math.sin(t * 6 + x * 0.05) * 1.4;
  const r = p.r;

  const colors = {
    shield: '#38bdf8',
    sticky: '#34d399',
    double: '#fb7185',
    gun: '#fbbf24',
    slow: '#60a5fa',
    freeze: '#bae6fd',
    dynamite: '#f43f5e',
    life: '#22c55e',
    single: '#f472b6',
    fruit: '#f59e0b',
  };
  const col = colors[p.type] || '#e2e8f0';

  ctx.save();
  // Square badges stay distinct from hazards at small sizes.
  ctx.beginPath();
  ctx.roundRect(x - r, y - r, r * 2, r * 2, 5);
  ctx.fillStyle = wash(ctx, y - r, y + r, '#464673', ink, '#26204c');
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  oval(ctx, x - r + 4, y - r + 1, 2, 0.7, '#ffffffce');

  // Crisp vector icon per powerup
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (p.type) {
    case 'shield':
      ctx.beginPath();
      ctx.arc(x, y, r * 0.52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.fill();
      break;
    case 'sticky':
      // Grappling claw
      ctx.beginPath();
      ctx.moveTo(x, y + 4.5);
      ctx.lineTo(x, y - 3.5);
      ctx.moveTo(x - 3.8, y - 0.5);
      ctx.lineTo(x, y - 4.2);
      ctx.lineTo(x + 3.8, y - 0.5);
      ctx.stroke();
      break;
    case 'double':
      // Twin up-arrows
      for (const ox of [-2.6, 2.6]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + 4);
        ctx.lineTo(x + ox, y - 3.5);
        ctx.moveTo(x + ox - 2, y - 1.5);
        ctx.lineTo(x + ox, y - 3.8);
        ctx.lineTo(x + ox + 2, y - 1.5);
        ctx.stroke();
      }
      break;
    case 'gun':
      // Compact blaster silhouette
      ctx.fillRect(x - 4.5, y - 2.6, 8, 3.2);
      ctx.fillRect(x - 3.5, y + 0.4, 2.6, 3.6);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(x + 3.4, y - 2, 1.8, 1.8);
      break;
    case 'slow':
      // Hourglass
      ctx.beginPath();
      ctx.moveTo(x - 3.5, y - 4);
      ctx.lineTo(x + 3.5, y - 4);
      ctx.lineTo(x - 3.5, y + 4);
      ctx.lineTo(x + 3.5, y + 4);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'freeze':
      // Pocket clock
      ctx.beginPath();
      ctx.arc(x, y + 0.5, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y + 0.5);
      ctx.lineTo(x, y - 2);
      ctx.moveTo(x, y + 0.5);
      ctx.lineTo(x + 2.2, y + 0.5);
      ctx.stroke();
      break;
    case 'dynamite':
      // TNT stick + glowing fuse spark
      ctx.fillRect(x - 2.5, y - 2.5, 5, 6.8);
      ctx.strokeStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(x, y - 2.5);
      ctx.lineTo(x + 2.2, y - 5);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x + 2.4, y - 5.2, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'life':
      // Bold +1UP cross
      ctx.fillRect(x - 1.3, y - 4.2, 2.6, 8.4);
      ctx.fillRect(x - 4.2, y - 1.3, 8.4, 2.6);
      break;
    case 'fruit':
      // Twin cherries + leaf
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(x - 2.4, y + 2, 2.4, 0, Math.PI * 2);
      ctx.arc(x + 2.4, y + 2.4, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x - 2.2, y);
      ctx.quadraticCurveTo(x, y - 4.5, x + 1, y - 4.5);
      ctx.moveTo(x + 2.2, y + 0.4);
      ctx.quadraticCurveTo(x + 1.5, y - 3.5, x + 1, y - 4.5);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.moveTo(x, y + 4);
      ctx.lineTo(x, y - 4);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

export function drawPlayer(ctx, player, floorY, harpoon = null, gameState = 'PLAYING') {
  const t = player.animTime ?? performance.now() * 0.001;
  if (player.invulnTimer > 0 && Math.floor(performance.now() / 50) % 2 === 0) return;
  const climbing = player.onLadder;
  const hit = gameState === 'PLAYER_HIT';
  const clear = gameState === 'LEVEL_CLEAR';
  const stride = climbing ? (player.isClimbingMoving ? Math.sin(t * 15) : 0)
    : player.isMoving ? Math.sin(t * 14) : 0;
  const kick = Math.min(1, (player.shootTimer || 0) / 0.13);
  const aiming = clear || harpoon?.active || kick > 0;
  const accent = { sticky: '#45f7af', double: '#ff647c', gun: '#ffdc43' }[player.weaponType] || '#ff802e';

  ctx.save();
  ctx.translate(player.x, player.y ?? floorY);
  ctx.scale(player.facing < 0 ? -1 : 1, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (!climbing) oval(ctx, 0, 0, 11, 2, '#090b2d88');
  if (hit) ctx.rotate(-0.27);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 3.5 + side * stride * 2, -Math.max(0, side * stride * (climbing ? 5 : 2)));
    shape(ctx, 'M-2 -8 H2 V-4 Q5 -4 4 0 H-3Z', '#53689c', ink, 1.4);
    shape(ctx, 'M-2 -4 H2 Q4 -4 4 -2 H-2Z', '#eafcff');
    ctx.restore();
  }
  ctx.translate(0, Math.sin(t * 4) * 0.45 - Math.abs(stride) + kick);
  // Flight pack, suit and trailing scarf.
  shape(ctx, 'M-8 -15 H-4 V-6 H-9 V-13Z', accent, ink, 1.5);
  shape(ctx, 'M-5 -15 H5 L6 -6 Q0 -4 -6 -6Z', '#e8faff', ink, 1.7);
  shape(ctx, 'M-5 -11 L1 -8 H5 V-6 H-5Z', '#779ada');
  ctx.save();
  ctx.translate(-4, -14);
  ctx.rotate(Math.sin(t * 10) * 0.16);
  shape(ctx, 'M1 0 Q-5 1 -10 -4 L-9 0 -12 1 Q-6 5 1 3Z', '#ff5546', ink, 1.2);
  ctx.restore();
  shape(ctx, 'M-6 -15 H6 L5 -11 Q1 -9 -6 -12Z', accent, ink, 1.2);

  if (climbing || clear) {
    oval(ctx, -9, -17 + stride * 4, 3, 3, ink);
    oval(ctx, -9, -17 + stride * 4, 2, 2, '#fff');
  }
  // Oversized helmet and curved faceplate.
  shape(ctx, 'M-9 -19 Q-10 -28 0 -28 Q9 -28 9 -19 Q9 -12 0 -12 Q-9 -12 -9 -19Z',
    wash(ctx, -27, -13, '#fff', '#e3f5ff', '#879cd9'), ink, 1.6);
  shape(ctx, 'M-4 -27 L-1 -28 1 -23 -2 -22Z', accent);
  shape(ctx, 'M-5 -20 Q-4 -24 6 -23 Q10 -23 9 -18 Q8 -14 1 -15 Q-6 -15 -5 -20Z',
    wash(ctx, -23, -15, '#295987', ink), ink, 1.3);
  for (const x of [0, 5]) {
    if (hit || clear) {
      ctx.save();
      ctx.translate(x, -19);
      shape(ctx, hit ? 'M-1 -1 L1 1 M-1 1 L1 -1' : 'M-1 0 L0 -1 1 0', null, '#fff', 1);
      ctx.restore();
    } else oval(ctx, x, -19, 0.95, 1.95, '#69fcff');
  }
  oval(ctx, -7, -19, 3, 3.6, ink);
  oval(ctx, -7, -19, 2, 2.5, accent);
  oval(ctx, 4, -25.5, 2.5, 0.8, '#fff', 0.35);

  ctx.translate(4, -9 - (climbing ? stride * 4 : 0));
  ctx.rotate(aiming ? -1.22 : -0.35 + stride * 0.16);
  ctx.translate(-kick * 1.5, 0);
  shape(ctx, 'M0 -2 H10 V2 H4 L3 4 H0Z', '#7598cb', ink, 1.5);
  shape(ctx, 'M7 -3 H11 V3 H7Z', accent, ink, 1.2);
  shape(ctx, 'M2 -1 H6', null, '#efffff', 1.2);
  oval(ctx, 0, 1, 3.4, 3.2, ink);
  oval(ctx, 0, 1, 2.3, 2.1, '#f7ffff');
  if (kick > 0.1) shape(ctx, 'M11 0 L17 -4 16 -1 21 0 16 1 17 4Z', '#fff7ac');
  ctx.restore();
}
