import assert from 'node:assert/strict';
import { CONFIG } from '../../game/js/config.js';
import { chooseShot, generateCandidates } from '../../game/js/ai.js';
import { StonePhysics } from '../../game/js/physics.js';

const cx = CONFIG.sheet.width / 2;
const cy = CONFIG.sheet.length / 2;
const openShot = new StonePhysics({ id: 'open-shot', x: cx + 0.1, y: cy, color: 'red' });
const candidates = generateCandidates([openShot], 'yellow', 7);
assert.equal(candidates.length, 64);
assert.deepEqual(new Set(candidates.map((candidate) => candidate.name)).has('take-out'), true);
assert.deepEqual(new Set(candidates.map((candidate) => candidate.name)).has('hit-stick'), true);
assert.deepEqual(new Set(candidates.map((candidate) => candidate.name)).has('hit-roll'), true);
assert.deepEqual(new Set(candidates.map((candidate) => candidate.name)).has('guard-high'), true);
assert.deepEqual(new Set(candidates.map((candidate) => candidate.name)).has('draw-button'), true);

const takeout = chooseShot([openShot], { team: 'yellow', seed: 7 });
assert.equal(takeout.type, 'take-out');
assert.ok(takeout.decisionMs < 1000, `decision took ${takeout.decisionMs}ms`);
const empty = chooseShot([], { team: 'yellow', seed: 7 });
assert.ok(['guard', 'draw'].includes(empty.type));
assert.ok(empty.decisionMs < 1000, `decision took ${empty.decisionMs}ms`);

// Dense/full-house position remains evaluable and returns a valid launch rather than throwing.
const crowded = Array.from({ length: 16 }, (_, index) => {
  const angle = index * Math.PI / 8;
  return new StonePhysics({
    id: `crowded-${index}`,
    x: cx + Math.cos(angle) * (0.20 + (index % 3) * 0.12),
    y: cy + Math.sin(angle) * (0.20 + (index % 3) * 0.12),
    color: index % 2 ? 'red' : 'yellow',
  });
});
const crowdedDecision = chooseShot(crowded, { team: 'yellow', seed: 19 });
assert.ok(Number.isFinite(crowdedDecision.vx) && Number.isFinite(crowdedDecision.vy));
assert.ok(crowdedDecision.candidateCount >= 48 && crowdedDecision.candidateCount <= 80);
console.log(`AI checks passed: ${candidates.length} candidates, take-out, empty-house ${empty.type}, dense-house fallback safety; timings ${takeout.decisionMs.toFixed(1)}/${empty.decisionMs.toFixed(1)}ms`);
