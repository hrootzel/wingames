/**
 * Card rendering and DOM element management.
 * Handles card creation, pooling, and visual updates.
 */

import { DECKS, mountDeckPicker, resolveDeck } from './card_decks.js';

const DEFAULT_CLASSES = {
  card: 'card',
  content: 'card-content',
  cornerTop: 'corner top',
  cornerBottom: 'corner bottom',
  pips: 'pips',
  pip: 'pip',
  faceLabel: 'face-label',
};

const DEFAULT_STATE_CLASSES = {
  faceDown: 'face-down',
  red: 'red',
};

// Pip centers as percentages of the entire card, independent of font metrics.
const pair = y => [[28, y], [72, y]];
const four = [...pair(24), ...pair(76)];
const six = [...four, ...pair(50)];
const eight = [...four, ...pair(41.333), ...pair(58.667)];
const PIP_LAYOUTS = {
  1: [[50, 50]],
  2: [[50, 24], [50, 76]],
  3: [[50, 24], [50, 50], [50, 76]],
  4: four,
  5: [...four, [50, 50]],
  6: six,
  7: [...six, [50, 37]],
  8: [...six, [50, 37], [50, 63]],
  9: [...eight, [50, 50]],
  10: [...eight, [50, 32.667], [50, 67.333]],
};

const SUIT_PATHS = {
  diamonds: 'M50 1 89 50 50 99 11 50Z',
  hearts: 'M50 94C41 84 3 55 3 30C3 1 37 -2 50 21C63 -2 97 1 97 30C97 55 59 84 50 94Z',
  spades: 'M50 2C36 20 4 38 4 58C4 81 32 88 46 67Q45 86 31 97H69Q55 86 54 67C68 88 96 81 96 58C96 38 64 20 50 2Z',
  clubs: 'M50 3C26 3 20 30 36 44C10 31 -8 60 9 77C20 88 38 84 46 68Q45 86 31 97H69Q55 86 54 68C62 84 80 88 91 77C108 60 90 31 64 44C80 30 74 3 50 3Z',
};

export function suitIcon(suit, className) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', SUIT_PATHS[suit]);
  path.setAttribute('fill', 'currentColor');
  svg.appendChild(path);
  return svg;
}

export const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
export const SUIT_SYMBOLS = {
  clubs: '\u2663\uFE0E',
  diamonds: '\u2666\uFE0E',
  hearts: '\u2665\uFE0E',
  spades: '\u2660\uFE0E',
};
export const VALUE_LABELS = {
  1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7',
  8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K',
};

export function cardColor(suit) {
  return suit === 'diamonds' || suit === 'hearts' ? 'red' : 'black';
}

export function pipLayout(value) {
  return PIP_LAYOUTS[value] || [];
}

export function formatCardLabel(card, valueLabels = VALUE_LABELS, suitSymbols = SUIT_SYMBOLS) {
  return `${valueLabels[card.value]}${suitSymbols[card.suit]}`;
}

// Each game supplies its existing view refresh, never its deal/reset function.
export function createGameCardRenderer(redraw) {
  const renderer = new CardRenderer();
  const initial = mountDeckPicker(document.querySelector('#options-modal .ms-modal-body'), id => {
    if (renderer.setDeckStyle(id)) redraw();
  });
  renderer.setDeckStyle(initial);
  return renderer;
}

export class CardRenderer {
  constructor(options = {}) {
    this.suitSymbols = options.suitSymbols || SUIT_SYMBOLS;
    this.valueLabels = options.valueLabels || VALUE_LABELS;
    this._pipLayout = options.pipLayout;
    this.setDeckStyle(options.deck);
    this.faceValueStart = options.faceValueStart ?? 11;
    this.classes = { ...DEFAULT_CLASSES, ...(options.classes || {}) };
    this.stateClasses = { ...DEFAULT_STATE_CLASSES, ...(options.stateClasses || {}) };
    this._cardPool = new Map();
  }

  setDeckStyle(id) {
    const next = resolveDeck(id);
    if (this.deckId === next) return false;
    this.deckId = next;
    this.deck = DECKS[next];
    this.suitIcon = this.deck.suitIcon ?? suitIcon;
    this.pipLayout = this._pipLayout ?? this.deck.pipLayout ?? pipLayout;
    return true;
  }

  formatCardLabel(card) {
    return formatCardLabel(card, this.valueLabels, this.suitSymbols);
  }

  clearCardPool() {
    this._cardPool.clear();
  }

  getCardElement(card, options = {}) {
    if (!card || card.id == null) return this.createCardElement(card, options);
    let el = this._cardPool.get(card.id);
    if (!el) {
      el = this.createCardElement(card, options);
      this._cardPool.set(card.id, el);
    } else {
      this.updateCardElement(el, card, options);
    }
    return el;
  }

  resetCardInlineStyles(el) {
    if (!el) return;
    el.style.top = '';
    el.style.left = '';
    el.style.zIndex = '';
  }

  updateCardElement(el, card, options = {}) {
    if (!el) return this.createCardElement(card, options);
    const { faceUp, className, dataset, skin, size } = options;
    Object.assign(el.dataset, dataset);
    el.dataset.deck = this.deckId;
    if (card?.id != null) el.dataset.cardId = card.id;
    else delete el.dataset.cardId;
    if (skin) el.dataset.skin = skin;
    if (size) el.dataset.size = size;

    // Reset classes
    el.className = this.classes.card;
    if (className) {
      const tokens = Array.isArray(className) ? className : String(className).split(' ');
      tokens.filter(Boolean).forEach((c) => el.classList.add(c));
    }

    const showFace = faceUp ?? (card && card.faceUp);
    const cache = el._cardCache || (el._cardCache = {});

    if (!card || !showFace) {
      el.classList.add(this.stateClasses.faceDown);
      if (cache.content?.parentElement === el) el.removeChild(cache.content);
      cache.cardKey = null;
      return el;
    }

    if (cardColor(card.suit) === 'red') el.classList.add(this.stateClasses.red);

    const cardKey = `${this.deckId}|${card.value}|${card.suit}`;
    const isFace = card.value >= this.faceValueStart;

    // Reuse card nodes, including when switching art midway through a deal.
    if (cache.cardKey === cardKey && cache.isFace === isFace) {
      if (cache.content && cache.content.parentElement !== el) el.appendChild(cache.content);
      return el;
    }

    let content = cache.content;
    if (!content) {
      content = document.createElement('div');
      cache.content = content;
    }
    content.className = this.classes.content;
    while (content.firstChild) content.removeChild(content.firstChild);

    content.setAttribute('aria-label', this.formatCardLabel(card));
    content.setAttribute('role', 'img');
    content.appendChild(this._buildCorner(this.classes.cornerTop, card));
    content.appendChild(this._buildCorner(this.classes.cornerBottom, card));

    const art = this.deck.renderArt?.(card, this);
    if (isFace) {
      const face = document.createElement('div');
      face.className = this.classes.faceLabel;
      if (art) face.append(art);
      else {
        face.classList.add('court-letter');
        face.textContent = this.valueLabels[card.value];
      }
      content.appendChild(face);
    } else if (art) {
      content.append(art);
    } else {
      const pips = document.createElement('div');
      pips.className = this.classes.pips;
      if (card.value === 1) pips.classList.add('pips-ace');
      for (const [x, y] of this.pipLayout(card.value)) {
        const pip = this.suitIcon(card.suit, this.classes.pip);
        pip.style.left = x + '%';
        pip.style.top = y + '%';
        if (y > 50) pip.classList.add('inverted');
        pips.appendChild(pip);
      }
      content.append(pips, this.suitIcon(card.suit, 'compact-suit'));
    }

    if (content.parentElement !== el) el.appendChild(content);
    cache.cardKey = cardKey;
    cache.isFace = isFace;
    return el;
  }

  createCardElement(card, options = {}) {
    return this.updateCardElement(document.createElement('div'), card, options);
  }

  _buildCorner(className, card) {
    const corner = document.createElement('div');
    corner.className = className;
    corner.append(this.valueLabels[card.value], this.suitIcon(card.suit, 'corner-suit'));
    return corner;
  }

  // Layout helper methods
  createStackElement(options = {}) {
    const el = document.createElement('div');
    el.className = 'card-stack';
    if (options.spacing != null) {
      // Absolute children cannot expand the column on their own.
      const offset = Math.max(0, options.length - 1) * options.spacing;
      el.style.minHeight = `calc(var(--card-height) + ${offset}px)`;
    }
    if (options.className) el.classList.add(...options.className.split(' ').filter(Boolean));
    if (options.dataset) Object.entries(options.dataset).forEach(([k, v]) => el.dataset[k] = v);
    return el;
  }

  createRowElement(options = {}) {
    const el = document.createElement('div');
    el.className = 'card-row';
    if (options.nowrap) el.classList.add('card-row--nowrap');
    if (options.scroll) el.classList.add('card-row--scroll');
    return el;
  }

  applyRowClasses(el, options = {}) {
    if (!el) return el;
    el.classList.add('card-row');
    if (options.nowrap) el.classList.add('card-row--nowrap');
    if (options.scroll) el.classList.add('card-row--scroll');
    return el;
  }
}
