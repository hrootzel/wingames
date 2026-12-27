// Shared controls for the solitaire pages. Use each game's existing Undo
// button so its rules about when undo is available stay in one place.
const settings = document.getElementById('options');
const undo = document.getElementById('undo');
const instructions = document.getElementById('instructions');
const tools = document.createElement('div');
tools.className = 'table-tools';
const help = document.createElement('button');
help.className = 'icon-button';
help.textContent = '?';
help.title = 'How to play';
help.setAttribute('aria-label', help.title);
help.setAttribute('aria-haspopup', 'dialog');
help.setAttribute('aria-controls', 'how-to-play');
settings.before(tools);
tools.append(help, settings);

const dialog = document.createElement('dialog');
dialog.className = 'card-settings ms-modal-card';
dialog.id = 'how-to-play';
dialog.setAttribute('aria-labelledby', 'help-title');
dialog.innerHTML = `
  <header class="ms-modal-header"><h2 id="help-title">How to play</h2></header>
  <p>Undo your last move with Ctrl+Z or Command+Z.</p>
  <form method="dialog" class="ms-modal-actions"><button>Close</button></form>`;
instructions.hidden = false;
dialog.querySelector('header').after(instructions);
document.body.append(dialog);
help.addEventListener('click', () => dialog.showModal());
dialog.addEventListener('keydown', event => event.stopPropagation());

undo.title = 'Undo (Ctrl+Z or Command+Z)';
undo.setAttribute('aria-keyshortcuts', 'Control+z Meta+z');
document.addEventListener('keydown', event => {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return;
  if (event.defaultPrevented || event.repeat || event.shiftKey || event.altKey || undo.disabled) return;
  if (event.target.isContentEditable || event.target.closest('input, select, textarea')) return;
  if (document.querySelector('dialog[open], .ms-modal:not(.hidden)')) return;
  event.preventDefault();
  undo.click();
});
