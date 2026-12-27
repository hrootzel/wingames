import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeLevelPack,
  normalizeRect,
  makeBall,
  updateBall,
  clampBallVelocity,
  collideBallWithSolid,
  advanceHarpoon,
  harpoonHitsBall,
  findBulletSolidHit,
  findLadderAtPosition,
  findPlayerSupportY,
  findSupportBelowY,
  findLadderTopSupportY,
  findLadderExitPlatformY,
  updatePlayerMovement,
} from '../super_buster_engine.mjs';

const WORLD_W = 640;
const FLOOR_Y = 336;
const RADIUS = [10, 16, 24, 34];
const JUMP_SPEED = [520, 650, 780, 920];
const VX_MAG = [210, 190, 170, 150];

test('normalizeLevelPack parses campaign JSON', () => {
  const pack = JSON.parse(readFileSync('levels/levelpack_v1.json', 'utf8'));
  const levels = normalizeLevelPack(pack, { maxSize: RADIUS.length - 1 });
  assert.equal(levels.length, 40);
  assert.equal(levels[0].id, 'L1');
  assert.equal(levels[39].id, 'L40');
  assert.ok(levels[0].balls.length >= 1);
  assert.ok(Array.isArray(levels[1].geometry.solids));
  assert.ok(levels[1].geometry.solids.length > 0);
  const hasHexa = levels.some((lvl) => lvl.balls.some((b) => b.type === 'hexa'));
  assert.equal(hasHexa, true);
  const hasBouncy = levels.some((lvl) => lvl.balls.some((b) => b.type === 'bouncy'));
  const hasSeeker = levels.some((lvl) => lvl.balls.some((b) => b.type === 'seeker'));
  assert.equal(hasBouncy, true);
  assert.equal(hasSeeker, true);
});

test('normalizeLevelPack parses v2 campaign JSON', () => {
  const pack = JSON.parse(readFileSync('levels/levelpack_v2.json', 'utf8'));
  const levels = normalizeLevelPack(pack, { maxSize: RADIUS.length - 1 });
  assert.equal(levels.length, 40);
  assert.equal(levels[0].id, 'L1');
  assert.equal(levels[39].id, 'L40');
  assert.ok(levels[0].balls.length >= 1);
});

test('normalizeLevelPack rejects invalid format', () => {
  assert.throws(() => normalizeLevelPack({ version: 2, levels: [] }), /Invalid level pack format/);
});

test('normalizeRect preserves solid metadata and infers barrier orientation', () => {
  const vertical = normalizeRect({ x: 120, y: 64, w: 14, h: 120, destructible: true, hitPoints: 2, drop: 'clock' });
  assert.equal(vertical.kind, 'barrier');
  assert.equal(vertical.destructible, true);
  assert.equal(vertical.hitPoints, 2);
  assert.equal(vertical.drop, 'clock');
  const platform = normalizeRect({ x: 80, y: 220, w: 160, h: 10 });
  assert.equal(platform.kind, 'platform');
  assert.equal(platform.destructible, false);
  assert.equal(platform.hitPoints, 0);
});

test('makeBall clamps spawn into world and floor bounds', () => {
  const ball = makeBall(
    { size: 99, x: -200, y: 999, dir: -1 },
    { radius: RADIUS, vxMag: VX_MAG, jumpSpeed: JUMP_SPEED, worldW: WORLD_W, floorY: FLOOR_Y },
  );
  assert.equal(ball.size, RADIUS.length - 1);
  assert.equal(ball.x, RADIUS[RADIUS.length - 1]);
  assert.equal(ball.y, FLOOR_Y - RADIUS[RADIUS.length - 1]);
  assert.ok(ball.vx < 0);
});

test('makeBall preserves hexa type and sets spin data', () => {
  const ball = makeBall(
    { type: 'hexa', size: 2, x: 200, y: 120, dir: 1 },
    { radius: RADIUS, vxMag: VX_MAG, jumpSpeed: JUMP_SPEED, worldW: WORLD_W, floorY: FLOOR_Y },
  );
  assert.equal(ball.type, 'hexa');
  assert.ok(Number.isFinite(ball.spin));
  assert.ok(Number.isFinite(ball.spinRate));
  assert.ok(ball.vx > VX_MAG[2]);
});

test('updateBall bounces off floor with size jump speed', () => {
  const ball = { size: 2, x: 200, y: FLOOR_Y - RADIUS[2] - 0.5, vx: 0, vy: 300 };
  updateBall(ball, 1 / 60, {
    gravity: 1800,
    radius: RADIUS,
    jumpSpeed: JUMP_SPEED,
    vxMag: VX_MAG,
    capFactor: 1.08,
    worldW: WORLD_W,
    floorY: FLOOR_Y,
  });
  assert.equal(ball.y, FLOOR_Y - RADIUS[2]);
  assert.equal(ball.vy, -JUMP_SPEED[2]);
});

test('updateBall keeps hexa floating without gravity acceleration', () => {
  const ball = { type: 'hexa', size: 2, x: 200, y: 170, vx: 120, vy: -90, spin: 0, spinRate: 2.2 };
  updateBall(ball, 1 / 60, {
    gravity: 1800,
    radius: RADIUS,
    jumpSpeed: JUMP_SPEED,
    vxMag: VX_MAG,
    capFactor: 1.08,
    worldW: WORLD_W,
    floorY: FLOOR_Y,
  });
  assert.ok(Math.abs(ball.vy + 90) < 1e-6);
  assert.ok(ball.spin !== 0);
});

test('updateBall bouncy type uses stronger floor rebound', () => {
  const ball = { type: 'bouncy', size: 2, x: 200, y: FLOOR_Y - RADIUS[2] - 0.3, vx: 0, vy: 220 };
  updateBall(ball, 1 / 60, {
    gravity: 1800,
    radius: RADIUS,
    jumpSpeed: JUMP_SPEED,
    vxMag: VX_MAG,
    capFactor: 1.08,
    worldW: WORLD_W,
    floorY: FLOOR_Y,
  });
  assert.ok(ball.vy < -JUMP_SPEED[2]);
});

test('updateBall seeker type nudges vx toward player x', () => {
  const ball = { type: 'seeker', size: 2, x: 240, y: 180, vx: -40, vy: 10 };
  updateBall(ball, 1 / 30, {
    gravity: 1800,
    radius: RADIUS,
    jumpSpeed: JUMP_SPEED,
    vxMag: VX_MAG,
    capFactor: 1.08,
    worldW: WORLD_W,
    floorY: FLOOR_Y,
    playerX: 340,
  });
  assert.ok(ball.vx > -40);
});

test('clampBallVelocity prevents runaway speed growth', () => {
  const ball = { size: 3, vx: 999, vy: -999 };
  const jump = [240, 320, 420, 520];
  const vx = [118, 108, 98, 90];
  clampBallVelocity(ball, { jumpSpeed: jump, vxMag: vx, capFactor: 1.08 });
  assert.ok(Math.abs(ball.vx) <= vx[3] * 1.08 + 1e-6);
  assert.ok(Math.abs(ball.vy) <= jump[3] * 1.08 + 1e-6);
});

test('collideBallWithSolid resolves top-face hit and flips vy upward', () => {
  const rect = { x: 120, y: 180, w: 200, h: 12 };
  const ball = { size: 1, x: 220, y: 188, prevX: 220, prevY: 160, vx: 0, vy: 220 };
  const hit = collideBallWithSolid(ball, rect, RADIUS);
  assert.equal(hit, true);
  assert.equal(ball.y, rect.y - RADIUS[1]);
  assert.ok(ball.vy <= 0);
});

test('collideBallWithSolid resolves side hit and flips vx', () => {
  const rect = { x: 200, y: 100, w: 120, h: 40 };
  const ball = { size: 1, x: 210, y: 120, prevX: 170, prevY: 120, vx: 180, vy: 0 };
  const hit = collideBallWithSolid(ball, rect, RADIUS);
  assert.equal(hit, true);
  assert.equal(ball.x, rect.x - RADIUS[1]);
  assert.ok(ball.vx <= 0);
});

test('advanceHarpoon stops at nearest solid underside while extending', () => {
  const harpoon = {
    active: true,
    x: 250,
    yBottom: 308,
    yTop: 260,
    extendSpeed: 900,
    stickTime: 0.15,
    state: 'extend',
    timer: 0,
  };
  const solids = [
    { x: 200, y: 180, w: 100, h: 12 },
    { x: 220, y: 120, w: 80, h: 12 },
  ];
  const result = advanceHarpoon(harpoon, 0.1, solids, 0);
  assert.equal(result.stuck, true);
  assert.equal(result.stuckAt, 'solid');
  assert.equal(result.solidIndex, 0);
  assert.equal(harpoon.state, 'stick');
  assert.equal(harpoon.yTop, 192);
});

test('harpoonHitsBall detects intersection along vertical segment', () => {
  const harpoon = { active: true, x: 300, yTop: 120, yBottom: 308 };
  const hitBall = { size: 1, x: 296, y: 180 };
  const missBall = { size: 1, x: 340, y: 180 };
  assert.equal(harpoonHitsBall(harpoon, hitBall, RADIUS), true);
  assert.equal(harpoonHitsBall(harpoon, missBall, RADIUS), false);
});

test('findLadderAtPosition finds ladder by x/y with margins', () => {
  const ladders = [{ x: 300, y: 180, w: 20, h: 156 }];
  const hit = findLadderAtPosition(310, 330, ladders);
  assert.equal(hit?.index, 0);
});

test('updatePlayerMovement climbs ladder when up is pressed', () => {
  const ladders = [{ x: 300, y: 180, w: 20, h: 156 }];
  const player = {
    x: 309,
    y: FLOOR_Y,
    w: 22,
    h: 28,
    onLadder: false,
    ladderIndex: -1,
  };
  const beforeY = player.y;
  const result = updatePlayerMovement(
    player,
    { left: false, right: false, up: true, down: false },
    1 / 30,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, ladders, solids: [] },
  );
  assert.equal(result.onLadder, true);
  assert.equal(player.onLadder, true);
  assert.equal(player.x, 310);
  assert.ok(player.y < beforeY);
});

test('updatePlayerMovement keeps grounded player on floor when no ladder input', () => {
  const player = {
    x: 320,
    y: FLOOR_Y,
    vy: 0,
    w: 22,
    h: 28,
    onLadder: false,
    ladderIndex: -1,
  };
  updatePlayerMovement(
    player,
    { left: false, right: true, up: false, down: false },
    1 / 60,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, ladders: [], solids: [] },
  );
  assert.equal(player.y, FLOOR_Y);
  assert.ok(player.x > 320);
});

test('findLadderExitPlatformY finds platform joined to ladder top', () => {
  const ladder = { x: 300, y: 226, w: 20, h: 110 };
  const solids = [{ x: 238, y: 214, w: 164, h: 12 }];
  const exitY = findLadderExitPlatformY(310, ladder, solids, 11);
  assert.equal(exitY, 214);
});

test('findPlayerSupportY returns platform top support before floor', () => {
  const solids = [{ x: 238, y: 214, w: 164, h: 12 }];
  const supportY = findPlayerSupportY(310, 214, solids, FLOOR_Y, 11, 24);
  assert.equal(supportY, 214);
});

test('findPlayerSupportY ignores barrier tops for standing support', () => {
  const solids = [
    { x: 305, y: 120, w: 14, h: 120, kind: 'barrier' },
    { x: 238, y: 214, w: 164, h: 12, kind: 'platform' },
  ];
  const supportY = findPlayerSupportY(310, 214, solids, FLOOR_Y, 11, 24);
  assert.equal(supportY, 214);
});

test('findSupportBelowY returns nearest support below current y', () => {
  const solids = [
    { x: 238, y: 214, w: 164, h: 12 },
    { x: 260, y: 280, w: 120, h: 12 },
  ];
  const supportY = findSupportBelowY(310, 220, solids, FLOOR_Y, 11);
  assert.equal(supportY, 280);
});

test('findLadderTopSupportY returns ladder top near ladder center', () => {
  const ladders = [{ x: 313, y: 178, w: 14, h: 158 }];
  const supportY = findLadderTopSupportY(320, 179, ladders, 11, 12);
  assert.equal(supportY, 178);
});

test('findSupportBelowY can land on ladder top when no solid underfoot', () => {
  const ladders = [{ x: 313, y: 178, w: 14, h: 158 }];
  const supportY = findSupportBelowY(320, 170, [], FLOOR_Y, 11, ladders);
  assert.equal(supportY, 178);
});

test('updatePlayerMovement dismounts onto platform at ladder top', () => {
  const ladders = [{ x: 300, y: 226, w: 20, h: 110 }];
  const solids = [{ x: 238, y: 214, w: 164, h: 12 }];
  const player = {
    x: 310,
    y: 254.3,
    w: 22,
    h: 28,
    onLadder: true,
    ladderIndex: 0,
  };
  const result = updatePlayerMovement(
    player,
    { left: false, right: false, up: true, down: false },
    1 / 60,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, ladders, solids },
  );
  assert.equal(result.onLadder, false);
  assert.equal(player.onLadder, false);
  assert.equal(player.y, 214);
});

test('updatePlayerMovement dismounts onto ladder top when no joined platform exists', () => {
  const ladders = [{ x: 313, y: 178, w: 14, h: 158 }];
  const player = {
    x: 320,
    y: 206.3,
    w: 22,
    h: 28,
    onLadder: true,
    ladderIndex: 0,
  };
  const result = updatePlayerMovement(
    player,
    { left: false, right: false, up: true, down: false },
    1 / 60,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, ladders, solids: [] },
  );
  assert.equal(result.onLadder, false);
  assert.equal(player.onLadder, false);
  assert.equal(player.y, 178);
});

test('updatePlayerMovement can cross a small ladder-top gap while moving', () => {
  const ladders = [{ x: 313, y: 178, w: 14, h: 158 }];
  const solids = [
    { x: 96, y: 178, w: 182, h: 12 },
    { x: 362, y: 178, w: 182, h: 12 },
  ];
  const player = {
    x: 320,
    y: 178,
    vy: 0,
    w: 22,
    h: 28,
    onLadder: false,
    ladderIndex: -1,
    gapBridgeRemaining: 0,
    gapBridgeY: 178,
  };
  for (let i = 0; i < 14; i += 1) {
    updatePlayerMovement(
      player,
      { left: true, right: false, up: false, down: false },
      1 / 60,
      { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, gravity: 1800, ladders, solids },
    );
  }
  assert.ok(player.x <= 269);
  assert.ok(Math.abs(player.y - 178) <= 1.0);
});

test('updatePlayerMovement falls if stopping over ladder-top gap', () => {
  const ladders = [{ x: 313, y: 178, w: 14, h: 158 }];
  const solids = [
    { x: 96, y: 178, w: 182, h: 12 },
    { x: 362, y: 178, w: 182, h: 12 },
  ];
  const player = {
    x: 290,
    y: 178,
    vy: 0,
    w: 22,
    h: 28,
    onLadder: false,
    ladderIndex: -1,
    gapBridgeRemaining: 18,
    gapBridgeY: 178,
  };
  updatePlayerMovement(
    player,
    { left: false, right: false, up: false, down: false },
    1 / 60,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, gravity: 1800, ladders, solids },
  );
  assert.ok(player.y > 178);
  assert.ok(player.y < FLOOR_Y);
});

test('updatePlayerMovement does not re-enter ladder from platform when holding up', () => {
  const ladders = [{ x: 300, y: 226, w: 20, h: 110 }];
  const solids = [{ x: 238, y: 214, w: 164, h: 12 }];
  const player = {
    x: 310,
    y: 214,
    w: 22,
    h: 28,
    onLadder: false,
    ladderIndex: -1,
  };
  const result = updatePlayerMovement(
    player,
    { left: false, right: false, up: true, down: false },
    1 / 60,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, ladders, solids },
  );
  assert.equal(result.onLadder, false);
  assert.equal(player.onLadder, false);
  assert.equal(player.y, 214);
});

test('updatePlayerMovement falls gradually after leaving platform edge', () => {
  const solids = [{ x: 238, y: 214, w: 164, h: 12 }];
  const player = {
    x: 391,
    y: 214,
    vy: 0,
    w: 22,
    h: 28,
    onLadder: false,
    ladderIndex: -1,
  };
  updatePlayerMovement(
    player,
    { left: false, right: true, up: false, down: false },
    1 / 60,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, gravity: 1800, ladders: [], solids },
  );
  assert.ok(player.y > 214);
  assert.ok(player.y < FLOOR_Y);
});

test('updatePlayerMovement enters ladder when pressing down from platform above ladder top', () => {
  const ladders = [{ x: 312, y: 226, w: 16, h: 110 }];
  const solids = [{ x: 238, y: 214, w: 164, h: 12 }];
  const player = {
    x: 320,
    y: 214,
    vy: 0,
    w: 22,
    h: 28,
    onLadder: false,
    ladderIndex: -1,
  };
  const result = updatePlayerMovement(
    player,
    { left: false, right: false, up: false, down: true },
    1 / 30,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, ladders, solids },
  );
  assert.equal(result.onLadder, true);
  assert.equal(player.onLadder, true);
  assert.equal(player.x, 320);
  assert.ok(player.y > 214);
});

test('advanceHarpoon deactivates sticky wire when anchored solid is destroyed', () => {
  const solid = { x: 200, y: 180, w: 100, h: 12, _destroyed: false };
  const harpoon = {
    active: true,
    x: 250,
    yBottom: 308,
    yTop: 220,
    extendSpeed: 900,
    stickTime: 2.2,
    state: 'extend',
    timer: 0,
  };
  const stuckRes = advanceHarpoon(harpoon, 0.1, [solid], 0);
  assert.equal(stuckRes.stuck, true);
  assert.equal(harpoon.state, 'stick');
  assert.equal(harpoon.stuckSolid, solid);

  solid._destroyed = true;
  const afterRes = advanceHarpoon(harpoon, 1 / 60, [solid], 0);
  assert.equal(afterRes.anchorBroken, true);
  assert.equal(harpoon.active, false);
});

test('collideBallWithSolid enforces minimum rebound on platform tops when jumpSpeed is provided', () => {
  const rect = { x: 120, y: 200, w: 200, h: 12 };
  const ball = { type: 'normal', size: 1, x: 220, y: 188, prevX: 220, prevY: 182, vx: 0, vy: 15 };
  const hit = collideBallWithSolid(ball, rect, RADIUS, { jumpSpeed: [360, 450, 520, 580] });
  assert.equal(hit, true);
  assert.equal(ball.y, rect.y - RADIUS[1]);
  assert.ok(ball.vy <= -450 * 0.78 + 1e-6);
});

test('findBulletSolidHit detects active solids and ignores destroyed solids', () => {
  const solids = [
    { x: 200, y: 180, w: 100, h: 12, _destroyed: true },
    { x: 200, y: 140, w: 100, h: 12, _destroyed: false },
  ];
  assert.equal(findBulletSolidHit({ x: 250, y: 186, r: 2.6 }, solids), -1);
  assert.equal(findBulletSolidHit({ x: 250, y: 153, r: 2.6 }, solids), 1);
});

test('updatePlayerMovement blocks horizontal movement against floor-level barrier but allows passing underneath overhead barrier', () => {
  const floorBarrier = [{ x: 350, y: 260, w: 16, h: 76, kind: 'barrier' }];
  const player = {
    x: 335,
    y: FLOOR_Y,
    vy: 0,
    w: 22,
    h: 28,
    onLadder: false,
    ladderIndex: -1,
  };
  updatePlayerMovement(
    player,
    { left: false, right: true, up: false, down: false },
    0.1,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, ladders: [], solids: floorBarrier },
  );
  assert.equal(player.x, 350 - player.w * 0.5);

  const overheadBarrier = [{ x: 350, y: 180, w: 16, h: 110, kind: 'barrier' }];
  player.x = 335;
  updatePlayerMovement(
    player,
    { left: false, right: true, up: false, down: false },
    0.1,
    { floorY: FLOOR_Y, worldW: WORLD_W, moveSpeed: 220, climbSpeed: 180, ladders: [], solids: overheadBarrier },
  );
  assert.ok(player.x > 350);
});
