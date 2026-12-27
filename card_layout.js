/**
 * Shared card layout and scaling system for all card games.
 * Handles responsive scaling via ResizeObserver and CSS custom properties.
 */

const DEFAULT_BASE_WIDTH = 88;
const DEFAULT_BASE_HEIGHT = 120;
const DEFAULT_BASE_GAP = 12;
const DEFAULT_BASE_SPACING = 24;

function debounce(fn, ms) {
  let id;
  return (...args) => {
    clearTimeout(id);
    id = setTimeout(() => fn(...args), ms);
  };
}

function readBaseMetrics(root = document.documentElement) {
  const styles = getComputedStyle(root);
  return {
    baseWidth: parseFloat(styles.getPropertyValue('--card-base-width')) || DEFAULT_BASE_WIDTH,
    baseHeight: parseFloat(styles.getPropertyValue('--card-base-height')) || DEFAULT_BASE_HEIGHT,
    baseGap: parseFloat(styles.getPropertyValue('--card-base-gap')) || DEFAULT_BASE_GAP,
    baseSpacing: parseFloat(styles.getPropertyValue('--card-base-spacing')) || DEFAULT_BASE_SPACING,
  };
}

function readScaledMetrics(root = document.documentElement) {
  const styles = getComputedStyle(root);
  const scale = parseFloat(styles.getPropertyValue('--card-scale')) || 1;
  const base = readBaseMetrics(root);
  const cardWidth = base.baseWidth * scale;
  return {
    scale, cardWidth,
    cardHeight: base.baseHeight * scale,
    cardGap: base.baseGap * scale,
    // Keep the rank exposed even when the compact layout enlarges it.
    stackSpacing: Math.max(base.baseSpacing * scale, cornerHeight(cardWidth)),
  };
}

function cornerHeight(width) {
  // Cover the 12px compact rank plus padding, or the proportional rank and inset.
  return Math.max(15, Math.ceil(width * 0.235));
}

function computeScale(constraints, base, minScale, maxScale) {
  // Allow larger cards on taller screens without enlarging short landscape boards.
  let scale = Math.min(maxScale, Math.max(0.65, window.innerHeight / 768));
  for (const { columns, required, available, gapless, rows, availableHeight } of constraints) {
    const width = required ?? columns * base.baseWidth + (gapless ? 0 : (columns - 1) * base.baseGap);
    if (rows && availableHeight != null) {
      const height = rows * base.baseHeight + (rows - 1) * base.baseGap;
      scale = Math.min(scale, Math.max(0.55, availableHeight / height));
    }
    if (width > 0 && available > 0) scale = Math.min(scale, available / width);
  }
  // Round down so fractional CSS tracks never force the last column to wrap.
  return Math.max(minScale, Math.floor(scale * 10000) / 10000);
}

export class CardLayout {
  constructor(options = {}) {
    this.root = options.root || document.documentElement;
    this.minScale = options.minScale ?? 0;
    this.maxScale = options.maxScale ?? 1.85;
    this.debounceMs = options.debounceMs ?? 100;
    this._constraints = [];
    this._observers = [];
    this._onUpdate = null;
    this._resizeHandler = debounce(() => this._update(), this.debounceMs);
  }

  get metrics() {
    return readScaledMetrics(this.root);
  }

  get baseMetrics() {
    return readBaseMetrics(this.root);
  }

  get scale() {
    return parseFloat(getComputedStyle(this.root).getPropertyValue('--card-scale')) || 1;
  }

  /**
   * Initialize layout with constraints and optional callback.
   * @param {Object} options
   * @param {Array} options.constraints - Width constraints with columns or required, and an element or available width.
   * Optional gapless removes horizontal gaps. rows and bottomMargin constrain grid height.
   * @param {HTMLElement[]} options.observeElements - Elements to watch for resize
   * @param {Function} options.onUpdate - Called after scale update
   */
  init(options = {}) {
    this._constraints = options.constraints || [];
    this._onUpdate = options.onUpdate || null;

    // Clean up existing observers
    this.destroy();

    // Set up ResizeObserver for specified elements
    const elements = options.observeElements || [];
    if (elements.length && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(this._resizeHandler);
      elements.forEach((el) => el && ro.observe(el));
      this._observers.push(ro);
    }

    // Also listen to window resize as fallback
    window.addEventListener('resize', this._resizeHandler);

    // Initial update
    this._update();
    return this;
  }

  /**
   * Update constraints dynamically (e.g., when layout changes).
   */
  setConstraints(constraints) {
    this._constraints = constraints;
    this._update();
  }

  /**
   * Force a scale recalculation.
   */
  refresh() {
    this._update();
  }

  _update() {
    const base = this.baseMetrics;
    // Re-read available widths from constraint elements
    const constraints = this._constraints.map((c) => {
      if (c.element) {
        const bounds = c.element.getBoundingClientRect();
        return {
          ...c,
          available: bounds.width,
          availableHeight: window.innerHeight - (bounds.top + window.scrollY) - (c.bottomMargin ?? 0),
        };
      }
      return c;
    });
    const scale = computeScale(constraints, base, this.minScale, this.maxScale);
    this.root.style.setProperty('--card-scale', String(scale));
    if (this._onUpdate) this._onUpdate(this.metrics);
  }

  destroy() {
    this._observers.forEach((ro) => ro.disconnect());
    this._observers = [];
    window.removeEventListener('resize', this._resizeHandler);
  }
}

/**
 * Calculate dynamic stack spacing based on available height.
 */
export function calcStackSpacing(options = {}) {
  const {
    stackLength,
    containerTop,
    viewportHeight = window.innerHeight,
    cardHeight,
    cardWidth = cardHeight * DEFAULT_BASE_WIDTH / DEFAULT_BASE_HEIGHT,
    baseSpacing,
    minSpacing = 8,
    bottomMargin = 28,
    tightenStart = 10,
    tightenEnd = 24,
  } = options;

  // On narrow portrait boards use spare height for larger tap targets.
  const spacing = window.innerWidth <= 640 && window.innerHeight > window.innerWidth
    ? Math.max(baseSpacing, Math.min(32, Math.round(cardWidth * 0.62))) : baseSpacing;
  if (stackLength <= 1) return spacing;

  const availableHeight = Math.max(0, viewportHeight - containerTop - bottomMargin);
  const fitSpacing = (availableHeight - cardHeight) / (stackLength - 1);

  const t = stackLength <= tightenStart
    ? 0
    : Math.min(1, (stackLength - tightenStart) / (tightenEnd - tightenStart));
  const desiredSpacing = spacing - t * (spacing - minSpacing);

  return Math.max(minSpacing, cornerHeight(cardWidth), Math.min(spacing, desiredSpacing, fitSpacing));
}

/**
 * Shared drag preview cache management.
 */
export function createDragPreviewCache() {
  return { el: null, cards: [] };
}

export function getDragPreviewElement(cache) {
  if (!cache.el) {
    const wrap = document.createElement('div');
    wrap.className = 'drag-preview';
    wrap.style.display = 'none';
    wrap.style.willChange = 'transform';
    document.body.appendChild(wrap);
    cache.el = wrap;
  } else if (!cache.el.parentElement) {
    document.body.appendChild(cache.el);
  }
  return cache.el;
}

export function hideDragPreview(cache) {
  if (!cache.el) return;
  cache.el.style.display = 'none';
  cache.el.style.transform = 'translate(-9999px, -9999px)';
}

export function showDragPreview(cache, x, y) {
  if (!cache.el) return;
  cache.el.style.display = '';
  cache.el.style.transform = `translate(${x}px, ${y}px)`;
}
