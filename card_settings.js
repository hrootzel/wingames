// Storage may be unavailable on local files or when site data is blocked.
export function readSetting(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function writeSetting(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Keep the in-memory choice. */ }
}

function valueOf(control) {
  return control.type === 'checkbox' ? control.checked : control.value;
}

function restore(control, value) {
  if (control.type === 'checkbox') {
    if (typeof value === 'boolean') control.checked = value;
  } else if (Array.from(control.options).some(option => option.value === value)) {
    control.value = value;
  }
}

// data-redeal fields are drafts until New Game is pressed. Other changes
// (including the shared deck picker) take effect without replacing a deal.
export function bindCardSettings({ storageKey, onRedeal } = {}) {
  const dialog = document.getElementById('options-modal');
  const open = document.getElementById('options');
  const close = document.getElementById('options-close');
  const controls = [...dialog.querySelectorAll('select:not(#deck-style), input[type=checkbox]:not([data-solitaire-preference])')];
  const rules = controls.filter(control => control.hasAttribute('data-redeal'));
  const original = new Map();
  if (storageKey) {
    let saved;
    try { saved = JSON.parse(readSetting(storageKey)); } catch { /* Ignore invalid settings. */ }
    for (const control of controls) restore(control, saved?.[control.id]);
  }

  function save() {
    if (!storageKey) return;
    const values = controls.map(control => [control.id, original.get(control) ?? valueOf(control)]);
    writeSetting(storageKey, JSON.stringify(Object.fromEntries(values)));
  }

  const apply = document.createElement('button');
  apply.textContent = 'Start New Game';
  const hint = document.createElement('p');
  hint.className = 'modal-hint';
  hint.setAttribute('role', 'status');
  hint.textContent = 'Start a new game to apply the rule changes.';
  if (rules.length) {
    close.after(apply);
    close.parentElement.before(hint);
  }

  function updateActions() {
    const changed = rules.some(control => valueOf(control) !== original.get(control));
    apply.hidden = hint.hidden = !changed;
    close.textContent = changed ? 'Keep game' : 'Close';
    close.classList.toggle('secondary', changed);
  }

  function discard() {
    for (const [control, value] of original) restore(control, value);
    dialog.close();
  }

  open.addEventListener('click', () => {
    for (const control of rules) original.set(control, valueOf(control));
    updateActions();
    dialog.showModal();
  });
  dialog.addEventListener('change', event => {
    if (original.has(event.target)) updateActions();
    else if (controls.includes(event.target)) save();
  });
  apply.addEventListener('click', () => {
    original.clear();
    save();
    dialog.close();
    onRedeal();
  });
  close.addEventListener('click', discard);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    discard();
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) discard();
  });
  // Keep game shortcuts out of the native modal while preserving Escape and Tab.
  dialog.addEventListener('keydown', event => event.stopPropagation());
}
