import { DealHistory } from './card_history.js';
import { recordHint, recordResult, statsRows } from './card_stats.js';
import { readSetting } from './card_settings.js';
import { burstStars, motionEnabled } from './card_effects.js';
import { animateTable, bindTable, cardPositions, confirmDeal, displayHint, refreshTable } from './solitaire_ui.js';

export function createSession({ game, mode, current, restore, suggest, onResult }) {
  const saveKey = 'wingames.deal.v1.' + game;
  let history, run, pending, suggestion, initial, began, saveTimer;
  const key = () => 'wingames.records.' + game + '.' + run.mode;
  const seconds = () => current().timeSeconds ?? Math.floor((run.elapsed + (began ? Date.now() - began : 0)) / 1000);
  const ended = () => Boolean(current().won || current().holeOver || current().blocked);

  function save() {
    clearTimeout(saveTimer);
    if (!history) return;
    const data = { run: { ...run, elapsed: seconds() * 1000 }, state: history.pack(current()), history };
    try {
      localStorage.setItem(saveKey, JSON.stringify(data));
    } catch {
      // Preserve the deal and the entire live history even when storage is full.
      data.history = { ...history, past: [], future: [], offset: history.moves };
      try { localStorage.setItem(saveKey, JSON.stringify(data)); }
      catch { /* Storage disabled. The game remains playable in memory. */ }
    }
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 100);
  }
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
  });

  function hideHint() {
    suggestion = null;
    displayHint(null);
  }
  function toggle() {
    if (suggestion) return hideHint();
    if (ended()) return;
    suggestion = suggest();
    run.hints++;
    recordHint(key());
    displayHint(suggestion);
    scheduleSave();
  }
  document.querySelector('.board').addEventListener('pointerdown', hideHint, true);

  function result(won) {
    if (run.counted) return;
    run.counted = true;
    recordResult(key(), won, seconds(), current().moves ?? history.moves, run.hints);
    onResult?.(won);
  }

  function abandon() {
    if (history && run.started && !run.counted) result(false);
  }

  function start() {
    history = new DealHistory(current());
    run = { mode: mode(), started: false, counted: false, hints: 0, elapsed: 0 };
    began = pending = null;
    initial = true;
    hideHint();
    scheduleSave();
  }

  function resume() {
    try {
      const data = JSON.parse(readSetting(saveKey));
      if (!data || data.run.mode !== mode()) return false;
      history = new DealHistory(null, data.history);
      const state = history.unpack(data.state);
      run = data.run;
      if (run.started && !state.won && !state.holeOver && !state.blocked) began = Date.now();
      restore(state, 'Resumed your deal.');
      return true;
    } catch {
      history = null;
      return false;
    }
  }

  function before() {
    hideHint();
    pending = { state: history.pack(current()), positions: cardPositions() };
  }

  function rendered() {
    if (!history) return;
    if (pending) {
      history.record(pending.state);
      if (!began) began = Date.now();
      run.started = true;
      animateTable(pending.positions);
      pending = null;
      scheduleSave();
    } else if (initial) {
      animateTable(new Map(), true);
      initial = false;
    }
    refreshTable(history, ended());
    if (suggestion) displayHint(suggestion);
  }

  function finish() {
    if (current().won) result(true);
    run.elapsed = seconds() * 1000;
    began = null;
    refreshTable(history, true);
    if (current().won && motionEnabled()) burstStars(document.querySelector('.board'), 3);
    scheduleSave();
  }

  function restoreBoard(state, message) {
    const positions = cardPositions();
    hideHint();
    document.querySelectorAll('.spark').forEach(el => el.remove());
    restore(state, message);
    began = history.moves && !ended() ? Date.now() : null;
    animateTable(positions);
    scheduleSave();
  }
  function travel(redo) {
    const state = history.travel(current(), redo);
    if (!state) return;
    run.elapsed = seconds() * 1000;
    restoreBoard(state, redo ? 'Move redone.' : 'Move undone.');
  }
  function replay() {
    confirmDeal('Restart this deal?', () => {
      run.elapsed = 0;
      restoreBoard(history.restart(), 'Same deal, fresh start.');
    });
  }
  function requestNew(proceed) {
    if (run.started && !ended()) confirmDeal('Leave this deal?', proceed);
    else proceed();
  }
  function statsData() {
    return { mode: run.mode, rows: statsRows(key()) };
  }
  bindTable({ travel, toggle, replay, statsData });
  return { start, resume, before, rendered, finish, abandon, requestNew, travel,
    cancel: () => { pending = null; } };
}
