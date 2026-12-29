
import { CONFIG } from '../config.js';

function hash(value) {
  let n = 2166136261;
  for (const char of String(value)) n = Math.imul(n ^ char.charCodeAt(0), 16777619);
  return n >>> 0;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function drawStones(ctx, geometry, stones) {
  const { scale, x0, y0 } = geometry;
  for (const stone of stones) {
    if (stone.out) continue;
    const x = (stone.x - x0) * scale;
    const y = (stone.y - y0) * scale;
    // Main-view stones need a deliberate minimum size at thumbnail scale.
    const r = Math.max(12, stone.radius * scale * 1.45);
    const yellow = stone.color === 'yellow';
    const accent = yellow ? '#ffd400' : '#ff2948';
    ctx.save();
    // Soft contact shadow plus a thin icy bounce-light under the granite rim.
    ctx.shadowColor = 'rgba(5,17,27,.58)';
    ctx.shadowBlur = Math.max(5, r * .42);
    ctx.shadowOffsetY = Math.max(2, r * .2);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    const granite = ctx.createRadialGradient(x - r * .34, y - r * .43, r * .08, x, y, r);
    granite.addColorStop(0, '#ffffff');
    granite.addColorStop(.16, '#d6dce0');
    granite.addColorStop(.42, '#a1adb5');
    granite.addColorStop(.78, '#60717d');
    granite.addColorStop(1, '#293f4c');
    ctx.fillStyle = granite;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.4, r * .12);
    ctx.strokeStyle = '#263c49';
    ctx.stroke();

    // Fixed seeded flecks give the granite a machined, speckled surface without assets.
    let seed = hash(stone.id ?? `${stone.x}:${stone.y}`);
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r * .78, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < 16; i += 1) {
      const a = random() * Math.PI * 2;
      const d = Math.sqrt(random()) * r * .75;
      const fleckX = x + Math.cos(a) * d;
      const fleckY = y + Math.sin(a) * d;
      ctx.fillStyle = random() > .28 ? `rgba(255,255,255,${.12 + random() * .32})` : `rgba(22,42,55,${.12 + random() * .18})`;
      ctx.beginPath();
      ctx.arc(fleckX, fleckY, Math.max(.55, r * (.018 + random() * .022)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Polished granite cap glint and a subtle lower-rim bounce.
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x - r * .28, y - r * .48, r * .30, r * .105, -.28, Math.PI, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, r * .055); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * .92, .18, Math.PI - .18);
    ctx.strokeStyle = 'rgba(176,225,244,.24)'; ctx.lineWidth = Math.max(1, r * .045); ctx.stroke();
    ctx.restore();

    // Colored handle stays legible when the stone is moving and rotates with its spin.
    const angle = stone.spin * (stone.rotation ?? 0.5) + Math.PI / 4;
    ctx.translate(x, y);
    ctx.rotate(angle);
    const w = r * 1.22;
    const h = Math.max(8, r * .58);
    ctx.shadowColor = 'rgba(12,24,33,.58)';
    ctx.shadowBlur = r * .16;
    roundedRect(ctx, -w * .57, -h * .62, w * 1.14, h * 1.24, h * .42);
    ctx.fillStyle = '#102838';
    ctx.fill();
    roundedRect(ctx, -w * .5, -h * .5, w, h, h * .38);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * .09);
    ctx.strokeStyle = yellow ? '#fff4a3' : '#ffe0e5';
    ctx.stroke();
    // Bright center ridge reads as the team handle from the overhead camera.
    ctx.beginPath();
    ctx.moveTo(-w * .31, -h * .12);
    ctx.lineTo(w * .31, -h * .12);
    ctx.strokeStyle = yellow ? 'rgba(255,255,235,.9)' : 'rgba(255,235,239,.88)';
    ctx.lineWidth = Math.max(1, h * .12);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }
}

export function drawTrails(ctx, geometry, trails) {
  const { scale, x0, y0 } = geometry;
  ctx.save();
  ctx.lineCap = 'round';
  for (const trail of Object.values(trails)) {
    if (!trail.length) continue;
    const swept = trail.some((segment) => segment.swept);
    const first = trail[0];
    ctx.beginPath();
    ctx.moveTo((first.x1 - x0) * scale, (first.y1 - y0) * scale);
    for (const segment of trail) ctx.lineTo((segment.x2 - x0) * scale, (segment.y2 - y0) * scale);
    ctx.lineJoin = 'round';
    // Stroke each trajectory as a single continuous ribbon; per-step outlines create ribbing.
    const ribbonWidth = Math.max(3.5, scale * (swept ? .39 : .34));
    ctx.strokeStyle = 'rgba(64,128,155,.24)';
    ctx.lineWidth = ribbonWidth + Math.max(1.2, scale * .012);
    ctx.stroke();
    ctx.strokeStyle = swept ? 'rgba(158,224,244,.52)' : 'rgba(135,194,216,.34)';
    ctx.lineWidth = ribbonWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSweep(ctx, geometry, stone, time, particles = []) {
  if (!stone || !stone.moving || stone.out) return;
  const { scale, x0, y0 } = geometry;
  const ux = stone.vx / Math.max(stone.speed, 1e-6);
  const uy = stone.vy / Math.max(stone.speed, 1e-6);
  const px = -uy;
  const py = ux;
  const bx = stone.x + ux * CONFIG.shot.sweepBrushAhead;
  const by = stone.y + uy * CONFIG.shot.sweepBrushAhead;
  const sx = (x) => (x - x0) * scale;
  const sy = (y) => (y - y0) * scale;
  ctx.save();
  ctx.globalAlpha = .8;
  ctx.beginPath();
  ctx.ellipse(sx(bx), sy(by), .29 * scale, .16 * scale, Math.atan2(uy, ux), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(123,218,255,.26)'; ctx.fill();
  for (const side of [-1, 1]) {
    const cx = sx(bx + px * side * .19);
    const cy = sy(by + py * side * .19);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(uy, ux) - side * .16);
    ctx.shadowColor = 'rgba(12,40,55,.38)'; ctx.shadowBlur = 5;
    ctx.fillStyle = '#e8d8ae'; ctx.strokeStyle = '#5d5547'; ctx.lineWidth = Math.max(1, scale * .025);
    ctx.fillRect(-scale * .055, -scale * .28, scale * .11, scale * .55); ctx.strokeRect(-scale * .055, -scale * .28, scale * .11, scale * .55);
    ctx.fillStyle = side < 0 ? '#e94f58' : '#f5bd3f'; ctx.fillRect(-scale * .085, -scale * .32, scale * .17, scale * .075);
    ctx.restore();
  }
  for (const particle of particles) {
    const life = Math.max(0, 1 - particle.age / particle.life);
    ctx.globalAlpha = life * .9;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(sx(particle.x), sy(particle.y), Math.max(1, scale * .025 * life), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // subtle animated ice glints at the contact patch
  ctx.save(); ctx.globalAlpha = .35 + .2 * Math.sin(time * .018);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx(bx), sy(by), Math.max(2, scale * .07), 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
