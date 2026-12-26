// Positions are in CSS pixels. Only the train is transformed, so board
// navigation never scales the player's hand, controls or endpoint buttons.
const GUTTER = 44;
const MAX_ZOOM = 3;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function createChainView(board, train, controls, unit) {
  let span = 0, width = 0, height = 0;
  let x = 0, y = 0, zoom = 1, mode = 'auto', activeEnd = 1;
  const pointers = new Map();
  let moved = false;

  function fitScale() {
    return Math.min(1, (width - 2 * GUTTER) / span, (height - 10) / (2 * unit));
  }

  function paint() {
    // Even at the limits of a drag, some of the chain stays on the mat.
    const length = span * zoom;
    const overlap = Math.min(length / 2, width / 3);
    x = clamp(x, overlap - length, width - overlap);
    y = clamp(y, 20, height - 20);
    train.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + zoom + ')';
    train.style.setProperty('--inverse', 1 / zoom);
    train.style.setProperty('--marker-gap', 22 / zoom + 'px');
  }

  function align() {
    if (mode === 'fit') zoom = fitScale();
    if (mode === 'auto') zoom = Math.max(0.72, fitScale());
    y = height / 2;
    const remaining = width - span * zoom;
    x = remaining >= 2 * GUTTER ? remaining / 2 : activeEnd ? remaining - GUTTER : GUTTER;
    paint();
  }

  function resize() {
    const w = board.clientWidth;
    const h = board.clientHeight - controls.offsetHeight - 4;
    if (!span || w <= 2 * GUTTER || h < 48) return;
    x += (w - width) / 2;
    y += (h - height) / 2;
    width = w;
    height = h;
    if (mode === 'manual') paint();
    else align();
  }

  function update(length, addedAtStart) {
    controls.hidden = !length;
    board.classList.toggle('ready', !!length);
    if (!length) {
      mode = 'auto';
      span = 0;
      return;
    }
    train.style.width = length + 'px';
    if (length !== span) {
      activeEnd = addedAtStart ? 0 : 1;
      // Prepending a tile changes the local origin. Preserve the point the
      // player was inspecting when a computer move arrives.
      if (addedAtStart) x -= (length - span) * zoom;
      span = length;
    }
    resize();
  }

  function jump(end) {
    activeEnd = end;
    mode = 'manual';
    zoom = Math.max(zoom, 0.85);
    align();
  }

  // Keep the train coordinate under the old focal point under the new one.
  function transform(from, to, factor) {
    mode = 'manual';
    const next = clamp(zoom * factor, Math.min(0.5, fitScale()), MAX_ZOOM);
    x = to.x - (from.x - x) * next / zoom;
    y = to.y - (from.y - y) * next / zoom;
    zoom = next;
    paint();
  }

  function position(event) {
    const rect = board.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function gesture() {
    const [a, b] = pointers.values();
    if (!b) return { ...a, distance: 1 };
    return {
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
    };
  }

  board.addEventListener('wheel', event => {
    if (!span || !event.deltaY) return;
    event.preventDefault();
    const focus = position(event);
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
    transform(focus, focus, Math.exp(-pixels * (event.ctrlKey ? 0.009 : 0.002)));
  }, { passive: false });

  board.addEventListener('pointerdown', event => {
    if (!span || event.button !== 0 || pointers.size >= 2) return;
    if (!pointers.size) moved = false;
    pointers.set(event.pointerId, position(event));
    if (pointers.size === 2) moved = true;
    // Keep a normal tap on a marker actionable. Capture drags outside the mat.
    event.target.setPointerCapture(event.pointerId);
  });
  board.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const before = gesture();
    const point = position(event);
    if (!moved && Math.hypot(point.x - before.x, point.y - before.y) < 5) return;
    moved = true;
    board.classList.add('panning');
    pointers.set(event.pointerId, point);
    const after = gesture();
    transform(before, after, after.distance / before.distance);
  });

  function release(event) {
    pointers.delete(event.pointerId);
    if (!pointers.size) board.classList.remove('panning');
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    board.addEventListener(type, release);
  }
  board.addEventListener('click', event => {
    if (moved && event.detail) event.stopPropagation();
  }, true);

  function zoomBy(factor) {
    const center = { x: width / 2, y: height / 2 };
    transform(center, center, factor);
  }
  controls.querySelector('#zoom-in').onclick = () => zoomBy(1.35);
  controls.querySelector('#zoom-out').onclick = () => zoomBy(1 / 1.35);
  controls.querySelector('#fit').onclick = () => { mode = 'fit'; align(); };
  controls.querySelector('#show-a').onclick = () => jump(0);
  controls.querySelector('#show-b').onclick = () => jump(1);
  new ResizeObserver(resize).observe(board);
  return { update };
}
