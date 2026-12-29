import { CONFIG } from './config.js';
import { state } from './state.js';
import { createSheetRenderer } from './render/sheet.js';
import { drawHud } from './render/hud.js';
import { drawSweep } from './render/stone.js';
import { createAudio } from './audio.js';
import { StonePhysics } from './physics.js';
import { createInput, getHackPosition } from './input.js';
import { drawAimOverlay } from './aim.js';
import { createMatch, completeShot } from './match.js';
import { enforceFiveRockRule, removeInvalidStones, shotCountsForFiveRockRule, takeSnapshot } from './rules.js';
import { aiSeed, chooseShot } from './ai.js';

const canvas = document.querySelector('#sheet');
const viewLabel = document.querySelector('#view-label');
const viewHint = document.querySelector('#view-hint');
const phaseLabel = document.querySelector('.phase-label');
const messageNode = document.querySelector('#hud-message');
const menu = document.querySelector('#menu');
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

function seedCaptureScene(kind) {
  if (!kind) return;
  menu.hidden = true;
  state.cameraMode = 'end';
  match.end = 3;
  match.endsToPlay = 8;
  match.hammer = 'yellow';
  match.currentTeam = 'red';
  match.shotsInEnd = 8;
  match.scores = kind === 'result' ? { red: 4, yellow: 4 } : { red: 2, yellow: 4 };
  match.ends = [
    { end: 1, red: 2, yellow: 0, winner: 'red', points: 2 },
    { end: 2, red: 0, yellow: 4, winner: 'yellow', points: 4 },
    ...(kind === 'result' ? [{ end: 3, red: 2, yellow: 0, winner: 'red', points: 2 }] : []),
  ];
  match.complete = false;
  input.stonesUsed = { red: 4, yellow: 4 };
  input.nextTeam = 'red';
  input.weightIndex = kind === 'aim' ? 1 : kind === 'sweep' ? 2 : 0;
  input.handle = kind === 'aim' ? 'CCW' : 'CW';
  input.aimTouched = true;
  input.aim = { x: CONFIG.sheet.width / 2 - (kind === 'aim' ? 0.38 : 0.12), y: CONFIG.sheet.length / 2 };
  input.charging = kind === 'aim';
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
    [-0.78, -0.48], [0.25, 0.42], [0.98, -2.18], [-1.48, 0.98],
    [1.43, 1.25], [-0.28, 1.72], [-1.02, 2.58], [0.72, 2.72],
    [-1.78, 3.72], [1.62, 4.05], [-0.34, 4.62], [0.18, 5.35],
  ];
  const placements = (kind === 'result' ? resultLayout : coverLayout).map(([dx, dy]) => ({ x: center + dx, y: tee + dy }));
  state.stones = placements.map((p, index) => new StonePhysics({
    id: `capture-stone-${index}`,
    x: p.x,
    y: p.y,
    color: (kind === 'result' && index === 2) || index % 2 ? 'yellow' : 'red',
    spin: index % 2 ? 'CCW' : 'CW',
    rotation: index * 0.41,
  }));
  const trailSets = [
    { x: center - 0.25, bend: -0.2, team: 'red' },
    { x: center + 0.55, bend: 0.35, team: 'yellow' },
    { x: center - 1.0, bend: 0.15, team: 'red' },
    { x: center + 1.12, bend: -0.25, team: 'yellow' },
  ];
  for (const [index, path] of trailSets.entries()) {
    const segments = [];
    for (let i = 0; i < 42; i += 1) {
      const t0 = i / 42;
      const t1 = (i + 1) / 42;
      const y0 = tee + 5.6 - t0 * 4.65;
      const y1 = tee + 5.6 - t1 * 4.65;
      const curve = (t) => path.x + path.bend * Math.sin(t * Math.PI) + 0.055 * Math.sin(t * 8 + index);
      segments.push({ x1: curve(t0), y1, x2: curve(t1), y2: y1, swept: index % 2 === 0 || kind === 'sweep', team: path.team });
    }
    trails[`capture-trail-${index}`] = segments;
  }
  if (kind === 'sweep') {
    const moving = new StonePhysics({
      id: 'capture-moving-red', x: center - 0.45, y: tee + 4.45, vx: 0.18, vy: -3.15,
      spin: 'CW', color: 'red', rotation: 0.7,
    });
    moving.swept = true;
    state.stones.push(moving);
    aiSweeping = false;
    showMessage('SWEEP LINE · HOLD THE WEIGHT', 'red');
  } else if (kind === 'result') {
    showMessage('NORTH SCORES 2', 'red');
    messageNode.classList.add('result-banner');
  } else if (kind === 'aim') {
    showMessage('YOUR TURN · DRAW WEIGHT', 'red');
  } else {
    showMessage('THE HOUSE IS LIVE', 'yellow');
  }
  messageTimer = 9999;
  phaseLabel.innerHTML = `${kind === 'sweep' ? 'SWEEP!' : 'YOUR TURN'} <i></i> END 3/8`;
  viewLabel.textContent = 'END VIEW';
  viewHint.textContent = 'full sheet';
}

seedCaptureScene(captureMode);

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
  showMessage(`AURORA ${decision.name.toUpperCase()}`, 'yellow');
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
      else showMessage(`${result.winner === 'red' ? 'NORTH' : 'AURORA'} SCORES ${result.points}`, result.winner);
    }
    if (!match.complete && match.shotsInEnd === 0) {
      state.stones = [];
      for (const key of Object.keys(trails)) delete trails[key];
      particles.length = 0;
      input.stonesUsed = { red: 0, yellow: 0 };
    }
  }
  if (!match.complete && match.currentTeam === 'yellow') {
    aiDelay = 0;
    showMessage('AI THINKING', 'yellow');
  }
  updateViewLabel();
}

let previousTime = 0;
let accumulator = 0;
const fixedStep = 1 / CONFIG.loop.fixedHz;
function update(dt) {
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
  accumulator += Math.min(seconds - previousTime, CONFIG.loop.maxFrameDelta);
  previousTime = seconds;
  while (accumulator >= fixedStep) {
    update(fixedStep);
    accumulator -= fixedStep;
  }
  const overlay = debugMode ? null : (ctx, geometry, viewport) => {
    drawAimOverlay(ctx, geometry, viewport, input, state.stones);
    drawHud(ctx, viewport, geometry, match, state.stones);
    const active = [...state.stones].reverse().find((stone) => stone.moving && !stone.out);
    if (active && (input.sweepHeld || aiSweeping)) drawSweep(ctx, geometry, active, time, particles);
  };
  renderer.render(state.cameraMode, state.stones, debugMode ? prediction : null, overlay, trails, time);
  if (!debugMode) {
    const status = state.phase === 'delivery' ? ((input.sweepHeld || aiSweeping) ? 'SWEEP!' : 'IN PLAY') : match.complete ? 'GAME COMPLETE' : match.currentTeam === 'yellow' ? 'AI THINKING' : 'YOUR TURN';
    phaseLabel.innerHTML = `${status} <i></i> END ${match.end}/${match.endsToPlay}${match.end > 8 ? ' · EXTRA' : ''}`;
    updateViewLabel();
  }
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
document.querySelector('#start-match').addEventListener('click', () => { menu.hidden = true; audio.glide(); });
document.querySelector('#start-practice').addEventListener('click', () => { practiceMode = true; menu.hidden = true; showMessage('PRACTICE SHEET', 'red'); });
document.querySelector('#how-to').addEventListener('click', () => {
  const panel = document.querySelector('#how-panel');
  panel.hidden = !panel.hidden;
});
requestAnimationFrame(frame);
