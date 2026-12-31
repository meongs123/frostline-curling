// Curl readout: project integrates signed curl from the selected handle/weight; drawAimOverlay paints a high-contrast curl line, a dashed straight reference, and a full-size translucent landing stone.
import { CONFIG } from './config.js';
import { StonePhysics } from './physics.js';
import { getHackPosition, getLaunchVector } from './input.js';

function project(input) {
  const hack = getHackPosition();
  const { x: vx, y: vy } = getLaunchVector(input);
  const ghost = new StonePhysics({ x: hack.x, y: hack.y, vx, vy, spin: input.handle, color: 'red' });
  const points = [{ x: ghost.x, y: ghost.y }];
  const step = 1 / CONFIG.loop.fixedHz;
  for (let frame = 0; frame < CONFIG.loop.fixedHz * 45 && ghost.moving; frame += 1) {
    ghost.step(step);
    if (frame % 8 === 7 || !ghost.moving) points.push({ x: ghost.x, y: ghost.y });
  }
  return points;
}

export function drawAimOverlay(ctx, geometry, viewport, input, stones) {
  const sx = (x) => geometry.sx ? geometry.sx(x) : x * geometry.scale;
  const sy = (y) => geometry.sy ? geometry.sy(y) : y * geometry.scale;
  const d = viewport?.pixelRatio ?? 1;
  const points = project(input);
  const hack = getHackPosition();

  if (input.phase === 'ready' || input.charging) {
    ctx.save();
    // Dashed straight reference line: where the stone would go without curl.
    ctx.beginPath();
    ctx.moveTo(sy(hack.y), sx(hack.x));
    ctx.lineTo(sy(CONFIG.sheet.length / 2), sx(input.aim.x));
    ctx.setLineDash([7 * d, 8 * d]);
    ctx.strokeStyle = 'rgba(214,233,243,.5)';
    ctx.lineWidth = 2 * d;
    ctx.stroke();
    ctx.setLineDash([]);
    // Projected curl path: handle-coloured glow under a crisp white core.
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(sy(point.y), sx(point.x)) : ctx.moveTo(sy(point.y), sx(point.x)));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = input.handle === 'CW' ? 'rgba(18,60,85,.55)' : 'rgba(132,47,57,.55)';
    ctx.lineWidth = 6.5 * d;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = 2.5 * d;
    ctx.stroke();
    ctx.restore();
  }

  const aimTarget = points.at(-1);
  const markerX = sy(aimTarget.y);
  const markerY = sx(aimTarget.x);
  const markerSize = Math.max(36, geometry.scale * 0.29);
  if (input.phase === 'ready' || input.charging) {
    ctx.save();
    ctx.globalAlpha = .78;
    ctx.beginPath(); ctx.arc(markerX, markerY, markerSize * .68, 0, Math.PI * 2);
    ctx.strokeStyle = '#f3bd36'; ctx.lineWidth = Math.max(4, geometry.scale * .055); ctx.stroke();
    ctx.translate(markerX, markerY); ctx.rotate(-Math.PI / 5);
    ctx.fillStyle = 'rgba(196,208,215,.66)'; ctx.strokeStyle = '#183b4f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, markerSize * .60, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = input.handle === 'CW' ? '#f23e55' : '#f3bd36'; ctx.beginPath(); ctx.roundRect(-markerSize * .39, -markerSize * .15, markerSize * .78, markerSize * .30, 5); ctx.fill();
    ctx.restore();
  }
}
