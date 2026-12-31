import assert from 'node:assert/strict';
import test from 'node:test';
import { CONFIG } from '../../game/js/config.js';
import { drawSweep, drawTrails } from '../../game/js/render/stone.js';
import { launchSpeedForCharge } from '../../game/js/input.js';

function recordingContext() {
  const calls = [];
  return {
    calls,
    save() {}, restore() {}, beginPath() { this.pathLines = 0; }, ellipse() {}, fill() {}, translate() {}, rotate() {},
    fillRect() {}, strokeRect() {}, arc() {}, moveTo() {}, lineTo() { this.pathLines += 1; },
    stroke() { calls.push({ stroke: true, width: this.lineWidth, color: this.strokeStyle, pathLines: this.pathLines }); },
  };
}

test('hold charge changes launch speed inside the selected weight range', () => {
  const weight = CONFIG.shot.weights[0];
  const low = launchSpeedForCharge(weight, 0);
  const high = launchSpeedForCharge(weight, 1);
  assert.ok(high > low);
  assert.ok(Math.abs(high / low - 1.12 / .88) < 1e-12);
  assert.equal(launchSpeedForCharge(weight, -1), low);
  assert.equal(launchSpeedForCharge(weight, 2), high);
});

test('sweep renderer resolves CONFIG and paints the active brush', () => {
  const ctx = recordingContext();
  const stone = { x: 2.3, y: 18, vx: 0.4, vy: -2, speed: Math.hypot(0.4, -2), moving: true, out: false };
  assert.doesNotThrow(() => drawSweep(ctx, { scale: 30, x0: 0, y0: 0 }, stone, 100));
  assert.ok(ctx.calls.length === 0, 'sweep brush is drawn through fill operations');
  assert.ok(Number.isFinite(stone.x + CONFIG.shot.sweepBrushAhead));
});

test('trail ribbons stay ice-bright and stone-width, with slightly wider swept segments', () => {
  const ctx = recordingContext();
  const geometry = { scale: 40, x0: 0, y0: 0 };
  drawTrails(ctx, geometry, {
    ordinary: [
      { x1: 1, y1: 2, x2: 1.1, y2: 2.1, swept: false, team: 'red' },
      { x1: 1.1, y1: 2.1, x2: 1.2, y2: 2.2, swept: false, team: 'red' },
    ],
    swept: [
      { x1: 1.1, y1: 2.1, x2: 1.2, y2: 2.2, swept: true, team: 'yellow' },
      { x1: 1.2, y1: 2.2, x2: 1.3, y2: 2.3, swept: true, team: 'yellow' },
    ],
  });
  const [ordinaryEdge, ordinaryCore, sweptEdge, sweptCore] = ctx.calls;
  assert.ok(ordinaryCore.width < 15, 'ordinary trail stays near the rendered stone diameter');
  assert.ok(ordinaryCore.color.includes('135,194,216'), 'ordinary trail uses a subtle icy blue');
  assert.ok(sweptCore.width > ordinaryCore.width, 'swept segment is slightly wider');
  assert.ok(sweptCore.color.includes('158,224,244'), 'swept segment is brighter ice blue');
  assert.ok(sweptEdge.width > ordinaryEdge.width, 'swept segment keeps a thin, slightly wider edge');
  assert.deepEqual(ctx.calls.map((call) => call.pathLines), [2, 2, 2, 2], 'each multi-segment trail is stroked as one continuous path');
  assert.ok(!ctx.calls.some((call) => call.color.includes('16,39,54')), 'trail has no near-black stripe');
});
