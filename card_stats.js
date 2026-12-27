import { readSetting, writeSetting } from './card_settings.js';

function getStats(key) {
  const defaults = { played: 0, wins: 0, clean: 0, streak: 0, longest: 0, totalTime: 0, hints: 0 };
  try { return { ...defaults, ...JSON.parse(readSetting(key)) }; }
  catch { return defaults; }
}

export function recordResult(key, won, seconds, moves, hints) {
  const stats = getStats(key);
  stats.played++;
  stats.streak = won ? stats.streak + 1 : 0;
  stats.longest = Math.max(stats.streak, stats.longest);
  if (won) {
    stats.wins++;
    if (!hints) stats.clean++;
    stats.quickest = Math.min(seconds, stats.quickest ?? Infinity);
    stats.fewest = Math.min(moves, stats.fewest ?? Infinity);
    stats.totalTime += seconds;
  }
  writeSetting(key, JSON.stringify(stats));
}

export function recordHint(key) {
  const stats = getStats(key);
  stats.hints++;
  writeSetting(key, JSON.stringify(stats));
}

function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function statsRows(key) {
  const s = getStats(key);
  const awards = [];
  if (s.wins) awards.push('First win');
  if (s.clean) awards.push('Won without hints');
  if (s.longest >= 3) awards.push('Three wins in a row');
  if (s.wins >= 10) awards.push('Ten wins');
  return {
    'Deals played': s.played,
    Wins: s.wins,
    'Win rate': s.played ? Math.round(s.wins * 100 / s.played) + '%' : '—',
    'Current streak': s.streak,
    'Best streak': s.longest,
    'Fastest win': s.wins ? clock(s.quickest) : '—',
    'Average win': s.wins ? clock(Math.round(s.totalTime / s.wins)) : '—',
    'Fewest moves': s.fewest ?? '—',
    'Hints used': s.hints,
    'Wins without hints': s.clean,
    Achievements: awards.join(' · ') || 'Win a deal to earn your first award.',
  };
}
