import { SIZES } from './slitherlink_generator.js';

const $ = id => document.getElementById(id);
const dialog = $('generator');
const size = $('gen-size');
const level = $('gen-level');
const seed = $('gen-seed');
const status = $('gen-status');
const randomSeed = () => 1 + Math.floor(Math.random() * 0xffffffff);

// Versioned links reproduce the puzzle, never the player's marks.
export function codeOf(puzzle) {
  return 'sl' + (puzzle.version ?? 2) + '-' + puzzle.level + '-' + puzzle.size + '-' + puzzle.seed;
}

export function parseCode(code) {
  if (typeof code !== 'string') return null;
  const match = /^sl([12])-(easy|medium|hard|extreme)-([1-9]\d?)-([1-9]\d{0,9})$/.exec(code);
  if (!match || !SIZES.includes(+match[3]) || +match[4] > 0xffffffff) return null;
  return { version: +match[1], level: match[2], size: +match[3], seed: +match[4] };
}

// One worker at a time. A completed background request holds at most one
// spare puzzle. Terminating the worker also interrupts a busy solver.
export function setupGeneration({ pause, resume, load }) {
  let worker, timeout, spare;
  let foreground = false;
  for (const n of SIZES) size.add(new Option(n + '×' + n, String(n)));
  for (const option of $('diff-select').options) level.add(option.cloneNode(true));

  function stop() {
    clearTimeout(timeout);
    worker?.terminate();
    worker = null;
  }

  function busy(value) {
    for (const field of [size, level, seed, $('gen-start')]) field.disabled = value;
    foreground = value;
  }

  function run(params, background, retry) {
    stop();
    function failed(reason) {
      stop();
      if (background) return;
      if (retry) {
        run({ ...params, seed: randomSeed() }, false, false);
        return;
      }
      busy(false);
      status.textContent = reason;
    }
    try {
      const job = new Worker(new URL('./slitherlink_worker.js', import.meta.url), { type: 'module' });
      worker = job;
      job.onmessage = ({ data }) => {
        if (worker !== job || (!background && !dialog.open)) return;
        if (data.error) return failed(data.error);
        stop();
        if (background) spare = data.puzzle;
        else {
          busy(false);
          dialog.close();
          load(data.puzzle);
        }
      };
      job.onerror = () => {
        if (worker === job) failed('Unable to run the generator. Check the local server and try again.');
      };
      timeout = setTimeout(() => failed('Generation timed out. Try a new seed.'), params.size >= 12 ? 20000 : 8000);
      job.postMessage(params);
    } catch {
      failed('This browser could not start the puzzle worker.');
    }
  }

  function generate(version = 2) {
    const text = seed.value.trim();
    const params = { version, size: +size.value, level: level.value, seed: text ? Number(text) : randomSeed() };
    if (text && (!/^\d+$/.test(text) || params.seed < 1 || params.seed > 0xffffffff)) {
      status.textContent = 'Enter a seed between 1 and 4294967295.';
      seed.focus();
      return;
    }
    if (!text && spare?.level === params.level && spare.size === params.size) {
      const ready = spare;
      spare = null;
      dialog.close();
      load(ready);
      return;
    }
    busy(true);
    status.textContent = 'Generating and checking for a unique solution…';
    run(params, false, !text);
  }

  function open(params, immediate = false) {
    pause();
    size.value = params.size;
    level.value = params.level;
    seed.value = params.seed ?? '';
    status.textContent = '';
    dialog.showModal();
    if (immediate) generate(params.version);
  }

  function prepare(params) {
    stop();
    spare = null;
    if (params) run({ size: params.size, level: params.level, seed: randomSeed() }, true, false);
  }

  $('generate-form').onsubmit = event => {
    event.preventDefault();
    generate();
  };
  function cancel() {
    if (foreground) {
      stop();
      busy(false);
    }
    dialog.close();
    resume();
  }
  $('gen-cancel').onclick = cancel;
  dialog.oncancel = event => {
    event.preventDefault();
    cancel();
  };
  return { open, prepare };
}
