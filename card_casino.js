import { bindCardSettings } from './card_settings.js';
import { motionEnabled, reducedMotion } from './card_effects.js';

const byId = id => document.getElementById(id);

export function bindCasino(storageKey, showStats) {
  byId('haptic-option').hidden = !navigator.vibrate;
  bindCardSettings({ storageKey });
  const setMotion = () => document.body.classList.toggle('instant', !motionEnabled());
  byId('instant').onchange = setMotion;
  reducedMotion.addEventListener('change', setMotion);
  setMotion();
  for (const button of document.querySelectorAll('[data-open]')) {
    button.onclick = () => {
      if (button.dataset.open === 'stats') showStats();
      byId(button.dataset.open).showModal();
    };
  }
}

export function showRows(rows, results = byId('results')) {
  results.replaceChildren();
  for (const [label, value] of Object.entries(rows)) {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    results.append(dt, dd);
  }
}

export function ignoreShortcut(event) {
  return event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
    event.target.closest('input, select, textarea') || document.querySelector('dialog[open]');
}

export function haptic() {
  if (byId('haptic').checked) navigator.vibrate?.(15);
}

export function money(n, signed = false) {
  const sign = n < 0 ? '-' : signed && n > 0 ? '+' : '';
  return sign + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0 });
}
