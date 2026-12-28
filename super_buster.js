import { SfxEngine } from './sfx_engine.js';
import { BANK_SUPERBUSTER } from './sfx_bank_super_buster.js';
import { drawBackground, drawHarpoon, drawBall, drawPlayer, drawPowerup } from './super_buster_sprite.js';
import { initGameShell } from './game-shell.js';
import {
  clamp,
  normalizeLevelPack,
  makeBall,
  advanceHarpoon,
  updateBall,
  clampBallVelocity,
  collideBallWithSolid,
  harpoonHitsBall,
  findBulletSolidHit,
  updatePlayerMovement,
} from './super_buster_engine.mjs';

const WORLD_W = 640;
const WORLD_H = 360;
const FLOOR_Y = WORLD_H - 24;

// Calibrated so each bubble size traces a distinct arc below the ceiling (95, 149, 199, 247px)
const BASE_GRAVITY = 680;
const RADIUS = [10, 16, 24, 34];
const BASE_JUMP_SPEED = [360, 450, 520, 580];
const BASE_VX_MAG = [132, 120, 108, 96];
const SCORE_RULES = {
  ballPop: 100,
  itemPickup: 500,
  fruitPickup: 1000,
  starBonus: 1000,
  timeBonusPerSec: 20,
  perfectBonus: 1000,
};
const LIFE_MILESTONES = [30000, 100000, 250000, 500000];
const STARTING_LIVES = 3;
const MOVE_SFX_INTERVAL = 0.09;
const BALL_CAP_FACTOR = 1.08;
const POWERUP_FALL_GRAVITY = 420;
const POWERUP_LIFETIME = 9;
const BULLET_SPEED = 560;
const BULLET_COOLDOWN = 0.085;
const SOLID_CRUMBLE_DURATION = 0.24;
const MAX_FRAME_DT = 0.05;
const WEAPON_TYPES = {
  single: 'single',
  sticky: 'sticky',
  double: 'double',
  gun: 'gun',
};
const WEAPON_LABELS = {
  single: 'Harpoon',
  sticky: 'Power Wire',
  double: 'Double Harpoon',
  gun: 'Vulcan Gun',
};
const POWERUP_TYPES = ['shield', 'sticky', 'double', 'gun', 'slow', 'freeze', 'dynamite', 'life', 'single', 'fruit'];
const MODE_TYPES = ['campaign', 'endless'];
const LEVEL_PACKS = {
  v1: { id: 'v1', name: 'Classic Tour (v1)', path: './levels/levelpack_v1.json' },
  v2: { id: 'v2', name: 'Curated 40 (v2)', path: './levels/levelpack_v2.json' },
};
const LEVEL_PACK_IDS = Object.keys(LEVEL_PACKS);
const POWERUP_ALIAS = {
  'two ropes': 'double',
  tworopes: 'double',
  double: 'double',
  'metal rope': 'sticky',
  metalrope: 'sticky',
  sticky: 'sticky',
  gun: 'gun',
  hourglass: 'slow',
  slow: 'slow',
  clock: 'freeze',
  freeze: 'freeze',
  'blue goo': 'shield',
  shield: 'shield',
  dynamite: 'dynamite',
  '1-up': 'life',
  '1up': 'life',
  life: 'life',
  fruit: 'fruit',
  single: 'single',
  none: null,
};

const STORAGE = {
  settings: 'super_buster:v1:settings',
  highScores: 'super_buster:v1:highscores',
};

const DEFAULT_SETTINGS = {
  levelPack: 'v1',
  mode: 'campaign',
  startLevel: 1,
  difficulty: 'normal',
  music: true,
  showDebug: false,
  volume: 0.6,
};

// Scale gravity ~ speedMul^2 so harder difficulties accelerate pace while preserving exact arc heights
const DIFFICULTY_PRESETS = {
  easy: { name: 'Easy', speedMul: 0.88, gravityMul: 0.78, timeMul: 1.12, bonusDropChance: 0.2 },
  normal: { name: 'Normal', speedMul: 1.0, gravityMul: 1.0, timeMul: 1.0, bonusDropChance: 0.1 },
  hard: { name: 'Hard', speedMul: 1.14, gravityMul: 1.3, timeMul: 0.9, bonusDropChance: 0.05 },
  nightmare: { name: 'Nightmare', speedMul: 1.28, gravityMul: 1.64, timeMul: 0.82, bonusDropChance: 0.02 },
};

const GameState = {
  LEVEL_START: 'LEVEL_START',
  PLAYING: 'PLAYING',
  PLAYER_HIT: 'PLAYER_HIT',
  LEVEL_CLEAR: 'LEVEL_CLEAR',
  GAME_OVER: 'GAME_OVER',
};

const DEFAULT_LEVELS = [
  {
    id: 'L1',
    name: 'Level 1',
    timeLimitSec: 60,
    geometry: { solids: [], ladders: [] },
    balls: [
      { size: 3, x: 160, y: 120, dir: 1 },
    ],
  },
  {
    id: 'L2',
    name: 'Level 2',
    timeLimitSec: 60,
    geometry: { solids: [], ladders: [] },
    balls: [
      { size: 3, x: 140, y: 140, dir: 1 },
      { size: 2, x: 420, y: 110, dir: -1 },
    ],
  },
  {
    id: 'L3',
    name: 'Level 3',
    timeLimitSec: 60,
    geometry: { solids: [], ladders: [] },
    balls: [
      { size: 3, x: 200, y: 90, dir: 1 },
      { size: 3, x: 440, y: 90, dir: -1 },
    ],
  },
  {
    id: 'L4',
    name: 'Level 4',
    timeLimitSec: 60,
    geometry: { solids: [], ladders: [] },
    balls: [
      { size: 2, x: 140, y: 80, dir: 1 },
      { size: 2, x: 320, y: 120, dir: -1 },
      { size: 2, x: 500, y: 80, dir: 1 },
    ],
  },
];
let LEVELS = DEFAULT_LEVELS;

const BALL_COLORS = [
  { base: '#7dd3fc', highlight: '#e0f2fe', shadow: '#0284c7' },
  { base: '#fda4af', highlight: '#ffe4e6', shadow: '#e11d48' },
  { base: '#a7f3d0', highlight: '#ecfdf5', shadow: '#059669' },
  { base: '#fde68a', highlight: '#fef3c7', shadow: '#d97706' },
];

const FIXED_DT = 1 / 120;

const canvas = document.getElementById('buster-canvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('score');
const highScoreEl = document.getElementById('high-score');
const levelEl = document.getElementById('level');
const livesEl = document.getElementById('lives');
const statusEl = document.getElementById('status');
const timeEl = document.getElementById('time');
const weaponBadgeEl = document.getElementById('weapon-badge');
const comboBadgeEl = document.getElementById('combo-badge');
const fxBadgeEl = document.getElementById('fx-badge');
const newBtn = document.getElementById('new-game');
const pauseBtn = document.getElementById('pause-btn');
const muteBtn = document.getElementById('mute-btn');
const touchControlsEl = document.getElementById('touch-controls');
const settingsToggle = document.getElementById('settings-toggle');
const settingsModal = document.getElementById('settings-modal');
const settingsClose = document.getElementById('settings-close');
const settingsApply = document.getElementById('settings-apply');
const settingsCancel = document.getElementById('settings-cancel');
const optDifficulty = document.getElementById('opt-difficulty');
const optMode = document.getElementById('opt-mode');
const optLevelPack = document.getElementById('opt-levelpack');
const optStartLevel = document.getElementById('opt-start-level');
const optMusic = document.getElementById('opt-music');
const optDebug = document.getElementById('opt-debug');
const optVolume = document.getElementById('opt-volume');

const EFFECT_DURATION = {
  slow: 10,
  freeze: 4.5,
};

const sfx = new SfxEngine({ master: DEFAULT_SETTINGS.volume });
let audioUnlocked = false;
let isMuted = false;

const keyInput = {
  left: false,
  right: false,
  up: false,
  down: false,
  fireHeld: false,
};

const touchInput = {
  left: false,
  right: false,
  up: false,
  down: false,
  fireHeld: false,
};

const padInput = {
  left: false,
  right: false,
  up: false,
  down: false,
  fireHeld: false,
  prevFireHeld: false,
  prevStartHeld: false,
};

const input = {
  left: false,
  right: false,
  up: false,
  down: false,
  fireHeld: false,
  fireQueue: 0,
};

function queueFirePress() {
  input.fireQueue = Math.min(2, input.fireQueue + 1);
}

function clearHeldInputs() {
  keyInput.left = false;
  keyInput.right = false;
  keyInput.up = false;
  keyInput.down = false;
  keyInput.fireHeld = false;
  touchInput.left = false;
  touchInput.right = false;
  touchInput.up = false;
  touchInput.down = false;
  touchInput.fireHeld = false;
  padInput.left = false;
  padInput.right = false;
  padInput.up = false;
  padInput.down = false;
  padInput.fireHeld = false;
  input.left = false;
  input.right = false;
  input.up = false;
  input.down = false;
  input.fireHeld = false;
  input.fireQueue = 0;
}

function syncCombinedInput() {
  input.left = keyInput.left || touchInput.left || padInput.left;
  input.right = keyInput.right || touchInput.right || padInput.right;
  input.up = keyInput.up || touchInput.up || padInput.up;
  input.down = keyInput.down || touchInput.down || padInput.down;
  input.fireHeld = keyInput.fireHeld || touchInput.fireHeld || padInput.fireHeld;
}

const game = {
  player: {
    x: WORLD_W * 0.5,
    y: FLOOR_Y,
    w: 22,
    h: 28,
    speed: 220,
    climbSpeed: 170,
    hitR: 12,
    onLadder: false,
    ladderIndex: -1,
    gapBridgeRemaining: 0,
    gapBridgeY: FLOOR_Y,
    vy: 0,
    facing: 1,
    shootTimer: 0,
    weaponType: WEAPON_TYPES.single,
    weaponTimer: 0,
    shieldCharges: 0,
    bulletCooldown: 0,
    invulnTimer: 0,
    spawnGraceTimer: 0,
    isMoving: false,
    isClimbingMoving: false,
    animTime: 0,
  },
  harpoons: [],
  bullets: [],
  powerups: [],
  balls: [],
  particles: [],
  popups: [],
  topSpawns: [],
  geometry: { solids: [], ladders: [] },
  levelIndex: 0,
  levelTimeLeft: 0,
  score: 0,
  lives: STARTING_LIVES,
  nextLifeMilestoneIndex: 0,
  nextLifeScore: LIFE_MILESTONES[0],
  newHighScore: false,
  victory: false,
  paused: false,
  preserveLoadoutNext: false,
  moveSfxTimer: MOVE_SFX_INTERVAL,
  state: GameState.LEVEL_START,
  stateTimer: 0,
  status: 'Ready.',
  tuning: null,
  levelStartLives: STARTING_LIVES,
  slowTimer: 0,
  freezeTimer: 0,
  endlessSpawnTimer: 0,
  dynamiteWavesLeft: 0,
  dynamiteWaveTimer: 0,
  chainSize: -1,
  chainCount: 0,
  panicPops: 0,
  panicLevel: 1,
  panicGauge: 0,
  stageBannerTimer: 0,
  stageBannerTitle: '',
  stageBannerSub: '',
  lastClearSummary: null,
  shakeTimer: 0,
  shakeMag: 0,
  flashAlpha: 0,
  flashColor: '#ffffff',
  lastLowTimeSec: 11,
  bgmTimer: 0,
  bgmStep: 0,
  dropRngState: 0,
  levelPopCounter: 0,
  levelSolidBreakCounter: 0,
};

function loadHighScores() {
  try {
    const raw = localStorage.getItem(STORAGE.highScores);
    if (!raw) return { campaign: 0, endless: 0 };
    const parsed = JSON.parse(raw);
    return {
      campaign: Math.max(0, Math.floor(Number(parsed?.campaign) || 0)),
      endless: Math.max(0, Math.floor(Number(parsed?.endless) || 0)),
    };
  } catch (err) {
    return { campaign: 0, endless: 0 };
  }
}

function saveHighScores(scores) {
  try {
    localStorage.setItem(STORAGE.highScores, JSON.stringify(scores));
  } catch (err) {
    // ignore
  }
}

const highScores = loadHighScores();

function getCurrentHighScore() {
  return highScores[settings.mode] || 0;
}

function addScreenShake(duration, magnitude) {
  game.shakeTimer = Math.max(game.shakeTimer, duration);
  game.shakeMag = Math.max(game.shakeMag, magnitude);
}

function triggerScreenFlash(color, alpha = 0.35) {
  game.flashColor = color;
  game.flashAlpha = Math.max(game.flashAlpha, alpha);
}

function spawnParticles(x, y, color, count = 10, speed = 130, ringRadius = 0) {
  if (ringRadius > 0) {
    game.particles.push({
      kind: 'ring',
      x,
      y,
      r: ringRadius * 0.45,
      maxR: ringRadius * 1.45,
      color,
      life: 0.24,
      maxLife: 0.24,
    });
  }
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const mag = speed * (0.45 + Math.random() * 0.75);
    const life = 0.25 + Math.random() * 0.25;
    game.particles.push({
      kind: 'dot',
      x,
      y,
      vx: Math.cos(angle) * mag,
      vy: Math.sin(angle) * mag - 30,
      r: 1.8 + Math.random() * 2.4,
      color,
      life,
      maxLife: life,
    });
  }
}

function spawnBrickDebris(solid) {
  const cx = solid.x + solid.w * 0.5;
  const cy = solid.y + solid.h * 0.5;
  const color = solid.kind === 'barrier' ? '#fca5a5' : '#fdba74';
  const pieces = Math.min(14, Math.max(6, Math.round((solid.w + solid.h) / 16)));
  for (let i = 0; i < pieces; i += 1) {
    const life = 0.35 + Math.random() * 0.25;
    game.particles.push({
      kind: 'chunk',
      x: solid.x + Math.random() * solid.w,
      y: solid.y + Math.random() * solid.h,
      vx: (Math.random() - 0.5) * 160,
      vy: -60 - Math.random() * 110,
      w: 3 + Math.random() * 4,
      h: 2.5 + Math.random() * 3.5,
      color,
      life,
      maxLife: life,
    });
  }
  spawnParticles(cx, cy, color, 4, 80);
}

function spawnFloatingText(x, y, text, color = '#fef08a', size = 11) {
  game.popups.push({
    x: clamp(x, 28, WORLD_W - 28),
    y: clamp(y, 20, FLOOR_Y - 10),
    vy: -42,
    text,
    color,
    size,
    life: 0.9,
    maxLife: 0.9,
  });
}

function updateFx(dt) {
  game.shakeTimer = Math.max(0, game.shakeTimer - dt);
  if (game.shakeTimer <= 0) game.shakeMag = 0;
  game.flashAlpha = Math.max(0, game.flashAlpha - dt * 1.6);
  game.stageBannerTimer = Math.max(0, game.stageBannerTimer - dt);

  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const p = game.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      game.particles.splice(i, 1);
      continue;
    }
    if (p.kind === 'ring') {
      const progress = 1 - p.life / p.maxLife;
      p.r = p.maxR * (0.3 + 0.7 * progress);
    } else {
      p.vy += 380 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  for (let i = game.popups.length - 1; i >= 0; i -= 1) {
    const pop = game.popups[i];
    pop.life -= dt;
    pop.y += pop.vy * dt;
    pop.vy *= 0.96;
    if (pop.life <= 0) {
      game.popups.splice(i, 1);
    }
  }

  for (let i = game.topSpawns.length - 1; i >= 0; i -= 1) {
    game.topSpawns[i].life -= dt;
    if (game.topSpawns[i].life <= 0) {
      game.topSpawns.splice(i, 1);
    }
  }
}

function addScore(points, popupX = null, popupY = null, label = null, color = '#fef08a') {
  const delta = Math.max(0, Math.round(points));
  if (delta <= 0) return;
  game.score += delta;
  if (game.score > (highScores[settings.mode] || 0)) {
    highScores[settings.mode] = game.score;
    game.newHighScore = true;
    saveHighScores(highScores);
  }
  while (game.score >= game.nextLifeScore) {
    game.lives = Math.min(9, game.lives + 1);
    game.nextLifeMilestoneIndex += 1;
    if (game.nextLifeMilestoneIndex < LIFE_MILESTONES.length) {
      game.nextLifeScore = LIFE_MILESTONES[game.nextLifeMilestoneIndex];
    } else {
      game.nextLifeScore += 250000;
    }
    sfx.play(BANK_SUPERBUSTER, 'extraLife');
    spawnFloatingText(game.player.x, game.player.y - 44, '1UP!', '#4ade80', 14);
    game.status = '1UP score bonus!';
  }
  if (popupX != null && popupY != null) {
    spawnFloatingText(popupX, popupY, label || `+${delta}`, color, label && label.includes('x') ? 12 : 10);
  }
}

// Lightweight upbeat arcade synth BGM (runs only after audio unlock when enabled & unpaused)
const BGM_BASS = [130.81, 130.81, 164.81, 196.0, 174.61, 174.61, 146.83, 196.0];
const BGM_LEAD = [523.25, 0, 659.25, 587.33, 523.25, 392.0, 440.0, 493.88, 523.25, 659.25, 783.99, 0, 659.25, 587.33, 523.25, 392.0];

function updateBgm(dt) {
  if (!audioUnlocked || isMuted || !settings.music || settings.volume <= 0) return;
  if (game.state !== GameState.PLAYING || isPaused()) return;
  const urgent = !isEndlessMode() && game.levelTimeLeft <= 10;
  const stepDur = urgent ? 0.125 : 0.165;
  game.bgmTimer -= dt;
  if (game.bgmTimer > 0) return;
  game.bgmTimer = stepDur;
  const step = game.bgmStep;
  game.bgmStep = (game.bgmStep + 1) % 16;

  const bass = BGM_BASS[step % BGM_BASS.length];
  if (bass) {
    sfx.tone({
      freq: bass,
      type: 'triangle',
      duration: stepDur * 0.85,
      volume: 0.028,
    });
  }
  const lead = BGM_LEAD[step % BGM_LEAD.length];
  if (lead) {
    sfx.tone({
      freq: urgent ? lead * 1.05946 : lead,
      type: 'square',
      duty: 0.25,
      duration: stepDur * 0.65,
      volume: 0.018,
    });
  }
}

function hash32(input) {
  let h = 2166136261 >>> 0;
  const str = String(input);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function initLevelDropRng(level) {
  const levelId = level?.id || `L${game.levelIndex + 1}`;
  game.dropRngState = (hash32(`drop:${settings.mode}:${levelId}:${game.levelIndex}`) ^ 0x9e3779b9) >>> 0;
  if (game.dropRngState === 0) game.dropRngState = 0x6d2b79f5;
  game.levelPopCounter = 0;
  game.levelSolidBreakCounter = 0;
}

function nextDropRand() {
  let x = game.dropRngState >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  game.dropRngState = x >>> 0;
  return (game.dropRngState >>> 0) / 4294967296;
}

function normalizePowerupName(value) {
  const key = String(value || '').trim().toLowerCase();
  if (!key) return null;
  if (Object.prototype.hasOwnProperty.call(POWERUP_ALIAS, key)) {
    return POWERUP_ALIAS[key];
  }
  return POWERUP_TYPES.includes(key) ? key : null;
}

function cloneGeometryForRuntime(geometry) {
  const solids = (geometry?.solids || []).map((rect) => ({
    ...rect,
    _hp: rect.destructible ? Math.max(1, Math.round(Number(rect.hitPoints) || 1)) : 0,
    _crumble: 0,
    _destroyed: false,
  }));
  const ladders = (geometry?.ladders || []).map((ladder) => ({ ...ladder }));
  return { solids, ladders };
}

function activeSolids(solids) {
  return (solids || []).filter((solid) => solid && !solid._destroyed && !solid.disabled);
}

function damageSolidFromHarpoon(solidIndex) {
  if (!Number.isFinite(solidIndex) || solidIndex < 0) return false;
  const solid = game.geometry?.solids?.[solidIndex];
  if (!solid || solid._destroyed || !solid.destructible) return false;
  solid._hp = Math.max(0, (Number.isFinite(solid._hp) ? solid._hp : Math.max(1, solid.hitPoints || 1)) - 1);
  if (solid._hp <= 0) {
    solid._destroyed = true;
    solid._crumble = SOLID_CRUMBLE_DURATION;
    spawnBrickDebris(solid);
    maybeSpawnSolidDrop(solid);
    game.status = `${solid.kind === 'barrier' ? 'Barrier' : 'Platform'} destroyed`;
    sfx.play(BANK_SUPERBUSTER, 'pop');
  } else {
    sfx.play(BANK_SUPERBUSTER, 'blockCrack');
    spawnParticles(solid.x + solid.w * 0.5, solid.y + solid.h * 0.5, '#fdba74', 5, 90);
  }
  return true;
}

function updateCrumblingSolids(dt) {
  const solids = game.geometry?.solids || [];
  for (let i = solids.length - 1; i >= 0; i -= 1) {
    const solid = solids[i];
    if (!solid || !solid._destroyed) continue;
    solid._crumble = Math.max(0, (Number(solid._crumble) || 0) - dt);
    if (solid._crumble <= 0) {
      solids.splice(i, 1);
    }
  }
}

let settings = loadSettings();

function scaleArray(values, mul) {
  return values.map((v) => v * mul);
}

function getPreset(diff) {
  return DIFFICULTY_PRESETS[diff] || DIFFICULTY_PRESETS.normal;
}

function buildTuning(currentSettings) {
  const preset = getPreset(currentSettings.difficulty);
  return {
    preset,
    gravity: BASE_GRAVITY * preset.gravityMul,
    jumpSpeed: scaleArray(BASE_JUMP_SPEED, preset.speedMul),
    vxMag: scaleArray(BASE_VX_MAG, preset.speedMul),
  };
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE.settings);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    const levelPack = LEVEL_PACK_IDS.includes(parsed.levelPack) ? parsed.levelPack : DEFAULT_SETTINGS.levelPack;
    const mode = MODE_TYPES.includes(parsed.mode) ? parsed.mode : DEFAULT_SETTINGS.mode;
    const startLevelNum = Number(parsed.startLevel);
    const startLevel = Number.isFinite(startLevelNum) ? clamp(Math.round(startLevelNum), 1, 40) : DEFAULT_SETTINGS.startLevel;
    const difficulty = Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, parsed.difficulty)
      ? parsed.difficulty
      : DEFAULT_SETTINGS.difficulty;
    const music = parsed.music !== false;
    const showDebug = parsed.showDebug === true;
    const volumeNum = Number(parsed.volume);
    const volume = Number.isFinite(volumeNum) ? clamp(volumeNum, 0, 1) : DEFAULT_SETTINGS.volume;
    return { levelPack, mode, startLevel, difficulty, music, showDebug, volume };
  } catch (err) {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(next) {
  try {
    localStorage.setItem(STORAGE.settings, JSON.stringify(next));
  } catch (err) {
    // ignore
  }
}

function applySettingsToRuntime(previousSettings = null) {
  const prevTuning = game.tuning;
  game.tuning = buildTuning(settings);
  sfx.setMaster(settings.volume);
  sfx.setEnabled(!isMuted);

  if (previousSettings && prevTuning) {
    const oldMul = prevTuning.preset.speedMul;
    const newMul = game.tuning.preset.speedMul;
    if (oldMul > 0 && newMul > 0 && Math.abs(oldMul - newMul) > 1e-6) {
      const scale = newMul / oldMul;
      for (const ball of game.balls) {
        ball.vx *= scale;
        ball.vy *= scale;
        clampBallVelocity(ball, {
          jumpSpeed: game.tuning.jumpSpeed,
          vxMag: game.tuning.vxMag,
          capFactor: BALL_CAP_FACTOR,
        });
      }
    }
  }
}

function openSettings() {
  if (!settingsModal) return;
  clearHeldInputs();
  optLevelPack.value = settings.levelPack;
  optMode.value = settings.mode;
  if (optStartLevel) {
    optStartLevel.max = String(Math.max(1, LEVELS.length));
    optStartLevel.value = String(clamp(settings.startLevel || 1, 1, Math.max(1, LEVELS.length)));
  }
  optDifficulty.value = settings.difficulty;
  if (optMusic) optMusic.checked = settings.music !== false;
  if (optDebug) optDebug.checked = !!settings.showDebug;
  optVolume.value = String(settings.volume);
  settingsModal.classList.remove('hidden');
  settingsToggle?.setAttribute('aria-expanded', 'true');
}

function closeSettings() {
  if (!settingsModal) return;
  settingsModal.classList.add('hidden');
  settingsToggle?.setAttribute('aria-expanded', 'false');
}

async function applySettingsFromModal() {
  const prev = { ...settings };
  const rawStart = Number(optStartLevel?.value);
  settings = {
    levelPack: LEVEL_PACK_IDS.includes(optLevelPack.value) ? optLevelPack.value : DEFAULT_SETTINGS.levelPack,
    mode: MODE_TYPES.includes(optMode.value) ? optMode.value : DEFAULT_SETTINGS.mode,
    startLevel: Number.isFinite(rawStart) ? clamp(Math.round(rawStart), 1, Math.max(1, LEVELS.length)) : 1,
    difficulty: Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, optDifficulty.value)
      ? optDifficulty.value
      : DEFAULT_SETTINGS.difficulty,
    music: optMusic ? !!optMusic.checked : true,
    showDebug: optDebug ? !!optDebug.checked : false,
    volume: clamp(Number(optVolume.value), 0, 1),
  };
  saveSettings(settings);
  applySettingsToRuntime(prev);
  const levelPackChanged = prev.levelPack !== settings.levelPack;
  const modeChanged = prev.mode !== settings.mode;
  const startLevelChanged = prev.startLevel !== settings.startLevel;
  if (levelPackChanged) {
    await loadConfiguredLevelPack();
  }
  game.status = `Settings applied (${LEVEL_PACKS[settings.levelPack]?.name || settings.levelPack}, ${settings.mode}, ${getPreset(settings.difficulty).name}).`;
  if (modeChanged || levelPackChanged || startLevelChanged) {
    newGame();
  }
  closeSettings();
}

function isEndlessMode() {
  return settings.mode === 'endless';
}

function isPaused() {
  return game.paused || !!(settingsModal && !settingsModal.classList.contains('hidden'));
}

function togglePause(forceState = null) {
  if (game.state === GameState.GAME_OVER) return;
  const next = forceState === null ? !game.paused : !!forceState;
  game.paused = next;
  clearHeldInputs();
  if (pauseBtn) pauseBtn.textContent = game.paused ? 'Resume' : 'Pause';
}

function toggleMute() {
  isMuted = !isMuted;
  sfx.setEnabled(!isMuted);
  if (muteBtn) muteBtn.textContent = isMuted ? 'Unmute' : 'Mute';
}

function randomEndlessType(wave) {
  const r = Math.random();
  if (wave >= 8 && r < 0.18) return 'seeker';
  if (wave >= 5 && r < 0.34) return 'bouncy';
  if (wave >= 3 && r < 0.48) return 'hexa';
  return 'normal';
}

function randomEndlessSize(wave) {
  if (wave < 2) return 3;
  if (wave < 5) return Math.random() < 0.6 ? 3 : 2;
  if (wave < 10) return Math.random() < 0.5 ? 2 : 1;
  const r = Math.random();
  if (r < 0.25) return 3;
  if (r < 0.65) return 2;
  return 1;
}

function buildEndlessSpecs(wave, count) {
  const specs = [];
  for (let i = 0; i < count; i += 1) {
    const specialRoll = wave >= 2 ? Math.random() : 1;
    const special = specialRoll < 0.09 ? 'freeze' : (specialRoll < 0.16 ? 'flash' : null);
    specs.push({
      type: randomEndlessType(wave),
      size: randomEndlessSize(wave),
      x: 44 + Math.random() * (WORLD_W - 88),
      y: 44 + Math.random() * 52,
      dir: Math.random() < 0.5 ? -1 : 1,
      special,
    });
  }
  return specs;
}

function pickEndlessGeometry(wave) {
  const source = LEVELS[wave % LEVELS.length] || LEVELS[0];
  return source?.geometry || { solids: [], ladders: [] };
}

function spawnEndlessBall(spec) {
  const tuning = game.tuning || buildTuning(settings);
  const ball = makeBall(spec, {
    radius: RADIUS,
    vxMag: tuning.vxMag,
    jumpSpeed: tuning.jumpSpeed,
    worldW: WORLD_W,
    floorY: FLOOR_Y,
  });
  if (spec.special) {
    ball.special = spec.special;
  }
  game.balls.push(ball);
  game.topSpawns.push({ x: ball.x, life: 0.75, maxLife: 0.75 });
}

function spawnEndlessWave() {
  const wave = game.levelIndex + 1;
  const waveCount = 1 + Math.min(6, Math.floor((wave + 1) / 2));
  const specs = buildEndlessSpecs(wave, waveCount);
  for (const spec of specs) {
    spawnEndlessBall(spec);
  }
  game.endlessSpawnTimer = Math.max(1.4, 4.2 - Math.min(2.4, (wave + game.panicLevel * 0.5) * 0.1));
  game.status = `Endless wave ${wave}`;
  game.stageBannerTitle = `PANIC WAVE ${wave}`;
  game.stageBannerSub = `LEVEL ${game.panicLevel}`;
  game.stageBannerTimer = 1.4;
}

async function tryLoadExternalLevelPack(levelPackId = DEFAULT_SETTINGS.levelPack) {
  const def = LEVEL_PACKS[levelPackId] || LEVEL_PACKS[DEFAULT_SETTINGS.levelPack];
  try {
    const response = await fetch(def.path, { cache: 'no-store' });
    if (!response.ok) {
      return false;
    }
    const pack = await response.json();
    LEVELS = normalizeLevelPack(pack, { maxSize: RADIUS.length - 1, timeDefault: 60 });
    return true;
  } catch (err) {
    console.warn('Failed to load external level pack, using defaults.', err);
    return false;
  }
}

async function loadConfiguredLevelPack() {
  const requestedId = LEVEL_PACK_IDS.includes(settings.levelPack) ? settings.levelPack : DEFAULT_SETTINGS.levelPack;
  if (await tryLoadExternalLevelPack(requestedId)) {
    return true;
  }
  if (requestedId !== DEFAULT_SETTINGS.levelPack) {
    settings = { ...settings, levelPack: DEFAULT_SETTINGS.levelPack };
    saveSettings(settings);
    return await tryLoadExternalLevelPack(DEFAULT_SETTINGS.levelPack);
  }
  return false;
}

function loadLevel(preserveLoadout = false) {
  const endless = isEndlessMode();
  const level = LEVELS[game.levelIndex] || LEVELS[game.levelIndex % LEVELS.length] || LEVELS[0];
  const tuning = game.tuning || buildTuning(settings);
  const timeMul = tuning.preset.timeMul || 1;
  const keptWeapon = preserveLoadout ? game.player.weaponType : WEAPON_TYPES.single;
  const keptShield = preserveLoadout ? game.player.shieldCharges : 0;
  game.preserveLoadoutNext = false;

  initLevelDropRng(level);
  if (endless) {
    game.balls = [];
    game.geometry = cloneGeometryForRuntime(pickEndlessGeometry(game.levelIndex));
    game.levelTimeLeft = Number.POSITIVE_INFINITY;
  } else {
    game.balls = level.balls.map((spec) => makeBall(spec, {
      radius: RADIUS,
      vxMag: tuning.vxMag,
      jumpSpeed: tuning.jumpSpeed,
      worldW: WORLD_W,
      floorY: FLOOR_Y,
    }));
    game.geometry = cloneGeometryForRuntime(level.geometry || { solids: [], ladders: [] });
    game.levelTimeLeft = Math.max(1, (Number(level.timeLimitSec) || 60) * timeMul);
  }
  game.harpoons = [];
  game.bullets = [];
  game.powerups = [];
  game.topSpawns = [];
  game.dynamiteWavesLeft = 0;
  game.dynamiteWaveTimer = 0;
  game.chainSize = -1;
  game.chainCount = 0;
  game.lastLowTimeSec = 11;
  game.player.x = WORLD_W * 0.5;
  game.player.y = FLOOR_Y;
  game.player.onLadder = false;
  game.player.ladderIndex = -1;
  game.player.vy = 0;
  game.player.gapBridgeRemaining = 0;
  game.player.gapBridgeY = FLOOR_Y;
  game.player.facing = 1;
  game.player.shootTimer = 0;
  game.player.weaponType = keptWeapon;
  game.player.weaponTimer = 0;
  game.player.shieldCharges = keptShield;
  game.player.bulletCooldown = 0;
  game.player.invulnTimer = 0;
  game.player.spawnGraceTimer = 0.75;
  game.player.isMoving = false;
  game.player.isClimbingMoving = false;
  game.state = GameState.PLAYING;
  game.stateTimer = 0;
  game.levelStartLives = game.lives;
  game.slowTimer = 0;
  game.freezeTimer = 0;
  game.endlessSpawnTimer = 0;
  if (endless) {
    spawnEndlessWave();
  } else {
    game.status = level.name;
    game.stageBannerTitle = `STAGE ${game.levelIndex + 1}`;
    game.stageBannerSub = level.name;
    game.stageBannerTimer = 1.6;
  }
}

function newGame() {
  const startIdx = isEndlessMode()
    ? 0
    : clamp((settings.startLevel || 1) - 1, 0, Math.max(0, LEVELS.length - 1));
  game.levelIndex = startIdx;
  game.score = 0;
  game.lives = STARTING_LIVES;
  game.nextLifeMilestoneIndex = 0;
  game.nextLifeScore = LIFE_MILESTONES[0];
  game.newHighScore = false;
  game.victory = false;
  game.paused = false;
  game.preserveLoadoutNext = false;
  game.lastClearSummary = null;
  if (pauseBtn) pauseBtn.textContent = 'Pause';
  game.balls = [];
  game.particles = [];
  game.popups = [];
  game.topSpawns = [];
  game.geometry = { solids: [], ladders: [] };
  game.levelTimeLeft = 0;
  game.harpoons = [];
  game.bullets = [];
  game.powerups = [];
  game.player.y = FLOOR_Y;
  game.player.onLadder = false;
  game.player.ladderIndex = -1;
  game.player.vy = 0;
  game.player.gapBridgeRemaining = 0;
  game.player.gapBridgeY = FLOOR_Y;
  game.player.facing = 1;
  game.player.shootTimer = 0;
  game.player.weaponType = WEAPON_TYPES.single;
  game.player.weaponTimer = 0;
  game.player.shieldCharges = 0;
  game.player.bulletCooldown = 0;
  game.player.invulnTimer = 0;
  game.player.spawnGraceTimer = 0;
  game.player.isMoving = false;
  game.player.isClimbingMoving = false;
  game.moveSfxTimer = MOVE_SFX_INTERVAL;
  game.state = GameState.LEVEL_START;
  game.stateTimer = 0;
  game.levelStartLives = STARTING_LIVES;
  game.slowTimer = 0;
  game.freezeTimer = 0;
  game.endlessSpawnTimer = 0;
  game.dynamiteWavesLeft = 0;
  game.dynamiteWaveTimer = 0;
  game.chainSize = -1;
  game.chainCount = 0;
  game.panicPops = 0;
  game.panicLevel = 1;
  game.panicGauge = 0;
  game.shakeTimer = 0;
  game.shakeMag = 0;
  game.flashAlpha = 0;
  game.status = 'Ready.';
  loadLevel(false);
}

function makeHarpoon(x, yBottom) {
  const bottom = clamp(Number(yBottom), 0, FLOOR_Y);
  return {
    active: true,
    kind: game.player.weaponType,
    x,
    yBottom: bottom,
    yTop: bottom,
    extendSpeed: 900,
    stickTime: game.player.weaponType === WEAPON_TYPES.sticky ? 2.2 : 0.25,
    state: 'extend',
    timer: 0,
    stuckSolid: null,
  };
}

function fireHarpoon() {
  if (game.player.weaponType === WEAPON_TYPES.double && game.harpoons.length >= 2) return;
  if (game.player.weaponType !== WEAPON_TYPES.double && game.harpoons.length >= 1) return;
  // Match Pang behavior: rope starts from the hunter's current foot level.
  game.harpoons.push(makeHarpoon(game.player.x, game.player.y));
  game.player.shootTimer = 0.13;
  sfx.play(BANK_SUPERBUSTER, 'shoot');
}

function fireGun() {
  if (game.player.bulletCooldown > 0) return;
  const y = game.player.y - game.player.h + 2;
  game.bullets.push({ x: game.player.x - 3.5, y, vy: -BULLET_SPEED, r: 2.6 });
  game.bullets.push({ x: game.player.x + 3.5, y, vy: -BULLET_SPEED, r: 2.6 });
  game.player.bulletCooldown = BULLET_COOLDOWN;
  game.player.shootTimer = 0.1;
  sfx.play(BANK_SUPERBUSTER, 'shoot');
}

function updateHarpoons(dt) {
  for (let i = game.harpoons.length - 1; i >= 0; i -= 1) {
    const h = game.harpoons[i];
    const result = advanceHarpoon(h, dt, game.geometry.solids, 0);
    if (result.stuck) {
      sfx.play(BANK_SUPERBUSTER, 'harpoonTop');
      if (result.stuckAt === 'solid') {
        const solid = game.geometry.solids[result.solidIndex];
        damageSolidFromHarpoon(result.solidIndex);
        // Release anchor immediately if the solid just crumbled so sticky wires never float in midair
        if (solid && solid._destroyed) {
          h.active = false;
        }
      }
    }
    if (!h.active) {
      game.harpoons.splice(i, 1);
    }
  }
}

function shouldDropPowerup(ballSize) {
  if (ballSize <= 0) return false;
  const tuning = game.tuning || buildTuning(settings);
  const chance = tuning.preset.bonusDropChance || 0;
  const roll = isEndlessMode() ? Math.random() : nextDropRand();
  return roll < chance;
}

function randomPowerupType() {
  const r = isEndlessMode() ? Math.random() : nextDropRand();
  if (r < 0.18) return 'shield';
  if (r < 0.33) return 'sticky';
  if (r < 0.48) return 'double';
  if (r < 0.61) return 'gun';
  if (r < 0.72) return 'slow';
  if (r < 0.81) return 'freeze';
  if (r < 0.89) return 'dynamite';
  if (r < 0.94) return 'life';
  return 'fruit';
}

function maybeSpawnPowerupFromBall(ball) {
  game.levelPopCounter += 1;
  if (!shouldDropPowerup(ball.size)) return;
  const type = randomPowerupType();
  spawnPowerup(type, ball.x, Math.max(12, ball.y - 8));
}

function spawnPowerup(type, x, y) {
  const normalized = normalizePowerupName(type);
  if (!normalized) return false;
  game.powerups.push({
    type: normalized,
    x: clamp(Number(x), 8, WORLD_W - 8),
    y: clamp(Number(y), 8, FLOOR_Y - 8),
    vy: -120,
    ttl: POWERUP_LIFETIME,
    r: 9,
  });
  return true;
}

function maybeSpawnSolidDrop(solid) {
  if (!solid) return false;
  const explicit = normalizePowerupName(solid.drop);
  if (explicit) {
    game.levelSolidBreakCounter += 1;
    return spawnPowerup(explicit, solid.x + solid.w * 0.5, solid.y - 8);
  }
  if (Array.isArray(solid.dropTable) && solid.dropTable.length > 0) {
    const i = game.levelSolidBreakCounter % solid.dropTable.length;
    game.levelSolidBreakCounter += 1;
    const chosen = normalizePowerupName(solid.dropTable[i]);
    if (!chosen) return false;
    return spawnPowerup(chosen, solid.x + solid.w * 0.5, solid.y - 8);
  }
  return false;
}

function applyPowerup(type, x = game.player.x, y = game.player.y - 26) {
  if (type === 'fruit') {
    addScore(SCORE_RULES.fruitPickup, x, y, `+${SCORE_RULES.fruitPickup}`, '#fbbf24');
    sfx.play(BANK_SUPERBUSTER, 'pickup');
    game.status = 'Fruit bonus!';
    return;
  }
  addScore(SCORE_RULES.itemPickup);
  if (type === 'shield') {
    game.player.shieldCharges = 1;
    sfx.play(BANK_SUPERBUSTER, 'pickup');
    spawnFloatingText(x, y, 'SHIELD!', '#67e8f9', 12);
    game.status = 'Bubble shield acquired.';
    return;
  }
  if (type === 'single') {
    game.player.weaponType = WEAPON_TYPES.single;
    game.player.weaponTimer = 0;
    sfx.play(BANK_SUPERBUSTER, 'pickup');
    spawnFloatingText(x, y, 'HARPOON', '#e2e8f0', 11);
    game.status = 'Weapon reset to harpoon.';
    return;
  }
  if (type === 'life') {
    game.lives = Math.min(9, game.lives + 1);
    sfx.play(BANK_SUPERBUSTER, 'extraLife');
    spawnFloatingText(x, y, '1UP!', '#4ade80', 14);
    game.status = '1UP!';
    return;
  }
  if (type === 'slow') {
    game.slowTimer = EFFECT_DURATION.slow;
    game.freezeTimer = Math.max(0, game.freezeTimer - 0.8);
    sfx.play(BANK_SUPERBUSTER, 'slow');
    spawnFloatingText(x, y, 'SLOW!', '#93c5fd', 12);
    game.status = 'Sandclock: enemy speed reduced.';
    return;
  }
  if (type === 'freeze') {
    game.freezeTimer = EFFECT_DURATION.freeze;
    game.slowTimer = Math.max(game.slowTimer, 1.2);
    sfx.play(BANK_SUPERBUSTER, 'freeze');
    triggerScreenFlash('#bae6fd', 0.28);
    spawnFloatingText(x, y, 'FREEZE!', '#bae6fd', 12);
    game.status = 'Time freeze!';
    return;
  }
  if (type === 'dynamite') {
    triggerDynamite();
    spawnFloatingText(x, y, 'DYNAMITE!', '#fb7185', 13);
    game.status = 'Dynamite blast!';
    return;
  }
  if (type === 'sticky' || type === 'double' || type === 'gun') {
    game.player.weaponType = type;
    game.player.weaponTimer = 0;
    sfx.play(BANK_SUPERBUSTER, 'pickup');
    spawnFloatingText(x, y, WEAPON_LABELS[type].toUpperCase(), '#fde68a', 11);
    game.status = `${WEAPON_LABELS[type]} online.`;
  }
}

function runDynamiteWave(suppressDrops = false) {
  let splitCount = 0;
  for (let i = game.balls.length - 1; i >= 0; i -= 1) {
    if (game.balls[i].size > 0) {
      splitBall(i, { suppressDrops, fromDynamite: true });
      splitCount += 1;
    }
  }
  if (splitCount > 0) {
    sfx.play(BANK_SUPERBUSTER, 'dynamite');
    addScreenShake(0.2, 5.5);
    triggerScreenFlash('#fb923c', 0.3);
  }
  return splitCount;
}

function triggerDynamite() {
  // Split wave 1 immediately, then cascade remaining large bubbles down to size 0
  runDynamiteWave(false);
  game.dynamiteWavesLeft = 2;
  game.dynamiteWaveTimer = 0.18;
}

function updatePowerups(dt) {
  for (let i = game.powerups.length - 1; i >= 0; i -= 1) {
    const p = game.powerups[i];
    p.ttl -= dt;
    const oldY = p.y;
    p.vy += POWERUP_FALL_GRAVITY * dt;
    const nextY = p.y + p.vy * dt;

    let supportY = FLOOR_Y - p.r;
    const solids = activeSolids(game.geometry?.solids || []);
    for (const rect of solids) {
      if (rect.kind === 'barrier') continue;
      const left = rect.x + p.r - 1;
      const right = rect.x + rect.w - p.r + 1;
      if (p.x < left || p.x > right) continue;
      const top = rect.y - p.r;
      if (top >= oldY - 0.5 && top < supportY) {
        supportY = top;
      }
    }
    if (nextY >= supportY) {
      p.y = supportY;
      p.vy = 0;
    } else {
      p.y = nextY;
    }

    const dx = p.x - game.player.x;
    const dy = p.y - (game.player.y - game.player.h * 0.55);
    const rr = p.r + game.player.hitR * 0.8;
    if (dx * dx + dy * dy <= rr * rr) {
      applyPowerup(p.type, p.x, p.y - 10);
      game.powerups.splice(i, 1);
      continue;
    }
    if (p.ttl <= 0) {
      game.powerups.splice(i, 1);
    }
  }
}

function updateBullets(dt) {
  for (let i = game.bullets.length - 1; i >= 0; i -= 1) {
    const b = game.bullets[i];
    b.y += b.vy * dt;
    if (b.y < -8) {
      game.bullets.splice(i, 1);
    }
  }
}

function advancePanicGauge() {
  if (!isEndlessMode()) return;
  game.panicPops += 1;
  const popsPerLevel = 12 + Math.min(12, Math.floor(game.panicLevel * 0.4));
  game.panicGauge = (game.panicPops % popsPerLevel) / popsPerLevel;
  if (game.panicPops % popsPerLevel === 0 && game.panicLevel < 99) {
    game.panicLevel += 1;
    sfx.play(BANK_SUPERBUSTER, 'combo', { multiplier: 6 });
    spawnFloatingText(WORLD_W * 0.5, 42, `PANIC LV ${game.panicLevel}!`, '#fde047', 13);
  }
}

function splitBall(index, options = {}) {
  const { suppressDrops = false, fromDynamite = false } = options;
  const ball = game.balls[index];
  const tuning = game.tuning || buildTuning(settings);
  const size = ball.size;
  const palette = BALL_COLORS[size % BALL_COLORS.length];
  game.balls.splice(index, 1);

  if (!suppressDrops) {
    maybeSpawnPowerupFromBall(ball);
  }

  // Same-size chain multiplier: 1x -> 2x -> 4x -> 8x
  let multiplier = 1;
  if (!fromDynamite) {
    if (game.chainSize === size) {
      game.chainCount += 1;
    } else {
      game.chainSize = size;
      game.chainCount = 1;
    }
    multiplier = Math.min(8, 1 << Math.min(3, game.chainCount - 1));
  }

  const baseScore = getBallScore(ball.type, size);
  const totalScore = baseScore * multiplier;
  const label = multiplier > 1 ? `+${totalScore} ${multiplier}x!` : `+${totalScore}`;
  const popupColor = multiplier >= 4 ? '#fde047' : (multiplier === 2 ? '#67e8f9' : '#f8fafc');
  addScore(totalScore, ball.x, ball.y - 6, label, popupColor);

  if (multiplier >= 2) {
    sfx.play(BANK_SUPERBUSTER, 'combo', { multiplier });
  }

  // Panic Mode special star bubble effect
  if (ball.special === 'freeze') {
    game.freezeTimer = Math.max(game.freezeTimer, 3.5);
    sfx.play(BANK_SUPERBUSTER, 'freeze');
    triggerScreenFlash('#bae6fd', 0.25);
    spawnFloatingText(ball.x, ball.y - 20, 'STAR FREEZE!', '#bae6fd', 12);
  } else if (ball.special === 'flash') {
    addScore(SCORE_RULES.starBonus, ball.x, ball.y - 20, `STAR +${SCORE_RULES.starBonus}`, '#fef08a');
    triggerScreenFlash('#fef08a', 0.22);
    sfx.play(BANK_SUPERBUSTER, 'pickup');
  }

  advancePanicGauge();
  spawnParticles(ball.x, ball.y, palette.base, 8 + size * 3, 110 + size * 25, RADIUS[size]);
  if (size >= 2) {
    addScreenShake(0.08, 1.8 + size * 0.6);
  }

  const maxSize = RADIUS.length - 1;
  sfx.play(BANK_SUPERBUSTER, 'hit', { sizeIndex: size, maxSize });
  if (size === 0) {
    sfx.play(BANK_SUPERBUSTER, 'pop');
    return;
  }

  const child = size - 1;
  const r = RADIUS[child];
  const baseY = Math.min(ball.y, FLOOR_Y - r);
  const isHexa = ball.type === 'hexa';
  const baseVx = tuning.vxMag[child];
  const vx = isHexa ? baseVx * 1.18 : baseVx;
  // Classic Pang pop-split: gentle upward hop rather than launching children into the ceiling
  const speedMul = tuning.preset?.speedMul || 1;
  const vy = isHexa
    ? -(Math.abs(vx) * 0.34 + 28)
    : -Math.min(tuning.jumpSpeed[child] * 0.56, 235 * speedMul);
  sfx.play(BANK_SUPERBUSTER, 'split', { sizeIndex: size, childSizeIndex: child, maxSize });
  game.balls.push({
    type: ball.type || 'normal',
    size: child,
    x: ball.x - r * 0.25,
    y: baseY,
    vx: -vx,
    vy,
    spin: isHexa ? (ball.spin || 0) : undefined,
    spinRate: isHexa ? (-1) * (1.8 + child * 0.2) : undefined,
  });
  game.balls.push({
    type: ball.type || 'normal',
    size: child,
    x: ball.x + r * 0.25,
    y: baseY,
    vx,
    vy,
    spin: isHexa ? (ball.spin || 0) : undefined,
    spinRate: isHexa ? (1.8 + child * 0.2) : undefined,
  });
}

function getBallScore(type, size) {
  let score = SCORE_RULES.ballPop;
  if (type === 'hexa') score += 100;
  if (type === 'bouncy') score += 50;
  if (type === 'seeker') score += 100;
  if (size >= 2) score += 50;
  return score;
}

function playerHitBall(ball) {
  const px = game.player.x;
  const py = game.player.y - game.player.h * 0.55;
  const pr = game.player.hitR;
  const dx = ball.x - px;
  const dy = ball.y - py;
  const rr = RADIUS[ball.size] + pr;
  return dx * dx + dy * dy <= rr * rr;
}

function setPlayerHit() {
  game.state = GameState.PLAYER_HIT;
  game.stateTimer = 0.75;
  game.preserveLoadoutNext = false;
  const lifeWord = game.lives === 1 ? 'life' : 'lives';
  game.status = `Hit! ${game.lives} ${lifeWord} left.`;
  game.harpoons = [];
  game.bullets = [];
}

function setLevelClear() {
  const timeBonus = Math.max(0, Math.floor(game.levelTimeLeft)) * SCORE_RULES.timeBonusPerSec;
  const perfectBonus = game.lives === game.levelStartLives ? SCORE_RULES.perfectBonus : 0;
  addScore(timeBonus + perfectBonus);
  game.lastClearSummary = {
    stage: game.levelIndex + 1,
    timeBonus,
    perfectBonus,
    total: timeBonus + perfectBonus,
  };
  game.preserveLoadoutNext = true;
  game.state = GameState.LEVEL_CLEAR;
  game.stateTimer = 1.4;
  game.status = `Level clear! +${timeBonus}${perfectBonus ? ` +${perfectBonus} perfect` : ''}`;
  game.harpoons = [];
  game.bullets = [];
  sfx.play(BANK_SUPERBUSTER, 'levelClear', { level: game.levelIndex + 1 });
}

function setGameOver(message, playSfx = true, victory = false) {
  game.state = GameState.GAME_OVER;
  game.victory = victory;
  game.status = message || 'Game over. Press R to restart.';
  game.harpoons = [];
  game.bullets = [];
  if (playSfx) {
    sfx.play(BANK_SUPERBUSTER, 'gameOver');
  }
}

function handlePlayerHit({ bypassInvuln = false } = {}) {
  if (!bypassInvuln && (game.player.invulnTimer > 0 || game.player.spawnGraceTimer > 0)) {
    return;
  }
  if (game.player.shieldCharges > 0) {
    game.player.shieldCharges -= 1;
    game.player.invulnTimer = 1.6;
    game.status = 'Shield absorbed the hit.';
    sfx.play(BANK_SUPERBUSTER, 'shieldBreak');
    addScreenShake(0.18, 4.5);
    triggerScreenFlash('#67e8f9', 0.25);
    spawnParticles(game.player.x, game.player.y - 16, '#67e8f9', 14, 150, 18);
    spawnFloatingText(game.player.x, game.player.y - 34, 'SHIELD!', '#67e8f9', 12);
    return;
  }
  game.lives = Math.max(0, game.lives - 1);
  game.chainSize = -1;
  game.chainCount = 0;
  sfx.play(BANK_SUPERBUSTER, 'playerHit');
  addScreenShake(0.28, 6);
  triggerScreenFlash('#ef4444', 0.35);
  spawnParticles(game.player.x, game.player.y - 16, '#f87171', 14, 140);
  if (game.lives <= 0) {
    setGameOver('Game over. Press R to restart.');
    return;
  }
  if (isEndlessMode()) {
    // Classic Panic Mode: keep momentum with blinking invulnerability instead of wiping the wave
    game.player.invulnTimer = 2.2;
    game.player.weaponType = WEAPON_TYPES.single;
    game.player.weaponTimer = 0;
    game.harpoons = [];
    game.bullets = [];
    for (const ball of game.balls) {
      const dist = Math.hypot(ball.x - game.player.x, ball.y - (game.player.y - 16));
      if (dist < 85) {
        ball.vy = -Math.max(Math.abs(ball.vy), 260);
      }
    }
    const lifeWord = game.lives === 1 ? 'life' : 'lives';
    game.status = `Hit! ${game.lives} ${lifeWord} left.`;
    spawnFloatingText(game.player.x, game.player.y - 34, '-1 LIFE', '#f87171', 12);
    return;
  }
  setPlayerHit();
}

function updatePlaying(dt) {
  const tuning = game.tuning || buildTuning(settings);
  game.slowTimer = Math.max(0, game.slowTimer - dt);
  game.freezeTimer = Math.max(0, game.freezeTimer - dt);
  game.player.invulnTimer = Math.max(0, game.player.invulnTimer - dt);
  game.player.spawnGraceTimer = Math.max(0, game.player.spawnGraceTimer - dt);
  const ballTimeScale = game.freezeTimer > 0 ? 0 : (game.slowTimer > 0 ? 0.55 : 1);
  const ballDt = dt * ballTimeScale;
  game.player.shootTimer = Math.max(0, game.player.shootTimer - dt);
  game.player.bulletCooldown = Math.max(0, game.player.bulletCooldown - dt);

  if (game.dynamiteWavesLeft > 0) {
    game.dynamiteWaveTimer -= dt;
    if (game.dynamiteWaveTimer <= 0) {
      const splits = runDynamiteWave(true);
      game.dynamiteWavesLeft = splits > 0 ? game.dynamiteWavesLeft - 1 : 0;
      game.dynamiteWaveTimer = 0.18;
    }
  }

  game.levelTimeLeft = Math.max(0, game.levelTimeLeft - dt);
  if (!isEndlessMode()) {
    const secCeil = Math.ceil(game.levelTimeLeft);
    if (secCeil <= 10 && secCeil > 0 && secCeil < game.lastLowTimeSec) {
      game.lastLowTimeSec = secCeil;
      sfx.play(BANK_SUPERBUSTER, 'timeTick');
    }
    if (game.levelTimeLeft <= 0) {
      game.status = 'Time up!';
      handlePlayerHit({ bypassInvuln: true });
      return;
    }
  }

  updateCrumblingSolids(dt);
  const solids = activeSolids(game.geometry.solids);
  const prevY = game.player.y;
  const horizontal = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const moveState = updatePlayerMovement(game.player, input, dt, {
    floorY: FLOOR_Y,
    worldW: WORLD_W,
    moveSpeed: game.player.speed,
    climbSpeed: game.player.climbSpeed,
    gravity: tuning.gravity,
    ladders: game.geometry.ladders,
    solids,
  });
  game.player.isMoving = moveState.movedHorizontally && !game.player.onLadder;
  game.player.isClimbingMoving = game.player.onLadder && Math.abs(game.player.y - prevY) > 1e-4;
  if (game.player.isMoving || game.player.isClimbingMoving) {
    game.player.animTime += dt;
  }
  if (horizontal !== 0) {
    game.player.facing = horizontal > 0 ? 1 : -1;
  }
  if (moveState.movedHorizontally) {
    game.moveSfxTimer += dt;
    while (game.moveSfxTimer >= MOVE_SFX_INTERVAL) {
      sfx.play(BANK_SUPERBUSTER, 'move');
      game.moveSfxTimer -= MOVE_SFX_INTERVAL;
    }
  } else {
    game.moveSfxTimer = MOVE_SFX_INTERVAL;
  }

  if (game.player.weaponType === WEAPON_TYPES.gun) {
    if (input.fireHeld || input.fireQueue > 0) {
      fireGun();
    }
    input.fireQueue = 0;
  } else if (input.fireQueue > 0) {
    while (input.fireQueue > 0) {
      const beforeCount = game.harpoons.length;
      fireHarpoon();
      input.fireQueue -= 1;
      if (game.harpoons.length === beforeCount) break;
    }
  }

  updateHarpoons(dt);
  updateBullets(dt);
  updatePowerups(dt);
  if (isEndlessMode()) {
    game.endlessSpawnTimer -= dt;
    const cap = 4 + Math.min(8, Math.floor((game.levelIndex + 1) * 0.7));
    if (game.endlessSpawnTimer <= 0 && game.balls.length < cap) {
      const spec = buildEndlessSpecs(game.levelIndex + 1, 1)[0];
      spawnEndlessBall(spec);
      game.endlessSpawnTimer = Math.max(1.25, 3.6 - (game.levelIndex + 1 + game.panicLevel * 0.4) * 0.08);
    }
  }

  for (const ball of game.balls) {
    updateBall(ball, ballDt, {
      gravity: tuning.gravity,
      radius: RADIUS,
      jumpSpeed: tuning.jumpSpeed,
      vxMag: tuning.vxMag,
      capFactor: BALL_CAP_FACTOR,
      worldW: WORLD_W,
      floorY: FLOOR_Y,
      playerX: game.player.x,
    });
    for (const rect of solids) {
      collideBallWithSolid(ball, rect, RADIUS, { jumpSpeed: tuning.jumpSpeed });
    }
    clampBallVelocity(ball, { jumpSpeed: tuning.jumpSpeed, vxMag: tuning.vxMag, capFactor: BALL_CAP_FACTOR });
  }

  if (game.harpoons.length) {
    for (let hi = game.harpoons.length - 1; hi >= 0; hi -= 1) {
      const h = game.harpoons[hi];
      let hit = false;
      for (let i = 0; i < game.balls.length; i += 1) {
        if (harpoonHitsBall(h, game.balls[i], RADIUS)) {
          splitBall(i);
          h.active = false;
          hit = true;
          break;
        }
      }
      if (hit) {
        game.harpoons.splice(hi, 1);
      }
    }
  }

  if (game.bullets.length) {
    for (let bi = game.bullets.length - 1; bi >= 0; bi -= 1) {
      const bullet = game.bullets[bi];
      // Check solid collisions first so bullets cannot shoot through platforms and can break cracked blocks
      const solidIdx = findBulletSolidHit(bullet, game.geometry.solids);
      if (solidIdx >= 0) {
        damageSolidFromHarpoon(solidIdx);
        spawnParticles(bullet.x, bullet.y, '#fcd34d', 4, 90);
        game.bullets.splice(bi, 1);
        continue;
      }
      let hit = false;
      for (let i = 0; i < game.balls.length; i += 1) {
        const ball = game.balls[i];
        const rr = RADIUS[ball.size] + bullet.r;
        const dx = ball.x - bullet.x;
        const dy = ball.y - bullet.y;
        if (dx * dx + dy * dy <= rr * rr) {
          splitBall(i);
          hit = true;
          break;
        }
      }
      if (hit) {
        game.bullets.splice(bi, 1);
      }
    }
  }

  for (const ball of game.balls) {
    if (playerHitBall(ball)) {
      handlePlayerHit();
      break;
    }
  }

  if (game.state === GameState.PLAYING && game.balls.length === 0) {
    if (isEndlessMode()) {
      game.levelIndex += 1;
      game.geometry = cloneGeometryForRuntime(pickEndlessGeometry(game.levelIndex));
      spawnEndlessWave();
    } else {
      setLevelClear();
    }
  }
}

function update(dt) {
  updateFx(dt);
  updateBgm(dt);

  if (game.state === GameState.LEVEL_START) {
    loadLevel(game.preserveLoadoutNext);
    return;
  }

  if (game.state === GameState.PLAYER_HIT) {
    game.stateTimer -= dt;
    if (game.stateTimer <= 0) {
      game.state = GameState.LEVEL_START;
    }
    return;
  }

  if (game.state === GameState.LEVEL_CLEAR) {
    game.stateTimer -= dt;
    if (game.stateTimer <= 0) {
      game.levelIndex += 1;
      if (game.levelIndex >= LEVELS.length) {
        setGameOver('All levels cleared! Press R to restart.', false, true);
      } else {
        game.state = GameState.LEVEL_START;
      }
    }
    return;
  }

  if (game.state === GameState.GAME_OVER) {
    return;
  }

  updatePlaying(dt);
}

function drawGeometry(ctx2d, geometry) {
  const solids = geometry?.solids || [];
  if (solids.length) {
    for (const rect of solids) {
      const verticalish = rect.kind === 'barrier' || rect.h > rect.w;
      const decayAlpha = rect._destroyed
        ? clamp((Number(rect._crumble) || 0) / SOLID_CRUMBLE_DURATION, 0, 1)
        : 1;
      if (decayAlpha <= 0) continue;
      ctx2d.save();
      ctx2d.globalAlpha = decayAlpha;
      if (verticalish) {
        ctx2d.fillStyle = rect.destructible ? 'rgba(110, 52, 45, 0.7)' : 'rgba(41, 54, 72, 0.82)';
        ctx2d.strokeStyle = rect.destructible ? 'rgba(254, 202, 202, 0.58)' : 'rgba(148, 163, 184, 0.5)';
      } else {
        ctx2d.fillStyle = rect.destructible ? 'rgba(81, 54, 36, 0.74)' : 'rgba(15, 23, 42, 0.78)';
        ctx2d.strokeStyle = rect.destructible ? 'rgba(253, 186, 116, 0.55)' : 'rgba(148, 163, 184, 0.45)';
      }
      ctx2d.lineWidth = 1;
      ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx2d.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
      if (rect.destructible && !rect._destroyed) {
        const hp = Math.max(1, Number(rect._hp) || Number(rect.hitPoints) || 1);
        const cracks = Math.min(4, hp + 1);
        ctx2d.strokeStyle = verticalish ? 'rgba(254, 226, 226, 0.22)' : 'rgba(255, 237, 213, 0.24)';
        for (let i = 0; i < cracks; i += 1) {
          const fx = rect.x + (rect.w * (i + 1)) / (cracks + 1);
          ctx2d.beginPath();
          ctx2d.moveTo(fx - 3, rect.y + 2);
          ctx2d.lineTo(fx + 2, rect.y + rect.h - 2);
          ctx2d.stroke();
        }
      }
      ctx2d.restore();
    }
  }

  const ladders = geometry?.ladders || [];
  if (ladders.length) {
    ctx2d.strokeStyle = 'rgba(249, 115, 22, 0.55)';
    ctx2d.lineWidth = 1.5;
    for (const ladder of ladders) {
      ctx2d.strokeRect(ladder.x, ladder.y, ladder.w, ladder.h);
      const rungGap = 10;
      for (let y = ladder.y + 6; y < ladder.y + ladder.h; y += rungGap) {
        ctx2d.beginPath();
        ctx2d.moveTo(ladder.x + 3, y);
        ctx2d.lineTo(ladder.x + ladder.w - 3, y);
        ctx2d.stroke();
      }
    }
  }
}

function drawParticles(ctx2d) {
  for (const p of game.particles) {
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx2d.save();
    ctx2d.globalAlpha = alpha;
    if (p.kind === 'ring') {
      ctx2d.strokeStyle = p.color;
      ctx2d.lineWidth = 2 * alpha + 0.6;
      ctx2d.beginPath();
      ctx2d.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx2d.stroke();
    } else if (p.kind === 'chunk') {
      ctx2d.fillStyle = p.color;
      ctx2d.fillRect(p.x - p.w * 0.5, p.y - p.h * 0.5, p.w, p.h);
    } else {
      ctx2d.fillStyle = p.color;
      ctx2d.beginPath();
      ctx2d.arc(p.x, p.y, p.r * alpha + 0.5, 0, Math.PI * 2);
      ctx2d.fill();
    }
    ctx2d.restore();
  }
}

function drawFloatingPopups(ctx2d) {
  ctx2d.save();
  ctx2d.textAlign = 'center';
  ctx2d.textBaseline = 'middle';
  for (const pop of game.popups) {
    const alpha = clamp(pop.life / (pop.maxLife * 0.65), 0, 1);
    ctx2d.globalAlpha = alpha;
    ctx2d.font = `bold ${pop.size}px monospace`;
    ctx2d.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx2d.fillText(pop.text, pop.x + 1, pop.y + 1);
    ctx2d.fillStyle = pop.color;
    ctx2d.fillText(pop.text, pop.x, pop.y);
  }
  ctx2d.restore();
}

function drawDebugHitboxes(ctx2d) {
  ctx2d.save();
  ctx2d.strokeStyle = 'rgba(34, 197, 94, 0.85)';
  ctx2d.lineWidth = 1;
  ctx2d.strokeRect(
    game.player.x - game.player.w * 0.5,
    game.player.y - game.player.h,
    game.player.w,
    game.player.h,
  );
  ctx2d.strokeStyle = 'rgba(244, 63, 94, 0.9)';
  ctx2d.beginPath();
  ctx2d.arc(game.player.x, game.player.y - game.player.h * 0.55, game.player.hitR, 0, Math.PI * 2);
  ctx2d.stroke();
  for (const ball of game.balls) {
    ctx2d.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx2d.beginPath();
    ctx2d.arc(ball.x, ball.y, RADIUS[ball.size], 0, Math.PI * 2);
    ctx2d.stroke();
  }
  ctx2d.restore();
}

function drawOverlays(ctx2d) {
  // Panic Mode level progress bar along top edge
  if (isEndlessMode() && game.state === GameState.PLAYING) {
    const barW = 148;
    const barH = 8;
    const bx = WORLD_W - barW - 12;
    const by = 10;
    ctx2d.save();
    ctx2d.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx2d.fillRect(bx - 52, by - 3, barW + 56, barH + 6);
    ctx2d.fillStyle = '#fde047';
    ctx2d.font = 'bold 10px monospace';
    ctx2d.textAlign = 'left';
    ctx2d.fillText(`LV ${String(game.panicLevel).padStart(2, '0')}`, bx - 46, by + 7);
    ctx2d.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx2d.fillRect(bx, by, barW, barH);
    ctx2d.fillStyle = '#f97316';
    ctx2d.fillRect(bx, by, barW * clamp(game.panicGauge, 0, 1), barH);
    ctx2d.restore();
  }

  // Top-edge spawn warning triangles in Panic Mode
  for (const sp of game.topSpawns) {
    const alpha = clamp(sp.life / sp.maxLife, 0, 1);
    ctx2d.save();
    ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = '#fde047';
    ctx2d.beginPath();
    ctx2d.moveTo(sp.x, 12);
    ctx2d.lineTo(sp.x - 5, 3);
    ctx2d.lineTo(sp.x + 5, 3);
    ctx2d.closePath();
    ctx2d.fill();
    ctx2d.restore();
  }

  // Low-time urgency pulse in Campaign mode
  if (!isEndlessMode() && game.state === GameState.PLAYING && game.levelTimeLeft <= 10 && game.levelTimeLeft > 0) {
    const pulse = 0.22 + 0.18 * Math.sin(performance.now() * 0.014);
    ctx2d.save();
    ctx2d.strokeStyle = `rgba(239, 68, 68, ${pulse})`;
    ctx2d.lineWidth = 6;
    ctx2d.strokeRect(3, 3, WORLD_W - 6, WORLD_H - 6);
    ctx2d.restore();
  }

  // Non-blocking Stage Intro Banner
  if (game.stageBannerTimer > 0 && game.state === GameState.PLAYING && !isPaused()) {
    const alpha = clamp(game.stageBannerTimer / 0.45, 0, 1);
    ctx2d.save();
    ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx2d.beginPath();
    ctx2d.roundRect(WORLD_W * 0.5 - 150, 44, 300, 46, 10);
    ctx2d.fill();
    ctx2d.strokeStyle = 'rgba(249, 115, 22, 0.7)';
    ctx2d.lineWidth = 1.5;
    ctx2d.stroke();
    ctx2d.textAlign = 'center';
    ctx2d.fillStyle = '#fde047';
    ctx2d.font = 'bold 16px monospace';
    ctx2d.fillText(game.stageBannerTitle, WORLD_W * 0.5, 64);
    ctx2d.fillStyle = '#e2e8f0';
    ctx2d.font = '11px monospace';
    ctx2d.fillText(`${game.stageBannerSub} — READY!`, WORLD_W * 0.5, 81);
    ctx2d.restore();
  }

  // Stage Clear Bonus Tally Card
  if (game.state === GameState.LEVEL_CLEAR && game.lastClearSummary) {
    const s = game.lastClearSummary;
    ctx2d.save();
    ctx2d.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx2d.beginPath();
    ctx2d.roundRect(WORLD_W * 0.5 - 145, WORLD_H * 0.5 - 64, 290, 124, 12);
    ctx2d.fill();
    ctx2d.strokeStyle = 'rgba(74, 222, 128, 0.75)';
    ctx2d.lineWidth = 2;
    ctx2d.stroke();
    ctx2d.textAlign = 'center';
    ctx2d.fillStyle = '#4ade80';
    ctx2d.font = 'bold 20px monospace';
    ctx2d.fillText(`STAGE ${s.stage} CLEAR!`, WORLD_W * 0.5, WORLD_H * 0.5 - 32);
    ctx2d.fillStyle = '#e2e8f0';
    ctx2d.font = '13px monospace';
    ctx2d.fillText(`TIME BONUS:    +${s.timeBonus}`, WORLD_W * 0.5, WORLD_H * 0.5 - 4);
    ctx2d.fillStyle = s.perfectBonus ? '#fde047' : '#94a3b8';
    ctx2d.fillText(`NO-MISS BONUS: +${s.perfectBonus}`, WORLD_W * 0.5, WORLD_H * 0.5 + 18);
    ctx2d.fillStyle = '#38bdf8';
    ctx2d.font = 'bold 14px monospace';
    ctx2d.fillText(`STAGE TOTAL:   +${s.total}`, WORLD_W * 0.5, WORLD_H * 0.5 + 44);
    ctx2d.restore();
  }

  // Paused Overlay
  if (isPaused() && game.state !== GameState.GAME_OVER) {
    ctx2d.save();
    ctx2d.fillStyle = 'rgba(2, 6, 23, 0.65)';
    ctx2d.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx2d.textAlign = 'center';
    ctx2d.fillStyle = '#f8fafc';
    ctx2d.font = 'bold 26px monospace';
    ctx2d.fillText('PAUSED', WORLD_W * 0.5, WORLD_H * 0.5 - 6);
    ctx2d.fillStyle = '#cbd5e1';
    ctx2d.font = '12px monospace';
    ctx2d.fillText('Press P or Esc to resume', WORLD_W * 0.5, WORLD_H * 0.5 + 20);
    ctx2d.restore();
  }

  // Game Over / Tour Victory Overlay
  if (game.state === GameState.GAME_OVER) {
    ctx2d.save();
    ctx2d.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx2d.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx2d.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx2d.beginPath();
    ctx2d.roundRect(WORLD_W * 0.5 - 160, WORLD_H * 0.5 - 70, 320, 140, 14);
    ctx2d.fill();
    ctx2d.strokeStyle = game.victory ? 'rgba(250, 204, 21, 0.85)' : 'rgba(248, 113, 113, 0.8)';
    ctx2d.lineWidth = 2;
    ctx2d.stroke();
    ctx2d.textAlign = 'center';
    ctx2d.fillStyle = game.victory ? '#fde047' : '#f87171';
    ctx2d.font = 'bold 22px monospace';
    ctx2d.fillText(game.victory ? 'TOUR COMPLETE!' : 'GAME OVER', WORLD_W * 0.5, WORLD_H * 0.5 - 34);
    ctx2d.fillStyle = '#f8fafc';
    ctx2d.font = 'bold 14px monospace';
    ctx2d.fillText(`SCORE: ${game.score}   HIGH: ${getCurrentHighScore()}`, WORLD_W * 0.5, WORLD_H * 0.5 - 4);
    if (game.newHighScore) {
      ctx2d.fillStyle = '#4ade80';
      ctx2d.font = 'bold 12px monospace';
      ctx2d.fillText('NEW HIGH SCORE!', WORLD_W * 0.5, WORLD_H * 0.5 + 18);
    }
    ctx2d.fillStyle = '#cbd5e1';
    ctx2d.font = '12px monospace';
    ctx2d.fillText('Press R or click New Game to play again', WORLD_W * 0.5, WORLD_H * 0.5 + 48);
    ctx2d.restore();
  }
}

function render() {
  ctx.save();
  if (game.shakeTimer > 0 && game.shakeMag > 0) {
    const sx = (Math.random() - 0.5) * 2 * game.shakeMag;
    const sy = (Math.random() - 0.5) * 2 * game.shakeMag;
    ctx.translate(sx, sy);
  }

  drawBackground(ctx, WORLD_W, WORLD_H, FLOOR_Y, game.levelIndex);
  drawGeometry(ctx, game.geometry);
  for (const h of game.harpoons) {
    drawHarpoon(ctx, h);
  }
  for (const bullet of game.bullets) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.fillRect(bullet.x - 0.9, bullet.y + bullet.r, 1.8, 6);
  }
  for (const p of game.powerups) {
    drawPowerup(ctx, p);
  }
  const ballFx = { freezeTimer: game.freezeTimer, slowTimer: game.slowTimer };
  for (const ball of game.balls) {
    drawBall(ctx, ball, RADIUS, BALL_COLORS, ballFx);
  }
  const primaryHarpoon = game.harpoons.length ? game.harpoons[0] : null;
  drawPlayer(ctx, game.player, FLOOR_Y, primaryHarpoon, game.state);
  if (game.player.shieldCharges > 0) {
    const pulse = 0.58 + 0.25 * Math.sin(performance.now() * 0.01);
    ctx.strokeStyle = `rgba(125, 211, 252, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(game.player.x, game.player.y - game.player.h * 0.62, game.player.hitR + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawParticles(ctx);
  drawFloatingPopups(ctx);
  if (settings.showDebug) {
    drawDebugHitboxes(ctx);
  }
  if (game.flashAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = game.flashAlpha;
    ctx.fillStyle = game.flashColor;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.restore();
  }
  ctx.restore();
  drawOverlays(ctx);
}

function updateHud() {
  scoreEl.textContent = game.score.toString();
  if (highScoreEl) highScoreEl.textContent = getCurrentHighScore().toString();
  levelEl.textContent = (game.levelIndex + 1).toString();
  livesEl.textContent = game.lives.toString();
  if (timeEl) {
    if (isEndlessMode()) timeEl.textContent = '∞';
    else timeEl.textContent = game.levelTimeLeft.toFixed(1);
  }

  const weaponLabel = game.player.weaponType === WEAPON_TYPES.single ? 'harpoon' : game.player.weaponType;
  if (weaponBadgeEl) {
    weaponBadgeEl.textContent = WEAPON_LABELS[game.player.weaponType] || 'Harpoon';
  }
  const chainMult = game.chainCount >= 2 ? Math.min(8, 1 << Math.min(3, game.chainCount - 1)) : 1;
  if (comboBadgeEl) {
    if (chainMult > 1) {
      comboBadgeEl.textContent = `${chainMult}x Chain`;
      comboBadgeEl.classList.remove('hidden');
    } else {
      comboBadgeEl.classList.add('hidden');
    }
  }
  const fxParts = [];
  if (game.player.shieldCharges > 0) fxParts.push('Shield');
  if (game.freezeTimer > 0) fxParts.push(`Freeze ${game.freezeTimer.toFixed(1)}s`);
  else if (game.slowTimer > 0) fxParts.push(`Slow ${game.slowTimer.toFixed(1)}s`);
  if (fxBadgeEl) {
    if (fxParts.length) {
      fxBadgeEl.textContent = fxParts.join(' • ');
      fxBadgeEl.classList.remove('hidden');
    } else {
      fxBadgeEl.classList.add('hidden');
    }
  }

  const pauseLabel = game.paused ? ' [PAUSED]' : '';
  statusEl.textContent = `${game.status}${pauseLabel} | ${weaponLabel}`;
}

function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  sfx.unlock();
}

function isFireKey(ev) {
  return ev.code === 'Space' || ev.key === 'Enter';
}

function preventArrowScroll(ev) {
  const key = ev.key.toLowerCase();
  if (
    key === 'arrowleft' ||
    key === 'arrowright' ||
    key === 'arrowup' ||
    key === 'arrowdown' ||
    ev.code === 'Space'
  ) {
    ev.preventDefault();
  }
}

function handleKeyDown(ev) {
  unlockAudio();
  if (settingsModal && !settingsModal.classList.contains('hidden')) {
    if (ev.key === 'Escape') {
      closeSettings();
      ev.preventDefault();
    }
    return;
  }
  const key = ev.key.toLowerCase();
  if (key === 'p' || ev.key === 'Escape') {
    if (!ev.repeat) togglePause();
    ev.preventDefault();
    return;
  }
  if (key === 'm') {
    if (!ev.repeat) toggleMute();
    ev.preventDefault();
    return;
  }
  if (key === 'r') {
    newGame();
    ev.preventDefault();
    return;
  }
  if (key === 'arrowleft' || key === 'a') {
    keyInput.left = true;
    ev.preventDefault();
  }
  if (key === 'arrowright' || key === 'd') {
    keyInput.right = true;
    ev.preventDefault();
  }
  if (key === 'arrowup' || key === 'w') {
    keyInput.up = true;
    ev.preventDefault();
  }
  if (key === 'arrowdown' || key === 's') {
    keyInput.down = true;
    ev.preventDefault();
  }
  if (isFireKey(ev)) {
    keyInput.fireHeld = true;
    if (!ev.repeat) {
      queueFirePress();
    }
    ev.preventDefault();
  }
  syncCombinedInput();
}

function handleKeyUp(ev) {
  const key = ev.key.toLowerCase();
  if (key === 'arrowleft' || key === 'a') {
    keyInput.left = false;
    ev.preventDefault();
  }
  if (key === 'arrowright' || key === 'd') {
    keyInput.right = false;
    ev.preventDefault();
  }
  if (key === 'arrowup' || key === 'w') {
    keyInput.up = false;
    ev.preventDefault();
  }
  if (key === 'arrowdown' || key === 's') {
    keyInput.down = false;
    ev.preventDefault();
  }
  if (isFireKey(ev)) {
    keyInput.fireHeld = false;
    ev.preventDefault();
  }
  syncCombinedInput();
}

function pollGamepad() {
  const pads = navigator.getGamepads?.();
  if (!pads) return;
  let pad = null;
  for (const candidate of pads) {
    if (candidate && candidate.connected) {
      pad = candidate;
      break;
    }
  }
  if (!pad) {
    padInput.left = false;
    padInput.right = false;
    padInput.up = false;
    padInput.down = false;
    padInput.fireHeld = false;
    padInput.prevFireHeld = false;
    padInput.prevStartHeld = false;
    syncCombinedInput();
    return;
  }
  const axX = pad.axes?.[0] || 0;
  const axY = pad.axes?.[1] || 0;
  padInput.left = axX < -0.35 || !!pad.buttons?.[14]?.pressed;
  padInput.right = axX > 0.35 || !!pad.buttons?.[15]?.pressed;
  padInput.up = axY < -0.35 || !!pad.buttons?.[12]?.pressed;
  padInput.down = axY > 0.35 || !!pad.buttons?.[13]?.pressed;
  const fireNow = !!(pad.buttons?.[0]?.pressed || pad.buttons?.[1]?.pressed || pad.buttons?.[2]?.pressed);
  if (fireNow && !padInput.prevFireHeld) {
    unlockAudio();
    queueFirePress();
  }
  padInput.fireHeld = fireNow;
  padInput.prevFireHeld = fireNow;

  const startNow = !!pad.buttons?.[9]?.pressed;
  if (startNow && !padInput.prevStartHeld) {
    togglePause();
  }
  padInput.prevStartHeld = startNow;
  syncCombinedInput();
}

function bindTouchControls() {
  if (!touchControlsEl) return;
  const buttons = touchControlsEl.querySelectorAll('[data-touch]');
  for (const btn of buttons) {
    const action = btn.getAttribute('data-touch');
    const setState = (active) => {
      btn.classList.toggle('active', active);
      if (action === 'fire') {
        if (active && !touchInput.fireHeld) {
          queueFirePress();
        }
        touchInput.fireHeld = active;
      } else if (Object.prototype.hasOwnProperty.call(touchInput, action)) {
        touchInput[action] = active;
      }
      syncCombinedInput();
    };
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      unlockAudio();
      btn.setPointerCapture?.(ev.pointerId);
      setState(true);
    });
    btn.addEventListener('pointerup', (ev) => {
      ev.preventDefault();
      setState(false);
    });
    btn.addEventListener('pointercancel', () => setState(false));
    btn.addEventListener('lostpointercapture', () => setState(false));
  }
}

function loop() {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    // Cap frame delta to prevent tab-switch spiral-of-death simulation spikes
    const frameDt = Math.min(Math.max(0, (now - last) / 1000), MAX_FRAME_DT);
    last = now;
    pollGamepad();
    if (!isPaused()) {
      acc += frameDt;
      while (acc >= FIXED_DT) {
        update(FIXED_DT);
        acc -= FIXED_DT;
      }
    } else {
      acc = 0;
    }
    render();
    updateHud();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function clonePlain(value) {
  return JSON.parse(JSON.stringify(value));
}

function installDebugApi() {
  window.__superBusterDebug = {
    getState() {
      return {
        state: game.state,
        status: game.status,
        paused: game.paused,
        levelIndex: game.levelIndex,
        levelTimeLeft: game.levelTimeLeft,
        lives: game.lives,
        score: game.score,
        highScore: getCurrentHighScore(),
        chainCount: game.chainCount,
        panicLevel: game.panicLevel,
        player: clonePlain(game.player),
        harpoon: clonePlain(game.harpoons[0] || { active: false, x: 0, yBottom: FLOOR_Y, yTop: FLOOR_Y, state: 'extend', timer: 0 }),
        harpoons: clonePlain(game.harpoons),
        bullets: clonePlain(game.bullets),
        powerups: clonePlain(game.powerups),
        balls: clonePlain(game.balls),
        geometry: clonePlain(game.geometry),
        settings: clonePlain(settings),
        tuning: clonePlain(game.tuning),
      };
    },
    setBall(index, patch) {
      if (!game.balls[index]) return false;
      Object.assign(game.balls[index], patch);
      return true;
    },
    setPlayerX(x) {
      game.player.x = clamp(Number(x), game.player.w / 2, WORLD_W - game.player.w / 2);
    },
    setPlayer(patch) {
      Object.assign(game.player, patch || {});
    },
    spawnPowerup(type, x, y) {
      if (spawnPowerup(type, x, y)) {
        const p = game.powerups[game.powerups.length - 1];
        p.vy = 0;
      }
    },
    forcePlayerHit() {
      handlePlayerHit({ bypassInvuln: true });
    },
    clearBalls() {
      game.balls = [];
    },
  };
}

document.addEventListener('keydown', preventArrowScroll, { passive: false });
document.addEventListener('keydown', handleKeyDown);
document.addEventListener('keyup', handleKeyUp);
window.addEventListener('blur', clearHeldInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearHeldInputs();
    if (game.state === GameState.PLAYING) {
      togglePause(true);
    }
  }
});
newBtn.addEventListener('click', () => {
  unlockAudio();
  newGame();
});
pauseBtn?.addEventListener('click', () => togglePause());
muteBtn?.addEventListener('click', () => {
  unlockAudio();
  toggleMute();
});
document.addEventListener('pointerdown', unlockAudio, { once: true });
settingsToggle?.addEventListener('click', (ev) => {
  ev.stopPropagation();
  openSettings();
});
settingsClose?.addEventListener('click', closeSettings);
settingsCancel?.addEventListener('click', closeSettings);
settingsApply?.addEventListener('click', applySettingsFromModal);
settingsModal?.addEventListener('click', (ev) => {
  if (ev.target === settingsModal) closeSettings();
});
bindTouchControls();

initGameShell({
  surfaceEl: '#buster-surface',
  canvasEl: canvas,
  baseWidth: WORLD_W,
  baseHeight: WORLD_H,
  canvasBias: 'wide',
  mode: 'fractional',
  fit: 'css',
});

installDebugApi();

async function start() {
  applySettingsToRuntime(null);
  await loadConfiguredLevelPack();
  newGame();
  loop();
}

start();
