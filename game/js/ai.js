// Tactical curling engine: generateCandidates explores 64 deterministic draw/guard/take-out lines; chooseShot clones StonePhysics outcomes and evaluatePosition ranks hammer-aware scoring, guards, and opponent displacement.
import { CONFIG } from './config.js';
import { StonePhysics } from './physics.js';
import { distanceToButton, isInHouse } from './scoring.js';
const CENTER_X = CONFIG.sheet.width / 2;
const TEE_Y = CONFIG.sheet.length / 2;
const HACK = { x: CENTER_X, y: TEE_Y + CONFIG.lines.hackAheadOfTee };
const OFFSETS = [-0.18, -0.06, 0.06, 0.18];
const WEIGHT_OFFSETS = [-0.28, -0.08, 0.08, 0.28];
const MAX_SIM_STEPS = 2200;
const SIM_DT = 1 / 60;

function seededUnit(seed) {
  let value = seed >>> 0;
  value = (value + 0x6d2b79f5) >>> 0;
  let t = value;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function cloneStone(stone) {
  const copy = new StonePhysics({
    id: stone.id, x: stone.x, y: stone.y, vx: stone.vx, vy: stone.vy,
    spin: stone.spin, radius: stone.radius, mass: stone.mass, color: stone.color,
  });
  copy.moving = Boolean(stone.moving) && !stone.out;
  copy.stopped = !copy.moving;
  copy.out = Boolean(stone.out);
  copy.outReason = stone.outReason ?? null;
  return copy;
}

function nearestEnemy(stones, team) {
  return stones.filter((stone) => stone.color !== team && !stone.out)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))[0] ?? null;
}

function openLaneX(stones, fallback = CENTER_X) {
  const candidates = [CENTER_X, CENTER_X - 0.42, CENTER_X + 0.42, CENTER_X - 0.78, CENTER_X + 0.78];
  return candidates.map((x) => ({
    x,
    clearance: Math.min(Infinity, ...stones.filter((stone) => !stone.out).map((stone) => Math.hypot(stone.x - x, stone.y - (TEE_Y + 2.0)))),
  })).sort((a, b) => b.clearance - a.clearance)[0]?.x ?? fallback;
}

function plansFor(stones, team) {
  const enemy = nearestEnemy(stones, team);
  const enemyShot = stones.filter((stone) => stone.color !== team && !stone.out && isInHouse(stone))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))[0] ?? enemy;
  const lane = openLaneX(stones);
  const drawAlternateX = stones.some((stone) => !stone.out && stone.color === team && isInHouse(stone))
    ? (lane < CENTER_X ? CENTER_X + 0.27 : CENTER_X - 0.27)
    : CENTER_X;
  const draw = (name, x = CENTER_X, y = TEE_Y) => ({ name, type: 'draw', x, y, extra: 0 });
  const guard = (name, x, y) => ({ name, type: 'guard', x, y, extra: 0 });
  const hit = (name, target, extra) => target
    ? ({ name, type: name === 'hit-roll' ? 'hit-roll' : name === 'hit-stick' ? 'hit-stick' : 'take-out', x: target.x, y: target.y, extra })
    : draw(`${name}-fallback`, lane, TEE_Y + 0.15);
  // Eight tactical weight lanes, each explored at four aim offsets and both handles.
  return [
    draw('draw-button'),
    draw('draw-bite-left', CENTER_X - 0.30, TEE_Y + 0.04),
    draw('draw-bite-right', CENTER_X + 0.30, TEE_Y + 0.04),
    guard('guard-high', lane, TEE_Y + 5.45),
    guard('guard-mid', lane, TEE_Y + 3.65),
    hit('hit-stick', enemyShot, 0.12),
    hit('take-out', enemyShot, 1.05),
    hit('hit-roll', enemyShot, 1.85),
  ];
}

function launchFor(plan, xOffset, weightOffset, handle) {
  let targetX = Math.max(CONFIG.stone.radius, Math.min(CONFIG.sheet.width - CONFIG.stone.radius, plan.x + xOffset));
  const targetY = Math.max(TEE_Y - CONFIG.lines.backBehindTee + CONFIG.stone.radius,
    Math.min(TEE_Y + CONFIG.lines.hogAheadOfTee - CONFIG.stone.radius, plan.y));
  const spinSign = handle === 'CW' ? 1 : -1;
  const dy = targetY - HACK.y;
  const roughDistance = Math.hypot(targetX - HACK.x, dy) + plan.extra + weightOffset;
  // Counter-aim for deterministic lateral curl, matching the player's default aim compensation.
  targetX -= spinSign * CONFIG.stone.curlAcceleration * roughDistance / (2 * CONFIG.stone.friction);
  const dx = targetX - HACK.x;
  const lineDistance = Math.hypot(dx, dy);
  const distance = Math.max(0.5, lineDistance + plan.extra + weightOffset);
  const speed = Math.sqrt(2 * CONFIG.stone.friction * distance);
  return {
    x: HACK.x, y: HACK.y,
    vx: speed * dx / Math.max(lineDistance, 1e-9),
    vy: speed * dy / Math.max(lineDistance, 1e-9),
    spin: handle,
  };
}

function makeCandidate(plan, planIndex, aimIndex, handleIndex, stones, team, seed) {
  const launch = launchFor(plan, OFFSETS[aimIndex], WEIGHT_OFFSETS[(planIndex + aimIndex) % WEIGHT_OFFSETS.length], handleIndex ? 'CCW' : 'CW');
  const stone = new StonePhysics({ ...launch, color: team, id: `ai-candidate-${seed}-${planIndex}-${aimIndex}-${handleIndex}` });
  return {
    ...launch,
    type: plan.type,
    name: plan.name,
    aimOffset: OFFSETS[aimIndex],
    weightIndex: (planIndex + aimIndex) % WEIGHT_OFFSETS.length,
    handle: handleIndex ? 'CCW' : 'CW',
    sweep: plan.type === 'take-out' || plan.type === 'hit-roll',
    stone,
    stones,
  };
}

/** Build 64 deterministic candidates: 8 tactical weights × 4 aim offsets × 2 handles. */
export function generateCandidates(stones, team = 'yellow', seed = 1) {
  const plans = plansFor(stones, team);
  const candidates = [];
  for (let planIndex = 0; planIndex < plans.length; planIndex += 1) {
    for (let aimIndex = 0; aimIndex < OFFSETS.length; aimIndex += 1) {
      for (let handleIndex = 0; handleIndex < 2; handleIndex += 1) {
        candidates.push(makeCandidate(plans[planIndex], planIndex, aimIndex, handleIndex, stones, team, seed));
      }
    }
  }
  return candidates;
}

function simulate(stones, candidate) {
  const clone = stones.map(cloneStone);
  const delivered = cloneStone(candidate.stone);
  clone.push(delivered);
  for (let step = 0; step < MAX_SIM_STEPS; step += 1) {
    if (clone.every((stone) => !stone.moving || stone.out)) break;
    // The same deterministic Fase 2 integration and collision resolution, at a coarser 60 Hz.
    StonePhysics.stepAll(clone, SIM_DT);
  }
  // Never let an unfinished edge-case candidate poison evaluation or the live game.
  for (const stone of clone) {
    if (stone.moving) {
      stone.vx = 0; stone.vy = 0; stone.moving = false; stone.stopped = true;
    }
  }
  return clone;
}

function positionValue(stones, team) {
  const own = stones.filter((stone) => stone.color === team && !stone.out);
  const theirs = stones.filter((stone) => stone.color !== team && !stone.out);
  const ownDistances = own.map(distanceToButton).sort((a, b) => a - b);
  const enemyDistances = theirs.map(distanceToButton).sort((a, b) => a - b);
  const nearestOwn = ownDistances[0] ?? Infinity;
  const nearestEnemy = enemyDistances[0] ?? Infinity;
  let value = 0;
  // Smooth scoring pressure; direct take-outs gain value by worsening the opponent's best rock.
  if (Number.isFinite(nearestOwn)) value += 5.8 / (0.34 + nearestOwn);
  if (Number.isFinite(nearestEnemy)) value -= 6.7 / (0.34 + nearestEnemy);
  for (let i = 1; i < Math.min(ownDistances.length, 4); i += 1) {
    if (ownDistances[i] < CONFIG.house.radius12Foot + CONFIG.stone.radius) value += 0.65 / (0.5 + ownDistances[i]);
  }
  // Guards just outside the house shield the button and are worth more when on the center lane.
  for (const stone of own) {
    const fromTee = stone.y - TEE_Y;
    const radial = Math.hypot(stone.x - CENTER_X, fromTee);
    if (fromTee > CONFIG.house.radius12Foot && fromTee < CONFIG.lines.hogAheadOfTee - 0.2 && radial >= CONFIG.house.radius12Foot + stone.radius) {
      const lane = Math.abs(stone.x - CENTER_X);
      value += 0.8 * Math.exp(-lane * lane / 0.65) * Math.exp(-Math.abs(fromTee - 4.7) / 4.0);
    }
  }
  // Penalize a valuable exposed shot rock: no same-team blocker on the hack-to-button line.
  for (const stone of own) {
    const d = distanceToButton(stone);
    if (d > CONFIG.house.radius12Foot + 0.45) continue;
    const blockers = own.some((other) => other !== stone && other.y > stone.y && other.y < HACK.y - 1 && Math.abs(other.x - stone.x) < 0.34);
    if (!blockers && Number.isFinite(nearestEnemy)) value -= 0.42 / (0.45 + d);
  }
  return { value, nearestOwn, nearestEnemy };
}

function endgameAdjustment(position, context, team) {
  const match = context.match;
  if (!match || match.shotsInEnd < 15) return 0;
  const other = team === 'red' ? 'yellow' : 'red';
  const lead = (match.scores?.[team] ?? 0) - (match.scores?.[other] ?? 0);
  const hammer = match.hammer === team;
  const lastShotEdge = position.nearestOwn < position.nearestEnemy ? 1 : -1;
  if (lead < 0) return hammer ? 1.05 * lastShotEdge : 0.62 * lastShotEdge;
  if (lead > 0) return hammer ? 0.42 * (position.nearestOwn < position.nearestEnemy ? 1 : -0.35) : 0.25 * (position.nearestOwn < position.nearestEnemy ? 1 : -0.6);
  return (hammer ? 0.35 : 0.12) * lastShotEdge;
}

/** Score a candidate's cloned settled position. */
export function evaluatePosition(stones, team, context = {}) {
  const position = positionValue(stones, team);
  const score = position.value + endgameAdjustment(position, context, team);
  return { score, ...position };
}

/** Run 64 cloned-physics candidates; returns a ready-to-deliver shot in under one second. */
export function chooseShot(stones, { team = 'yellow', match = null, seed = 1 } = {}) {
  const started = globalThis.performance?.now?.() ?? Date.now();
  let candidates;
  try { candidates = generateCandidates(stones, team, seed); } catch { candidates = []; }
  let best = null;
  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index];
    try {
      const outcome = simulate(stones, candidate);
      const evaluation = evaluatePosition(outcome, team, { match });
      const initialEnemy = nearestEnemy(stones, team);
      const initialShotRock = stones.some((stone) => stone.color !== team && !stone.out && isInHouse(stone));
      const resultEnemy = nearestEnemy(outcome, team);
      const enemyDisplacement = initialEnemy && resultEnemy
        ? distanceToButton(resultEnemy) - distanceToButton(initialEnemy)
        : initialEnemy && !resultEnemy ? 2.0 : 0;
      const tacticalTakeout = candidate.type === 'take-out' && initialShotRock
        ? Math.max(0, Math.min(1.4, 0.75 + enemyDisplacement * 0.65))
        : 0;
      const noise = (seededUnit((seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0) - 0.5) * 0.025;
      const score = evaluation.score + tacticalTakeout + noise;
      if (!best || score > best.score) best = { candidate, score, evaluation };
    } catch {
      // An individual pathological clone is skipped; the safe draw below is always available.
    }
  }
  if (!best) {
    const fallback = launchFor({ name: 'fallback-draw', type: 'draw', x: CENTER_X, y: TEE_Y, extra: 0 }, 0, 0, 'CW');
    best = { candidate: { ...fallback, name: 'fallback-draw', type: 'draw', handle: 'CW', sweep: false }, score: -Infinity, evaluation: null };
  }
  const ended = globalThis.performance?.now?.() ?? Date.now();
  return {
    x: best.candidate.x, y: best.candidate.y, vx: best.candidate.vx, vy: best.candidate.vy,
    spin: best.candidate.spin, handle: best.candidate.handle, type: best.candidate.type,
    name: best.candidate.name, sweep: best.candidate.sweep,
    score: best.score, evaluation: best.evaluation,
    candidateCount: candidates.length,
    decisionMs: ended - started,
  };
}

/** Small deterministic seed utility for callers that want a reproducible sequence per match state. */
export function aiSeed(end, shotsInEnd, stoneCount) {
  return (Math.imul(end >>> 0, 0x45d9f3b) ^ Math.imul(shotsInEnd + 1, 0x119de1f3) ^ Math.imul(stoneCount + 7, 0x3449)) >>> 0;
}
