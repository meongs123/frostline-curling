// Deterministic curling physics: StonePhysics.step and stepAll integrate friction, signed curl, swept-ice modifiers, pair collisions, and sheet-boundary removal with fixed-step substeps.
import { CONFIG } from './config.js';
import { sweepModifiers } from './sweep.js';

const EPSILON = 1e-12;

function normalizeSpin(spin) {
  if (spin === -1 || spin === 'CCW' || spin === 'ccw' || spin === 'counterclockwise') return -1;
  if (spin === 1 || spin === 'CW' || spin === 'cw' || spin === 'clockwise') return 1;
  return 0;
}

function speedOf(stone) { return Math.hypot(stone.vx, stone.vy); }

/** Deterministic curling-stone model; world coordinates follow sheet.js (hack has larger y). */
export class StonePhysics {
  constructor(options = {}) {
    const p = options.position ?? options;
    const velocity = options.velocity ?? {};
    this.x = p.x ?? 0;
    this.y = p.y ?? 0;
    this.vx = velocity.x ?? options.vx ?? 0;
    this.vy = velocity.y ?? options.vy ?? 0;
    this.spin = normalizeSpin(options.spin ?? 0);
    this.radius = options.radius ?? CONFIG.stone.radius;
    this.mass = options.mass ?? CONFIG.stone.mass;
    this.color = options.color ?? 'red';
    this.id = options.id ?? 0;
    this.moving = speedOf(this) >= CONFIG.stone.stopSpeed;
    this.stopped = !this.moving;
    this.out = false;
    this.outReason = null;
    this.swept = false;
    this.rotation = options.rotation ?? 0;
  }

  get speed() { return speedOf(this); }
  get spinDirection() { return this.spin > 0 ? 'CW' : this.spin < 0 ? 'CCW' : 'none'; }
  get position() { return { x: this.x, y: this.y }; }
  get velocity() { return { x: this.vx, y: this.vy }; }

  step(dt = 1 / CONFIG.loop.fixedHz, sweep = null) {
    if (!(dt > 0) || !this.moving || this.out) return this;
    const speed = speedOf(this);
    if (speed < CONFIG.stone.stopSpeed) return this.#stop();

    const modifiers = sweepModifiers(this, sweep);
    this.swept = modifiers.friction < 1;
    // Curl is perpendicular to travel. Positive spin (CW/in-turn) is right of travel.
    const invSpeed = 1 / Math.max(speed, EPSILON);
    const rightX = -this.vy * invSpeed;
    const rightY = this.vx * invSpeed;
    const curl = CONFIG.stone.curlAcceleration * this.spin * modifiers.curl;
    let ax = curl * rightX;
    let ay = curl * rightY;
    const friction = CONFIG.stone.friction * modifiers.friction;
    ax -= friction * this.vx * invSpeed;
    ay -= friction * this.vy * invSpeed;

    // Semi-implicit Euler, with exact constant-friction speed loss to preserve draw calibration.
    const nextSpeed = Math.max(0, speed - friction * dt);
    this.vx += ax * dt;
    this.vy += ay * dt;
    const integratedSpeed = speedOf(this);
    if (integratedSpeed > EPSILON) {
      const scale = nextSpeed / integratedSpeed;
      this.vx *= scale;
      this.vy *= scale;
    }
    if (nextSpeed < CONFIG.stone.stopSpeed) {
      this.vx = 0;
      this.vy = 0;
      this.#stop();
      return this;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.rotation += this.spin * speed * dt * 1.8;
    this.moving = true;
    this.stopped = false;
    return this;
  }

  #stop() {
    this.vx = 0;
    this.vy = 0;
    this.moving = false;
    this.stopped = true;
    return this;
  }

  /** Mark boundary/hog/back-line violations; call once per fixed simulation step. */
  updateOutStatus() {
    const half = CONFIG.sheet.width / 2;
    const tee = CONFIG.sheet.length / 2;
    const hogY = tee + CONFIG.lines.hogAheadOfTee;
    const backY = tee - CONFIG.lines.backBehindTee;
    if (this.x + this.radius < 0 || this.x - this.radius > CONFIG.sheet.width) {
      this.out = true;
      this.outReason = 'side';
    } else if (this.y + this.radius < backY) {
      this.out = true;
      this.outReason = 'back-line';
    } else if (this.stopped && this.y - this.radius > hogY) {
      this.out = true;
      this.outReason = 'short-of-hog';
    }
    return this.out;
  }

  static resolveCollision(a, b, restitution = CONFIG.stone.restitution) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let distance = Math.hypot(dx, dy);
    const minDistance = a.radius + b.radius;
    if (distance >= minDistance) return false;
    if (distance < EPSILON) {
      dx = 1;
      dy = 0;
      distance = 1;
    }
    const nx = dx / distance;
    const ny = dy / distance;
    const invMassA = 1 / a.mass;
    const invMassB = 1 / b.mass;
    const invMassSum = invMassA + invMassB;
    const overlap = minDistance - distance;
    const correction = overlap / invMassSum;
    a.x -= nx * correction * invMassA;
    a.y -= ny * correction * invMassA;
    b.x += nx * correction * invMassB;
    b.y += ny * correction * invMassB;

    const relativeNormalSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (relativeNormalSpeed < 0) {
      const impulse = -(1 + restitution) * relativeNormalSpeed / invMassSum;
      a.vx -= impulse * invMassA * nx;
      a.vy -= impulse * invMassA * ny;
      b.vx += impulse * invMassB * nx;
      b.vy += impulse * invMassB * ny;
      a.moving = speedOf(a) >= CONFIG.stone.stopSpeed;
      a.stopped = !a.moving;
      b.moving = speedOf(b) >= CONFIG.stone.stopSpeed;
      b.stopped = !b.moving;
    }
    return true;
  }

  static stepAll(stones, dt = 1 / CONFIG.loop.fixedHz, sweep = null) {
    for (const stone of stones) stone.step(dt, sweep);
    for (let iteration = 0; iteration < CONFIG.stone.collisionIterations; iteration += 1) {
      for (let i = 0; i < stones.length; i += 1) {
        for (let j = i + 1; j < stones.length; j += 1) {
          StonePhysics.resolveCollision(stones[i], stones[j]);
        }
      }
    }
    for (const stone of stones) stone.updateOutStatus();
    return stones;
  }
}
