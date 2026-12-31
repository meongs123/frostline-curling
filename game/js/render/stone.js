
// Broadcast stone rendering: drawStones builds light flecked granite with a circular team band and T handle; drawTrails draws swept ribbons; drawSweep stages the live brush pair and ice glints.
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
    const x = geometry.sy ? geometry.sy(stone.y) : (stone.y - y0) * scale;
    const y = geometry.sx ? geometry.sx(stone.x) : (stone.x - x0) * scale;
    // Main-view stones need a deliberate minimum size at thumbnail scale.
    const r = Math.max(18, stone.radius * scale * 1.45);
    const yellow = stone.color === 'yellow';
    const accent = yellow ? '#ffd400' : '#ff4d63';
    ctx.save();
    // Soft contact shadow under the granite body.
    ctx.shadowColor = 'rgba(5,17,27,.5)';
    ctx.shadowBlur = Math.max(5, r * .4);
    ctx.shadowOffsetY = Math.max(2, r * .18);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    // Light grey granite body, machined and bright at broadcast scale.
    const granite = ctx.createRadialGradient(x - r * .3, y - r * .36, r * .1, x, y, r * 1.02);
    granite.addColorStop(0, '#f8fafb');
    granite.addColorStop(.42, '#d5dde3');
    granite.addColorStop(.78, '#a5b2bd');
    granite.addColorStop(1, '#8494a1');
    ctx.fillStyle = granite;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.4, r * .09);
    ctx.strokeStyle = '#2c4356';
    ctx.stroke();

    // Fixed seeded flecks keep the granite textured, not flat.
    let seed = hash(stone.id ?? `${stone.x}:${stone.y}`);
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r * .76, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < 14; i += 1) {
      const a = random() * Math.PI * 2;
      const d = Math.sqrt(random()) * r * .7;
      const fleckX = x + Math.cos(a) * d;
      const fleckY = y + Math.sin(a) * d;
      ctx.fillStyle = random() > .5 ? `rgba(38,58,73,${.14 + random() * .2})` : `rgba(255,255,255,${.25 + random() * .35})`;
      ctx.beginPath();
      ctx.arc(fleckX, fleckY, Math.max(.5, r * (.02 + random() * .024)), 0, Math.PI * 2);
      ctx.fill();
    }
    // Polished cap glint.
    ctx.beginPath(); ctx.ellipse(x - r * .28, y - r * .46, r * .3, r * .1, -.28, Math.PI, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = Math.max(1, r * .05); ctx.stroke();
    ctx.restore();

    // Circular team band around the crown.
    ctx.beginPath();
    ctx.arc(x, y, r * .78, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(2.6, r * .14);
    ctx.stroke();

    // Team-coloured T handle at the center; rotates with the stone's spin.
    const angle = stone.spin * (stone.rotation ?? 0.5) + Math.PI / 4;
    ctx.translate(x, y);
    ctx.rotate(angle);
    const barW = r * .92;
    const barH = Math.max(4.5, r * .3);
    const stemW = Math.max(3, r * .26);
    const stemH = r * .5;
    ctx.shadowColor = 'rgba(12,24,33,.45)';
    ctx.shadowBlur = r * .1;
    ctx.fillStyle = accent;
    roundedRect(ctx, -barW * .5, -barH * .62, barW, barH, barH * .5);
    ctx.fill();
    roundedRect(ctx, -stemW * .5, -barH * .18, stemW, stemH, stemW * .5);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    roundedRect(ctx, -barW * .5 + 1.5, -barH * .62 + 1.2, barW - 3, barH * .34, 1.5);
    ctx.fill();
    if (stone.moving) {
      // Broadcast emphasis ring so the live stone reads bigger than the parked field.
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = Math.max(1.6, r * .1);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawScoringMarkers(ctx, geometry, markers) {
  // markers: [{ stone, rank }] — gold ring + rank badge so the 1st/2nd scoring stones read at a glance.
  for (const { stone, rank } of markers) {
    if (stone.out) continue;
    const x = geometry.sy ? geometry.sy(stone.y) : stone.y * geometry.scale;
    const y = geometry.sx ? geometry.sx(stone.x) : stone.x * geometry.scale;
    const r = Math.max(18, stone.radius * geometry.scale * 1.45);
    ctx.save();
    ctx.strokeStyle = '#ffd94a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r * 1.22, 0, Math.PI * 2); ctx.stroke();
    const badgeY = y - r * 1.22 - 13;
    ctx.fillStyle = '#102838';
    ctx.beginPath(); ctx.arc(x, badgeY, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, badgeY, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd94a';
    ctx.font = '900 13px system-ui';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(rank), x, badgeY + 0.5);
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
    const screenX = (x) => geometry.sy ? geometry.sy(x) : (x - y0) * scale;
    const screenY = (y) => geometry.sx ? geometry.sx(y) : (y - x0) * scale;
    ctx.moveTo(screenX(first.y1), screenY(first.x1));
    for (const segment of trail) ctx.lineTo(screenX(segment.y2), screenY(segment.x2));
    ctx.lineJoin = 'round';
    // Stroke each trajectory as one continuous ribbon; thin, low-opacity, stone-width or less.
    const ribbonWidth = Math.max(3, scale * (swept ? .19 : .15));
    ctx.strokeStyle = 'rgba(64,128,155,.15)';
    ctx.lineWidth = ribbonWidth + Math.max(1.2, scale * .008);
    ctx.stroke();
    ctx.strokeStyle = swept ? 'rgba(158,224,244,.32)' : 'rgba(135,194,216,.2)';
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
  const sx = (x) => geometry.sy ? geometry.sy(x) : (x - x0) * scale;
  const sy = (y) => geometry.sx ? geometry.sx(y) : (y - y0) * scale;
  ctx.save();
  ctx.globalAlpha = .8;
  ctx.beginPath();
  ctx.ellipse(sy(by), sx(bx), .29 * scale, .16 * scale, Math.atan2(uy, ux), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(123,218,255,.26)'; ctx.fill();
  for (const side of [-1, 1]) {
    const cx = sy(by + py * side * .19);
    const cy = sx(bx + px * side * .19);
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
    ctx.beginPath(); ctx.arc(sy(particle.y), sx(particle.x), Math.max(1, scale * .025 * life), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // subtle animated ice glints at the contact patch
  ctx.save(); ctx.globalAlpha = .35 + .2 * Math.sin(time * .018);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sy(by), sx(bx), Math.max(2, scale * .07), 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
