import assert from 'node:assert/strict';
import { CONFIG } from '../../game/js/config.js';
import { createMatch, completeShot } from '../../game/js/match.js';
import { scoreEnd, isInHouse } from '../../game/js/scoring.js';
import { enforceFiveRockRule, removeInvalidStones, takeSnapshot } from '../../game/js/rules.js';
import { StonePhysics } from '../../game/js/physics.js';

const cx = CONFIG.sheet.width / 2;
const cy = CONFIG.sheet.length / 2;
const stoneAt = (color, x, y) => new StonePhysics({ color, x, y });

// One point per red stone strictly nearer than yellow's nearest; ties are blank.
const scoring = scoreEnd([
  stoneAt('red', cx, cy),
  stoneAt('red', cx + 0.30, cy),
  stoneAt('red', cx + 0.70, cy),
  stoneAt('yellow', cx + 0.50, cy),
  stoneAt('yellow', cx + 2.0, cy),
]);
assert.deepEqual({ red: scoring.red, yellow: scoring.yellow, winner: scoring.winner }, { red: 2, yellow: 0, winner: 'red' });
const touchingRadius = CONFIG.house.radius12Foot + CONFIG.stone.radius;
assert.equal(isInHouse(stoneAt('red', cx + touchingRadius - 1e-9, cy)), true);
assert.equal(isInHouse(stoneAt('red', cx + touchingRadius, cy)), false, 'stone exactly touching outer ring is excluded by strict < rule');
assert.deepEqual([scoreEnd([stoneAt('red', cx + touchingRadius, cy)]).red, scoreEnd([stoneAt('red', cx + touchingRadius, cy)]).yellow], [0, 0]);

// Hammer transfers to the non-scoring team, and remains unchanged on a blank.
const match = createMatch({ firstHammer: 'yellow' });
assert.equal(match.currentTeam, 'red');
for (let i = 0; i < 16; i += 1) completeShot(match, [stoneAt('red', cx, cy)]);
assert.equal(match.ends[0].red, 1);
assert.equal(match.hammer, 'yellow');
assert.equal(match.end, 2);
const beforeBlankHammer = match.hammer;
for (let i = 0; i < 16; i += 1) completeShot(match, []);
assert.equal(match.ends[1].winner, null);
assert.equal(match.hammer, beforeBlankHammer);
assert.equal(match.end, 3);

// FGZ guard collision violation restores the pre-shot guard and removes the delivered stone.
const teeY = cy;
const guard = stoneAt('yellow', cx + CONFIG.house.radius12Foot + 0.25, teeY + 2.0);
const delivered = stoneAt('red', cx + 0.2, teeY + 2.0);
const stones = [guard, delivered];
const snapshot = takeSnapshot(stones);
guard.x += 0.4;
guard.out = true;
guard.outReason = 'back-line';
const fgz = enforceFiveRockRule(stones, snapshot, 'red', delivered);
assert.equal(fgz.violation, true);
assert.equal(guard.x, snapshot[0].x);
assert.equal(guard.y, snapshot[0].y);
assert.equal(guard.out, false);
assert.equal(delivered.out, true);
assert.equal(delivered.outReason, 'fgz-violation');

// Out-of-play cleanup: a stone stopped wholly before the hog line is removed.
const hogY = cy + CONFIG.lines.hogAheadOfTee;
const hogStone = new StonePhysics({ color: 'yellow', x: cx, y: hogY + CONFIG.stone.radius + 0.01 });
hogStone.moving = false;
hogStone.stopped = true;
removeInvalidStones([hogStone]);
assert.equal(hogStone.out, true);
assert.equal(hogStone.outReason, 'short-of-hog');
const backStone = new StonePhysics({ color: 'red', x: cx, y: cy - CONFIG.lines.backBehindTee - CONFIG.stone.radius - 0.01 });
const sideStone = new StonePhysics({ color: 'yellow', x: -CONFIG.stone.radius - 0.01, y: cy });
removeInvalidStones([backStone, sideStone]);
assert.equal(backStone.outReason, 'back-line');
assert.equal(sideStone.outReason, 'side');

console.log('FASE 4 checks passed: scoring/house-edge, hammer score+blank, FGZ restore+penalty, hog/back/side removal');
