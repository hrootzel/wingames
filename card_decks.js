import { readSetting, writeSetting } from './card_settings.js';
import { courtPortrait } from './card_courts.js';
import { masquePortrait, masqueSuitIcon } from './card_masques.js';

// Add a stable id and label here to expose a deck in every game. All hooks are
// optional. renderArt returns a new node for the center, or null for the usual
// pips / rank letter. Corners, accessibility and game interactions stay shared.
// suitIcon(suit, className) and pipLayout(value) can override the shared SVGs
// and pip coordinates. Scope colors and backs in cards.css with [data-deck].
export const DECKS = {
  geometric: {
    label: 'Geometric',
    renderArt(card, renderer) {
      const portrait = courtPortrait(card.value);
      if (!portrait) return null;
      const art = document.createDocumentFragment();
      art.append(portrait, renderer.suitIcon(card.suit, 'court-seal'));
      return art;
    },
  },
  classic: { label: 'Classic' },
  masques: {
    label: 'Masques',
    suitIcon: masqueSuitIcon,
    renderArt: masquePortrait,
  },
};

export const DEFAULT_DECK = 'geometric';
const STORAGE_KEY = 'wingames.deck';

export function resolveDeck(id) {
  return Object.hasOwn(DECKS, id) ? id : DEFAULT_DECK;
}

// Storage can be unavailable in private browsing or on local files.
export function mountDeckPicker(container, onChange) {
  const label = document.createElement('label');
  label.className = 'deck-picker';
  const select = document.createElement('select');
  select.id = 'deck-style';
  for (const [id, deck] of Object.entries(DECKS)) {
    select.add(new Option(deck.label, id));
  }
  label.append('Deck', select);
  container.append(label);

  function show(id) {
    select.value = resolveDeck(id);
    document.documentElement.dataset.deck = select.value;
    return select.value;
  }

  select.addEventListener('change', () => {
    onChange(show(select.value));
    writeSetting(STORAGE_KEY, select.value);
  });
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) onChange(show(event.newValue));
  });
  return show(readSetting(STORAGE_KEY));
}
