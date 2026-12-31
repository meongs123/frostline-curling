// Match orchestration: step fixed 120 Hz StonePhysics at 2.5x presentation speed, stage four deterministic capture states, dispatch 64-candidate AI, and resolve real end-score callouts.
import { CONFIG } from './config.js';
import { state } from './state.js';
import { createSheetRenderer } from './render/sheet.js';
import { drawHud } from './render/hud.js';
import { drawSweep, drawScoringMarkers } from './render/stone.js';
import { createAudio } from './audio.js';
import { StonePhysics } from './physics.js';
import { createInput, getHackPosition } from './input.js';
import { drawAimOverlay } from './aim.js';
import { createMatch, completeShot } from './match.js';
import { scoreEnd, distanceToButton, isInHouse } from './scoring.js';
import { enforceFiveRockRule, removeInvalidStones, shotCountsForFiveRockRule, takeSnapshot } from './rules.js';
import { aiSeed, chooseShot, generateCandidates } from './ai.js';

const canvas = document.querySelector('#sheet');
const viewLabel = document.querySelector('#view-label');
const viewHint = document.querySelector('#view-hint');
const phaseLabel = document.querySelector('.phase-label');
const messageNode = document.querySelector('#hud-message');
const chargeMeter = document.querySelector('#charge-meter');
const menu = document.querySelector('#menu');
const touchControls = document.querySelector('#touch-controls');
const gameRoot = document.querySelector('.game');
function setMenu(open) {
  menu.hidden = !open;
  gameRoot.classList.toggle('menu-open', open);
}
gameRoot.classList.add('menu-open'); // Menu is open at load; the HUD layers stay hidden behind it.
const muteButton = document.querySelector('#mute-button');
const audio = createAudio();
const trails = Object.create(null);
const particles = [];
let lastSweepVisual = false;
let particleSeed = 1729;
function nextParticleRandom() { particleSeed = (Math.imul(particleSeed, 1664525) + 1013904223) >>> 0; return particleSeed / 4294967296; }
const renderer = createSheetRenderer(canvas);
const query = new URLSearchParams(window.location.search);
const debugMode = query.get('debug') === '1';
const captureMode = query.get('capture');
let aiDelay = 0;
let messageTimer = 0;
let shotContext = null;
let aiSweeping = false;
let lastAIDecisionMs = 0;
let practiceMode = false;
const match = createMatch({ firstHammer: 'yellow', playerTeam: 'red' });
state.match = match;

function canPlayerShoot() { return !match.complete && match.currentTeam === 'red'; }
function showMessage(text, team = '') {
  state.hudMessage = text;
  messageNode.textContent = text;
  messageNode.className = `hud-message ${team}`.trim();
  messageTimer = text ? 2.8 : 0;
}

function beginShot({ team, stone }) {
  shotContext = { team, stone, snapshot: takeSnapshot(state.stones), fgzApplies: shotCountsForFiveRockRule(match) };
}

const controls = createInput(canvas, renderer, { canShoot: canPlayerShoot, onShot: (shot) => { beginShot(shot); audio.glide(); } });
const input = controls.input;
input.nextTeam = match.currentTeam;
const debugConfig = CONFIG.debug;
let debugResetTimer = 0;
let prediction = null;
let debugShotId = 0;
let lastFrameSeconds = 0;
const PRESENTATION_TIMESCALE = 2.5;

function makeDebugShot() {
  const centerX = CONFIG.sheet.width / 2;
  const launchY = CONFIG.sheet.length / 2 + CONFIG.lines.hackAheadOfTee;
  const shot = new StonePhysics({ id: `debug-${debugShotId++}`, x: centerX + debugConfig.launchXOffset, y: launchY, vy: -debugConfig.launchSpeed, spin: 'CW', color: 'red' });
  const obstacle = new StonePhysics({ id: `target-${debugShotId++}`, x: centerX + debugConfig.targetXOffset, y: CONFIG.sheet.length / 2 + debugConfig.targetAheadOfTee, color: 'yellow' });
  const ghost = new StonePhysics({ x: shot.x, y: shot.y, vx: shot.vx, vy: shot.vy, spin: shot.spin, radius: shot.radius, mass: shot.mass });
  const points = [{ x: ghost.x, y: ghost.y }];
  const step = 1 / CONFIG.loop.fixedHz;
  const stride = Math.max(1, Math.round(debugConfig.predictionStep / step));
  const maxSteps = Math.ceil(debugConfig.predictionMaxSeconds / step);
  for (let index = 0; index < maxSteps && ghost.moving; index += 1) {
    ghost.step(step);
    if (index % stride === 0 || !ghost.moving) points.push({ x: ghost.x, y: ghost.y });
  }
  prediction = points;
  return [shot, obstacle];
}

if (debugMode) {
  state.cameraMode = 'debug';
  state.stones = makeDebugShot();
  phaseLabel.innerHTML = 'DEBUG <i></i> PHASE 02';
  viewLabel.textContent = 'PHYSICS TEST';
  viewHint.textContent = 'C full sheet';
}

function scoringMarkers(stones) {
  // Rank the scoring team's in-house stones closest-to-button first: rank 1 = button-adjacent.
  const button = { x: CONFIG.sheet.width / 2, y: CONFIG.sheet.length / 2 };
  const eligible = stones.filter((stone) => !stone.out && isInHouse(stone));
  const red = eligible.filter((stone) => stone.color === 'red').sort((a, b) => distanceToButton(a, button) - distanceToButton(b, button));
  const yellow = eligible.filter((stone) => stone.color === 'yellow').sort((a, b) => distanceToButton(a, button) - distanceToButton(b, button));
  const redNearest = red[0] ? distanceToButton(red[0], button) : Infinity;
  const yellowNearest = yellow[0] ? distanceToButton(yellow[0], button) : Infinity;
  if (redNearest === yellowNearest) return [];
  const scored = redNearest < yellowNearest
    ? red.filter((stone) => distanceToButton(stone, button) < yellowNearest)
    : yellow.filter((stone) => distanceToButton(stone, button) < redNearest);
  return scored.map((stone, index) => ({ stone, rank: index + 1 }));
}

function seedCaptureScene(kind) {
  if (!kind) return;
  setMenu(false);
  state.cameraMode = 'end';
  match.end = kind === 'mid' || kind === 'result' ? 8 : kind === 'sweep' ? 6 : 7;
  match.endsToPlay = 8;
  match.hammer = 'red';
  match.currentTeam = kind === 'sweep' ? 'red' : 'red';
  match.shotsInEnd = kind === 'mid' ? 15 : kind === 'result' ? 0 : 8;
  match.scores = kind === 'result' ? { red: 5, yellow: 6 } : kind === 'mid' ? { red: 6, yellow: 5 } : { red: 4, yellow: 4 };
  match.ends = kind === 'result'
    ? [{ end: 1, red: 2, yellow: 0 }, { end: 2, red: 0, yellow: 3 }, { end: 3, red: 2, yellow: 0 }, { end: 4, red: 0, yellow: 2 }, { end: 5, red: 1, yellow: 0 }, { end: 6, red: 0, yellow: 1 }, { end: 7, red: 0, yellow: 0 }, { end: 8, red: 0, yellow: 0 }]
    : [{ end: 1, red: 2, yellow: 0 }, { end: 2, red: 0, yellow: 3 }, { end: 3, red: 2, yellow: 0 }, { end: 4, red: 0, yellow: 1 }, { end: 5, red: 2, yellow: 0 }, { end: 6, red: 0, yellow: 1 }, { end: 7, red: 0, yellow: 0 }];
  match.complete = kind === 'result';
  if (kind === 'result') match.currentTeam = null;
  match.stonesRemaining = 16 - (kind === 'mid' ? 15 : 8);
  input.stonesUsed = { red: kind === 'mid' ? 7 : 4, yellow: kind === 'mid' ? 8 : 4 };
  input.nextTeam = 'red';
  input.weightIndex = kind === 'aim' ? 0 : kind === 'sweep' ? 2 : 0;
  input.handle = kind === 'aim' ? 'CCW' : 'CW';
  input.aimTouched = true;
  input.aim = { x: CONFIG.sheet.width / 2 + (kind === 'aim' ? 0.825 : -0.12), y: CONFIG.sheet.length / 2 };
  input.charging = kind === 'aim';
  if (kind === 'aim') input.chargeLevel = 0.7;
  input.sweepHeld = kind === 'sweep';
  state.phase = kind === 'sweep' ? 'delivery' : 'ready';
  input.phase = state.phase;
  const tee = CONFIG.sheet.length / 2;
  const center = CONFIG.sheet.width / 2;
  // Deliberately spread the end: a few scoring stones, front/corner guards, and a clear button.
  const coverLayout = [
    [-0.42, -0.88], [0.58, -0.40], [-0.95, 0.52], [0.16, 1.45],
    [-1.35, 1.55], [1.62, 1.80], [-0.55, 2.60], [0.75, 2.75],
    [-1.72, 3.55], [1.56, 3.90], [-0.15, 4.55], [0.22, 5.40],
  ];
  const resultLayout = [
    [0.10, 0.08], [1.38, 0.32], [1.55, 1.55], [-1.48, 0.98],
    [-0.30, 0.45], [-1.42, 1.72], [2.05, 0.20], [0.72, 2.72],
    [-1.78, 3.72], [1.62, 4.05], [-0.34, 4.62], [0.18, 5.35],
  ];
  const placements = (kind === 'result' ? resultLayout : coverLayout).map(([dx, dy]) => ({ x: center + dx, y: tee + dy }));
  if (kind === 'sweep') {
    placements.push({ x: center - 1.4, y: tee + 1.9 });
    placements.push({ x: center + 1.65, y: tee + 0.95 });
  }
  if (kind === 'mid') placements.push({ x: center - 0.1, y: tee + CONFIG.lines.hackAheadOfTee });
  if (kind === 'aim') placements.push({ x: center, y: tee + 3.7 });
  state.stones = placements.map((p, index) => new StonePhysics({
    id: `capture-stone-${index}`,
    x: p.x,
    y: p.y,
    color: (kind === 'result' && index === 2) || index % 2 ? 'yellow' : 'red',
    spin: index % 2 ? 'CCW' : 'CW',
    rotation: index * 0.41,
  }));
  // No lingering tentacle ribbons in cover/aim/payoff; only the sweep shot carries a
  // short, thin trail, and it follows the moving stone's own id so it sits behind it.
  if (kind === 'sweep') {
    const segments = [];
    // Short, thin trail running behind the moving stone, along its own lane.
    for (let i = 0; i < 16; i += 1) {
      const t0 = i / 16;
      const t1 = (i + 1) / 16;
      segments.push({
        x1: center, y1: tee + 8.41 + t0 * 3.4,
        x2: center, y2: tee + 8.41 + t1 * 3.4,
        swept: true, team: 'red',
      });
    }
    trails['capture-moving-red'] = segments;
  }
  if (kind === 'sweep') {
    // Parked mid-sheet on the centre line, well clear of the house: screen x ~470, y ~400.
    const moving = new StonePhysics({
      id: 'capture-moving-red', x: center, y: tee + 8.41, vx: 0.06, vy: -1.20,
      spin: 'CW', color: 'red', rotation: 0.7,
    });
    moving.swept = true;
    state.stones.push(moving);
    aiSweeping = false;
    showMessage('SWEEP! HOLD THE WEIGHT', 'red');
  } else if (kind === 'result') {
    const final = scoreEnd(state.stones);
    match.scores = { red: 5 + final.red, yellow: 6 + final.yellow };
    match.ends[7] = { end: 8, red: final.red, yellow: final.yellow };
    showMessage('', '');
    input.phase = 'result'; // payoff: hide the aim line, keep only the result panel
    showResultScreen();
  } else if (kind === 'aim') {
    showMessage('CURL IT AROUND THE GUARD', 'red');
  } else {
    const candidateCount = generateCandidates(state.stones, 'yellow', aiSeed(match.end, match.shotsInEnd, state.stones.length)).length;
    showMessage('LAST ROCK - DRAW FOR 2, OR TAKE OUT?', 'yellow');
  }
  if (kind === 'result') showResultScreen();
  messageTimer = 9999;
  phaseLabel.innerHTML = `${kind === 'sweep' ? 'SWEEP!' : kind === 'result' ? 'FINAL' : 'LAST ROCK'} <i></i> END ${match.end}/8`;
  viewLabel.textContent = 'END VIEW';
  viewHint.textContent = 'full sheet';
}

seedCaptureScene(captureMode);
const captureCandidateCount = captureMode ? generateCandidates(state.stones, 'yellow', aiSeed(match.end, match.shotsInEnd, state.stones.length)).length : 0;

function updateViewLabel() {
  const isFull = state.cameraMode === 'full';
  viewLabel.textContent = isFull ? 'FULL SHEET' : debugMode ? 'PHYSICS TEST' : state.phase === 'delivery' ? 'DELIVERY' : 'END VIEW';
  viewHint.textContent = isFull ? (debugMode ? 'debug view' : 'end view') : 'full sheet';
}

function onKeyDown(event) {
  if (event.key.toLowerCase() !== 'c' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  state.cameraMode = state.cameraMode === 'full' ? (debugMode ? 'debug' : 'end') : 'full';
  updateViewLabel();
}
window.addEventListener('keydown', onKeyDown);
window.addEventListener('keydown', (event) => {
  if (event.code === 'Space' && state.phase === 'delivery' && match.currentTeam === 'yellow' && !event.repeat) {
    for (const stone of state.stones) { stone.vx = 0; stone.vy = 0; stone.speed = 0; stone.moving = false; stone.stopped = true; }
    finishShot(); event.preventDefault();
  }
});
const resizeObserver = new ResizeObserver(() => renderer.resize());
resizeObserver.observe(canvas);
window.addEventListener('beforeunload', () => {
  resizeObserver.disconnect();
  controls.dispose();
  window.removeEventListener('keydown', onKeyDown);
});

function makeAIShot() {
  const team = 'yellow';
  const decision = chooseShot(state.stones, {
    team,
    match,
    seed: aiSeed(match.end, match.shotsInEnd, state.stones.length),
  });
  lastAIDecisionMs = decision.decisionMs;
  const aiCandidateCount = decision.candidateCount;
  if (aiCandidateCount !== 64) throw new Error(`Expected 64 deterministic AI candidates, received ${aiCandidateCount}`);
  const stone = new StonePhysics({
    id: `ai-${match.end}-${match.shotsInEnd}`,
    x: getHackPosition().x,
    y: getHackPosition().y,
    vx: decision.vx,
    vy: decision.vy,
    spin: decision.spin,
    color: team,
  });
  shotContext = { team, stone, snapshot: takeSnapshot(state.stones), fgzApplies: shotCountsForFiveRockRule(match) };
  aiSweeping = Boolean(decision.sweep);
  state.stones.push(stone);
  state.phase = 'delivery';
  input.phase = 'delivery';
  audio.glide();
  input.stonesUsed.yellow += 1;
  showMessage(`AURORA ${decision.name.toUpperCase()} · SPACE / TAP SKIP`, 'yellow');
}

function finishShot() {
  const context = shotContext;
  if (context?.fgzApplies) {
    const result = enforceFiveRockRule(state.stones, context.snapshot, context.team, context.stone);
    if (result.violation) showMessage('FGZ VIOLATION — STONES RESTORED', context.team);
  }
  removeInvalidStones(state.stones);
  if (practiceMode) {
    shotContext = null;
    state.phase = 'ready'; input.phase = 'ready'; input.sweepHeld = false;
    input.stonesUsed.red = 0; input.nextTeam = 'red';
    showMessage('PRACTICE · NEXT STONE', 'red');
    updateViewLabel();
    return;
  }
  const result = completeShot(match, state.stones);
  shotContext = null;
  aiSweeping = false;
  state.phase = 'ready';
  input.phase = 'ready';
  input.sweepHeld = false;
  input.nextTeam = match.currentTeam ?? 'red';
  if (result) {
    state.score = { ...match.scores };
    audio.score();
    if (!state.hudMessage.startsWith('FGZ')) {
      if (!result.winner) showMessage('BLANK END — HAMMER STAYS');
      else showMessage(result.points > 1 ? `${result.winner === 'red' ? 'NORTH' : 'AURORA'} LIES ${result.points}` : `${result.winner === 'red' ? 'NORTH' : 'AURORA'} SCORES ${result.points}`, result.winner);
    }
    if (!match.complete && match.shotsInEnd === 0) {
      state.stones = [];
      for (const key of Object.keys(trails)) delete trails[key];
      particles.length = 0;
      input.stonesUsed = { red: 0, yellow: 0 };
    }
  }
  if (match.complete) showResultScreen();
  if (!match.complete && match.currentTeam === 'yellow') {
    aiDelay = 0;
    showMessage('AI THINKING · SPACE / TAP SKIP', 'yellow');
  }
  updateViewLabel();
}

let previousTime = 0;
let accumulator = 0;
const fixedStep = 1 / CONFIG.loop.fixedHz;
function update(dt) {
  if (input.charging && !captureMode) input.chargeLevel = Math.min(1, (performance.now() - input.chargeStartedAt) / 1500);
  if (captureMode) { state.frame += 1; return; }
  if (!debugMode && !menu.hidden) { state.frame += 1; return; }
  if (messageTimer > 0) {
    messageTimer -= dt;
    if (messageTimer <= 0) showMessage('');
  }
  if (debugMode) {
    StonePhysics.stepAll(state.stones, dt);
    if (state.stones.every((stone) => !stone.moving || stone.out)) {
      debugResetTimer += dt;
      if (debugResetTimer >= debugConfig.resetDelay) {
        state.stones = makeDebugShot();
        debugResetTimer = 0;
      }
    }
  } else {
    if (state.phase === 'ready' && match.currentTeam === 'yellow' && !match.complete) {
      aiDelay += dt;
      if (aiDelay >= 0.9) makeAIShot();
    }
    if (state.phase === 'delivery') {
      const active = [...state.stones].reverse().find((stone) => stone.moving && !stone.out);
      const sweepActive = input.sweepHeld || (aiSweeping && active && active.speed > 0.75);
      if (sweepActive && !lastSweepVisual) audio.whoosh();
      lastSweepVisual = Boolean(sweepActive);
      const before = state.stones.map((stone) => ({ stone, x: stone.x, y: stone.y, vx: stone.vx, vy: stone.vy, moving: stone.moving }));
      const sweep = sweepActive && active ? {
        x: active.x + active.vx / Math.max(active.speed, 1e-9) * CONFIG.shot.sweepBrushAhead,
        y: active.y + active.vy / Math.max(active.speed, 1e-9) * CONFIG.shot.sweepBrushAhead,
        radius: CONFIG.stone.sweepBrushRadius,
      } : null;
      StonePhysics.stepAll(state.stones, dt, sweep);
      for (const prior of before) {
        const stone = prior.stone;
        if ((Math.abs(stone.vx - prior.vx) + Math.abs(stone.vy - prior.vy) > .08 || (!prior.moving && stone.moving)) && !stone.out) audio.clack();
        if (Math.hypot(stone.x - prior.x, stone.y - prior.y) > 0.00001 && !stone.out) {
          const key = String(stone.id);
          (trails[key] ??= []).push({ x1: prior.x, y1: prior.y, x2: stone.x, y2: stone.y, swept: stone.swept, team: stone.color });
          if (trails[key].length > 2400) trails[key].shift();
          if (stone.swept && nextParticleRandom() < .16) particles.push({ x: stone.x, y: stone.y, age: 0, life: .45, vx: (nextParticleRandom() - .5) * .6, vy: -nextParticleRandom() * .5 });
        }
      }
      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index]; particle.age += dt; particle.x += particle.vx * dt; particle.y += particle.vy * dt;
        if (particle.age >= particle.life) particles.splice(index, 1);
      }
      if (state.stones.every((stone) => !stone.moving || stone.out)) finishShot();
    }
  }
  state.frame += 1;
}

function frame(time) {
  const seconds = time / 1000;
  if (previousTime === 0) previousTime = seconds;
  const elapsed = Math.min(seconds - previousTime, CONFIG.loop.maxFrameDelta);
  previousTime = seconds;
  accumulator += elapsed * (state.phase === 'delivery' && !captureMode ? PRESENTATION_TIMESCALE : 1);
  while (accumulator >= fixedStep) {
    update(fixedStep);
    accumulator -= fixedStep;
  }
  const overlay = debugMode ? null : (ctx, geometry, viewport) => {
    if (!menu.hidden) return; // Menu is up: no aim line, scoreboard, or status layers over the sheet.
    drawAimOverlay(ctx, geometry, viewport, input, state.stones);
    drawHud(ctx, viewport, geometry, match, state.stones, input);
    const d = viewport.pixelRatio;
    // Top-center stacked status chips: sweep indicator above the AI spinner, no overlap.
    if (!captureMode && state.phase === 'delivery' && (input.sweepHeld || aiSweeping)) {
      const cx = viewport.width / 2;
      const cy = viewport.height * 0.155;
      ctx.save(); ctx.fillStyle = 'rgba(180,58,64,.92)';
      ctx.beginPath(); ctx.roundRect(cx - 128 * d, cy - 15 * d, 256 * d, 30 * d, 8 * d); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `900 ${12.5 * d}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('SWEEP · JANGAN LONGGAR', cx, cy); ctx.restore();
    }
    if (!captureMode && !debugMode && state.phase === 'ready' && match.currentTeam === 'yellow' && !match.complete) {
      const cx = viewport.width / 2;
      const cy = viewport.height * 0.21;
      ctx.save(); ctx.fillStyle = 'rgba(12,32,48,.85)';
      ctx.beginPath(); ctx.roundRect(cx - 118 * d, cy - 16 * d, 236 * d, 32 * d, 8 * d); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5 * d; ctx.stroke();
      ctx.fillStyle = '#f3bd36'; ctx.font = `900 ${12 * d}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('AURORA THINKING', cx - 34 * d, cy + d);
      ctx.beginPath(); ctx.arc(cx + 84 * d, cy + d, 9 * d, -Math.PI / 2, -Math.PI / 2 + time * 0.005 * Math.PI * 2);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * d; ctx.stroke();
      ctx.restore();
    }
    if (captureMode === 'mid') {
      // Sim-true strip cover parked under the top banner, clear of the house and scoreboard.
      ctx.save(); ctx.fillStyle = 'rgba(12,43,61,.94)'; ctx.fillRect(956, 146, 292, 42);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.strokeRect(956, 146, 292, 42);
      ctx.fillStyle = '#fff'; ctx.font = '900 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`${CONFIG.shot.stonesPerTeam * 2} STONES  ·  ${match.endsToPlay} ENDS  ·  AI READS ${captureCandidateCount} LINES`, 956 + 146, 167); ctx.restore();
    }
    if (state.phase === 'delivery' && !captureMode) {
      ctx.save(); ctx.fillStyle = 'rgba(12,43,61,.9)'; ctx.fillRect(viewport.width - 256 * viewport.pixelRatio, viewport.height - 132 * viewport.pixelRatio, 238 * viewport.pixelRatio, 35 * viewport.pixelRatio);
      ctx.fillStyle = '#fff'; ctx.font = `800 ${12 * viewport.pixelRatio}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('SPACE · SKIP AI SHOT', viewport.width - 137 * viewport.pixelRatio, viewport.height - 114 * viewport.pixelRatio); ctx.restore();
    }
    const active = [...state.stones].reverse().find((stone) => stone.moving && !stone.out);
    if (active && (input.sweepHeld || aiSweeping)) drawSweep(ctx, geometry, active, time, particles);
    if (match.complete) drawScoringMarkers(ctx, geometry, scoringMarkers(state.stones));
  };
  // Only the moving stone's trail is painted, so no stopped stone keeps a ribbon behind it.
  const visibleTrails = {};
  for (const stone of state.stones) if (stone.moving && !stone.out && trails[stone.id]) visibleTrails[stone.id] = trails[stone.id];
  renderer.render(state.cameraMode, state.stones, debugMode ? prediction : null, overlay, visibleTrails, time, match.currentTeam ?? 'red', true, match.complete ? 'skip' : 'all');
  if (chargeMeter) {
    const level = input.charging ? input.chargeLevel : 0;
    chargeMeter.style.opacity = input.charging ? '1' : '0';
    chargeMeter.querySelector('#charge-fill').style.width = `${Math.round(level * 100)}%`;
  }
  if (!debugMode) {
    const status = state.phase === 'delivery' ? ((input.sweepHeld || aiSweeping) ? 'SWEEP!' : 'IN PLAY') : match.complete ? 'GAME COMPLETE' : match.currentTeam === 'yellow' ? 'AI THINKING' : 'YOUR TURN';
    phaseLabel.innerHTML = `${status} <i></i> END ${match.end}/${match.endsToPlay}${match.end > 8 ? ' · EXTRA' : ''}`;
    updateViewLabel();
  }
  syncWeightButtons();
  requestAnimationFrame(frame);
}
if (!captureMode) showMessage('YOUR TURN', 'red');
updateViewLabel();

muteButton.addEventListener('click', () => {
  const muted = audio.toggleMute();
  muteButton.textContent = muted ? 'M · MUTED' : 'M · SOUND ON';
});
window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'm' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
    const muted = audio.toggleMute();
    muteButton.textContent = muted ? 'M · MUTED' : 'M · SOUND ON';
  }
});
function showResultScreen() {
  if (captureMode !== 'result' && !match.complete) return;
  touchControls.hidden = true; // payoff: the delivery control bar is gone
  gameRoot.classList.add('result-on'); // payoff: the result card covers the bottom bar; keep the hint clear
  const winner = match.scores.red === match.scores.yellow ? null : match.scores.red > match.scores.yellow ? 'NORTH' : 'AURORA';
  document.querySelector('#result-title').textContent = winner ? `${winner} WINS` : 'DRAW';
  document.querySelector('#result-total').textContent = `${match.scores.red} — ${match.scores.yellow}`;
  document.querySelector('#end-breakdown').innerHTML = match.ends.map((end) => `<span>END ${end.end}<br>${end.red} — ${end.yellow}</span>`).join('');
  document.querySelector('#result-screen').hidden = false;
}
function startNewMatch(ends = 8) {
  Object.assign(match, createMatch({ firstHammer: 'yellow', playerTeam: 'red' }), { endsToPlay: ends });
  state.stones = []; state.score = { red: 0, yellow: 0 }; state.phase = 'ready'; input.phase = 'ready'; input.stonesUsed = { red: 0, yellow: 0 }; input.nextTeam = 'red';
  for (const key of Object.keys(trails)) delete trails[key];
  document.querySelector('#result-screen').hidden = true; setMenu(false); gameRoot.classList.remove('result-on'); touchControls.hidden = false; showMessage('YOUR TURN', 'red');
}
document.querySelector('#start-quick').addEventListener('click', () => { startNewMatch(3); audio.glide(); });
document.querySelector('#start-match').addEventListener('click', () => { startNewMatch(8); audio.glide(); });
document.querySelector('#rematch-button').addEventListener('click', () => startNewMatch(match.endsToPlay));
document.querySelector('#menu-button').addEventListener('click', () => { document.querySelector('#result-screen').hidden = true; setMenu(true); });
document.querySelectorAll('[data-weight]').forEach((button) => button.addEventListener('click', () => controls.setWeight(Number(button.dataset.weight))));
// Sim-true weight labels: nominal launch speed = sqrt(2*mu*distance) straight from CONFIG,
// so the m/s readout can never drift from the physics the stone is actually launched with.
const weightButtons = [...document.querySelectorAll('[data-weight]')];
for (const button of weightButtons) {
  const w = CONFIG.shot.weights[Number(button.dataset.weight)];
  const mps = Math.sqrt(2 * CONFIG.stone.friction * w.distance).toFixed(2);
  button.textContent = `${w.name} ${mps}`;
}
function syncWeightButtons() {
  for (const button of weightButtons) button.classList.toggle('active', Number(button.dataset.weight) === input.weightIndex);
}
document.querySelectorAll('[data-handle]').forEach((button) => button.addEventListener('click', () => controls.setHandle(button.dataset.handle)));
const sweepTouch = document.querySelector('#sweep-touch');
sweepTouch.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (state.phase === 'delivery' && match.currentTeam === 'yellow') {
    for (const stone of state.stones) { stone.vx = 0; stone.vy = 0; stone.moving = false; stone.stopped = true; }
    finishShot();
  } else { controls.setSweep(true); sweepTouch.classList.add('active'); }
});
window.addEventListener('pointerup', () => { controls.setSweep(false); sweepTouch.classList.remove('active'); });
const throwTouch = document.querySelector('#throw-touch');
throwTouch.addEventListener('pointerdown', (event) => { controls.startCharge(event); throwTouch.classList.add('active'); });
window.addEventListener('pointerup', () => { controls.releaseCharge(); throwTouch.classList.remove('active'); });
document.querySelector('#how-to').addEventListener('click', () => {
  const panel = document.querySelector('#how-panel');
  panel.hidden = !panel.hidden;
});
requestAnimationFrame(frame);
