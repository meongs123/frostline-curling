// Player delivery mapping: createInput converts landscape screen aim back to unchanged sheet-world vectors and selects a real distance-based weight before constructing StonePhysics.
import { CONFIG } from './config.js';
import { StonePhysics } from './physics.js';
import { state } from './state.js';

const teeY = CONFIG.sheet.length / 2;
const hack = { x: CONFIG.sheet.width / 2, y: teeY + CONFIG.lines.hackAheadOfTee };

export function launchSpeedForCharge(weight, charge) {
  const level = Math.max(0, Math.min(1, charge));
  return Math.sqrt(2 * CONFIG.stone.friction * weight.distance) * (0.88 + level * 0.24);
}

export function createInput(canvas, renderer, { onShot = () => {}, canShoot = () => true } = {}) {
  const input = {
    aim: { x: hack.x - CONFIG.stone.curlAcceleration * CONFIG.shot.weights[0].distance / (2 * CONFIG.stone.friction), y: teeY },
    aimTouched: false,
    handle: 'CW',
    weightIndex: 0,
    charging: false,
    chargeStartedAt: 0,
    chargeLevel: 0,
    sweepHeld: false,
    stonesUsed: { red: 0, yellow: 0 },
    nextTeam: 'red',
    lastShot: null,
    phase: 'ready',
  };
  const weights = CONFIG.shot.weights;

  function moveAim(event) {
    input.aimTouched = true;
    const world = renderer.screenToWorld(event.clientX, event.clientY);
    input.aim.x = Math.max(CONFIG.stone.radius, Math.min(CONFIG.sheet.width - CONFIG.stone.radius, world.x));
    input.aim.y = Math.max(teeY - CONFIG.lines.backBehindTee, Math.min(hack.y - 0.5, world.y));
  }
  function onPointerMove(event) { moveAim(event); }
  function startCharge(event) {
    if (state.phase !== 'ready' || !canShoot() || input.stonesUsed[input.nextTeam] >= CONFIG.shot.stonesPerTeam) return false;
    input.charging = true; input.chargeStartedAt = performance.now(); input.chargeLevel = 0;
    event?.preventDefault?.(); return true;
  }
  function releaseCharge() {
    if (!input.charging || state.phase !== 'ready') return false;
    input.chargeLevel = Math.min(1, (performance.now() - input.chargeStartedAt) / 1500);
    const weight = weights[input.weightIndex];
    const charge = Math.max(0, Math.min(1, input.chargeLevel));
    input.charging = false;
    const dx = input.aim.x - hack.x;
    const dy = input.aim.y - hack.y;
    const length = Math.hypot(dx, dy) || 1;
    const v0 = launchSpeedForCharge(weight, charge);
    const team = input.nextTeam;
    const stone = new StonePhysics({
      id: `shot-${state.frame}-${team}-${input.stonesUsed[team]}`,
      x: hack.x,
      y: hack.y,
      vx: v0 * dx / length,
      vy: v0 * dy / length,
      spin: input.handle,
      color: team,
    });
    input.lastShot = { weight: weight.name, v0, charge, team };
    onShot({ team, stone });
    input.stonesUsed[team] += 1;
    input.nextTeam = team === 'red' ? 'yellow' : 'red';
    state.stones = [...state.stones, stone];
    state.phase = 'delivery';
    input.phase = 'delivery';
    return true;
  }
  function onPointerDown(event) {
    if (event.button !== 0 || event.target.closest?.('[data-control]')) return;
    if (state.phase !== 'ready' || !canShoot() || input.stonesUsed[input.nextTeam] >= CONFIG.shot.stonesPerTeam) return;
    moveAim(event); startCharge(event);
  }
  function onPointerUp(event) { if (event.button === 0) releaseCharge(); }
  function onKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (state.phase !== 'ready') {
      if (key === ' ' && !event.repeat) { input.sweepHeld = true; event.preventDefault(); }
      return;
    }
    if (key === 'enter' && !event.repeat) { startCharge(event); }
    else if (key === 'q' || key === 'e') {
      input.handle = key === 'q' ? 'CW' : 'CCW';
      if (!input.aimTouched) input.aim.x = hack.x - (input.handle === 'CW' ? 1 : -1) * CONFIG.stone.curlAcceleration * weights[input.weightIndex].distance / (2 * CONFIG.stone.friction);
    } else if (/^[1-4]$/.test(key)) {
      input.weightIndex = Number(key) - 1;
      if (!input.aimTouched) input.aim.x = hack.x - (input.handle === 'CW' ? 1 : -1) * CONFIG.stone.curlAcceleration * weights[input.weightIndex].distance / (2 * CONFIG.stone.friction);
    }
    else if (key === 'arrowleft' || key === 'arrowright') {
      input.aimTouched = true;
      input.aim.x += (key === 'arrowleft' ? -1 : 1) * (event.shiftKey ? CONFIG.shot.fineAimNudge : CONFIG.shot.aimNudge);
      event.preventDefault();
    } else if (key === 'arrowup' || key === 'arrowdown') {
      input.weightIndex = Math.max(0, Math.min(weights.length - 1, input.weightIndex + (key === 'arrowup' ? 1 : -1)));
      event.preventDefault();
    }
  }
  function onKeyUp(event) { if (event.key === ' ') input.sweepHeld = false; if (event.key === 'Enter') releaseCharge(); }
  function onWheel(event) {
    if (state.phase !== 'ready') return;
    input.aimTouched = true;
    input.aim.x += Math.sign(event.deltaY || event.deltaX) * CONFIG.shot.fineAimNudge;
    input.aim.x = Math.max(CONFIG.stone.radius, Math.min(CONFIG.sheet.width - CONFIG.stone.radius, input.aim.x));
    event.preventDefault();
  }
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  return {
    input,
    setWeight(index) { input.weightIndex = Math.max(0, Math.min(weights.length - 1, index)); },
    setHandle(handle) { input.handle = handle === 'CCW' ? 'CCW' : 'CW'; },
    startCharge,
    releaseCharge,
    setSweep(held) { input.sweepHeld = Boolean(held); },
    dispose() {
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('wheel', onWheel);
    },
  };
}

export function getHackPosition() { return { ...hack }; }
export function getSelectedWeight(input) { return CONFIG.shot.weights[input.weightIndex]; }
export function getLaunchVector(input) {
  const dx = input.aim.x - hack.x;
  const dy = input.aim.y - hack.y;
  const length = Math.hypot(dx, dy) || 1;
  const weight = getSelectedWeight(input);
  const speed = Math.sqrt(2 * CONFIG.stone.friction * weight.distance);
  return { x: speed * dx / length, y: speed * dy / length, speed };
}
