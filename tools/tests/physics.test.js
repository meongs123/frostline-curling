import assert from 'node:assert/strict';
import { CONFIG } from '../../game/js/config.js';
import { StonePhysics } from '../../game/js/physics.js';

const dt = 1 / CONFIG.loop.fixedHz;
function simulate(stone, sweep = null) {
  let distance = 0;
  for (let i = 0; i < 100_000 && stone.moving; i += 1) {
    const beforeX = stone.x;
    const beforeY = stone.y;
    stone.step(dt, sweep);
    distance += Math.hypot(stone.x - beforeX, stone.y - beforeY);
  }
  return distance;
}

const v0 = 3;
const freeStone = new StonePhysics({ vy: v0 });
const measuredDraw = simulate(freeStone);
const expectedDraw = v0 ** 2 / (2 * CONFIG.stone.friction);
assert.ok(Math.abs(measuredDraw - expectedDraw) < 0.1, 'draw distance matches constant-friction equation');

const cw = new StonePhysics({ vy: -3, spin: 'CW' });
const ccw = new StonePhysics({ vy: -3, spin: 'CCW' });
simulate(cw);
simulate(ccw);
assert.ok(cw.x > 0, 'CW curls right');
assert.ok(ccw.x < 0, 'CCW curls left');

const unswept = new StonePhysics({ vy: -3, spin: 'CW' });
const swept = new StonePhysics({ vy: -3, spin: 'CW' });
const unsweptDraw = simulate(unswept);
const sweptDraw = simulate(swept, true);
assert.ok(sweptDraw > unsweptDraw, 'sweep increases draw distance');
assert.ok(Math.abs(swept.x) < Math.abs(unswept.x), 'sweep reduces curl');

const shooter = new StonePhysics({ x: -0.14, vx: 1 });
const target = new StonePhysics({ x: 0.14 });
StonePhysics.resolveCollision(shooter, target);
const momentum = shooter.mass * shooter.vx + target.mass * target.vx;
assert.ok(shooter.vx >= 0 && shooter.vx < 1 && target.vx > 0, 'head-on collision transfers momentum to target');
assert.ok(Math.abs(momentum - 1) < 1e-9, 'collision conserves total momentum');

console.log(JSON.stringify({
  expectedDraw,
  measuredDraw,
  drawError: measuredDraw - expectedDraw,
  cwLateral: cw.x,
  ccwLateral: ccw.x,
  unsweptDraw,
  sweptDraw,
  sweepDistanceGain: sweptDraw - unsweptDraw,
  unsweptCurl: unswept.x,
  sweptCurl: swept.x,
  headOnVelocityA: shooter.vx,
  headOnVelocityB: target.vx,
  totalMomentum: momentum,
}, null, 2));
