// Sweeping model: isStoneSwept tests brush proximity; sweepModifiers changes drag and curl only for the active stone inside the simulated brush footprint.
import { CONFIG } from './config.js';

/** Sweep control: active brush centers are world-space points { x, y }. */
export function isStoneSwept(stone, sweep, radius = CONFIG.stone.sweepBrushRadius) {
  if (!sweep) return false;
  if (sweep === true) return true;
  if (typeof sweep === 'function') return Boolean(sweep(stone));
  if (Array.isArray(sweep)) {
    return sweep.some((brush) => Math.hypot(stone.x - brush.x, stone.y - brush.y) <= radius);
  }
  if (sweep.active === false) return false;
  const x = Number.isFinite(sweep.x) ? sweep.x : stone.x;
  const y = Number.isFinite(sweep.y) ? sweep.y : stone.y;
  const brushRadius = Number.isFinite(sweep.radius) ? sweep.radius : radius;
  return Math.hypot(stone.x - x, stone.y - y) <= brushRadius;
}

export function sweepModifiers(stone, sweep) {
  if (!isStoneSwept(stone, sweep)) return { friction: 1, curl: 1 };
  return {
    friction: CONFIG.stone.sweepFrictionMultiplier,
    curl: CONFIG.stone.sweepCurlMultiplier,
  };
}
