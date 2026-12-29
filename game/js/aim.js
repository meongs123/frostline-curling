import { CONFIG } from './config.js';
import { getHackPosition, getLaunchVector, getSelectedWeight } from './input.js';

const TEAM_COLORS = { red: '#c74743', yellow: '#d4a528' };
const LABELS = ['DRAW', 'CONTROL', 'HIT', 'PEEL'];
function project(input) {
  const hack = getHackPosition();
  const { x: vx, y: vy, speed } = getLaunchVector(input);
  const drag = CONFIG.stone.friction;
  const duration = speed / drag;
  const lateral = CONFIG.stone.curlAcceleration * (input.handle === 'CW' ? 1 : -1);
  const ux = vx / speed;
  const uy = vy / speed;
  const points = [];
  const steps = 48;
  for (let i = 0; i <= steps; i += 1) {
    const t = duration * i / steps;
    const distance = speed * t - 0.5 * drag * t * t;
    const curve = 0.5 * lateral * t * t * Math.max(0, 1 - t / duration);
    points.push({ x: hack.x + ux * distance - uy * curve, y: hack.y + uy * distance + ux * curve });
  }
  return points;
}

export function drawAimOverlay(ctx, geometry, viewport, input, stones) {
  const { scale, x0, y0 } = geometry;
  const sx = (x) => (x - x0) * scale;
  const sy = (y) => (y - y0) * scale;
  const selected = getSelectedWeight(input);
  const points = project(input);
  const hack = getHackPosition();

  if (input.phase === 'ready' || input.charging) {
    ctx.save();
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(sx(point.x), sy(point.y)) : ctx.moveTo(sx(point.x), sy(point.y)));
    ctx.setLineDash([Math.max(10, scale * 0.16), Math.max(7, scale * 0.11)]);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(247,251,253,.94)';
    ctx.lineWidth = Math.max(5, scale * 0.052);
    ctx.stroke();
    ctx.strokeStyle = input.handle === 'CW' ? '#123c55' : '#842f39';
    ctx.lineWidth = Math.max(3.5, scale * 0.036);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  const aimTarget = points.at(-1);
  const markerX = sx(aimTarget.x);
  const markerY = sy(aimTarget.y);
  const markerSize = Math.max(15, scale * 0.18);
  ctx.save();
  ctx.translate(markerX, markerY);
  ctx.rotate(-Math.PI / 5);
  ctx.shadowColor = 'rgba(10,25,36,.42)';
  ctx.shadowBlur = Math.max(3, scale * 0.045);
  ctx.fillStyle = '#f8fbfc';
  ctx.strokeStyle = '#102d40';
  ctx.lineWidth = Math.max(2, scale * 0.025);
  ctx.fillRect(-markerSize * 0.12, -markerSize * 0.62, markerSize * 0.24, markerSize * 0.88);
  ctx.strokeRect(-markerSize * 0.12, -markerSize * 0.62, markerSize * 0.24, markerSize * 0.88);
  ctx.fillStyle = '#c49443';
  ctx.fillRect(-markerSize * 0.35, -markerSize * 0.72, markerSize * 0.70, markerSize * 0.22);
  ctx.strokeRect(-markerSize * 0.35, -markerSize * 0.72, markerSize * 0.70, markerSize * 0.22);
  ctx.restore();

  // Keep the selected handle legible even when the broom marker is near a viewport edge.
  const handleText = input.handle === 'CW' ? '↻ CW / IN-TURN' : '↺ CCW / OUT-TURN';
  const handleX = 20 * viewport.pixelRatio;
  const handleY = 108 * viewport.pixelRatio;
  ctx.save();
  ctx.font = `800 ${12 * viewport.pixelRatio}px system-ui`;
  const handleWidth = ctx.measureText(handleText).width + 20 * viewport.pixelRatio;
  ctx.fillStyle = 'rgba(12,31,45,.88)';
  ctx.fillRect(handleX, handleY, handleWidth, 27 * viewport.pixelRatio);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(handleText, handleX + 10 * viewport.pixelRatio, handleY + 13.5 * viewport.pixelRatio);
  ctx.restore();

  const barW = Math.min(viewport.width * 0.38, 450 * viewport.pixelRatio);
  const barH = 12 * viewport.pixelRatio;
  const barX = (viewport.width - barW) / 2;
  const barY = viewport.height - 42 * viewport.pixelRatio;
  const total = CONFIG.shot.weights.at(-1).distance;
  const boundaries = [0, ...CONFIG.shot.weights.slice(0, -1).map((weight, index) => (weight.distance + CONFIG.shot.weights[index + 1].distance) / 2), total];
  ctx.save();
  ctx.globalAlpha = 0.94;
  CONFIG.shot.weights.forEach((weight, index) => {
    const left = barX + (boundaries[index] / total) * barW;
    const right = barX + (boundaries[index + 1] / total) * barW;
    ctx.fillStyle = weight.color;
    ctx.fillRect(left, barY, right - left - 2 * viewport.pixelRatio, barH);
    ctx.fillStyle = 'rgba(17,33,44,.95)';
    ctx.font = `700 ${Math.max(9, 10 * viewport.pixelRatio)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText(LABELS[index], (left + right) / 2, barY - 6 * viewport.pixelRatio);
  });
  const marker = barX + (selected.distance / total) * barW;
  ctx.fillStyle = input.charging ? '#fff' : '#173344';
  ctx.fillRect(marker - viewport.pixelRatio, barY - 3 * viewport.pixelRatio, 2 * viewport.pixelRatio, barH + 6 * viewport.pixelRatio);
  if (input.charging) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2 * viewport.pixelRatio;
    ctx.strokeRect(barX - 3 * viewport.pixelRatio, barY - 4 * viewport.pixelRatio, barW + 6 * viewport.pixelRatio, barH + 8 * viewport.pixelRatio);
  }
  ctx.strokeStyle = 'rgba(16,35,48,.75)';
  ctx.lineWidth = viewport.pixelRatio;
  ctx.strokeRect(barX, barY, barW, barH);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#122c3c';
  ctx.font = `700 ${Math.max(10, 11 * viewport.pixelRatio)}px system-ui`;
  const v0 = Math.sqrt(2 * CONFIG.stone.friction * selected.distance);
  ctx.fillText(`${selected.name}  ·  ${selected.distance.toFixed(1)} m  ·  ${v0.toFixed(2)} m/s`, barX, barY + barH + 16 * viewport.pixelRatio);
  ctx.restore();

  const remainingRed = Math.max(0, CONFIG.shot.stonesPerTeam - input.stonesUsed.red);
  const remainingYellow = Math.max(0, CONFIG.shot.stonesPerTeam - input.stonesUsed.yellow);
  ctx.save();
  ctx.fillStyle = 'rgba(14,31,43,.78)';
  ctx.fillRect(viewport.width - 170 * viewport.pixelRatio, 72 * viewport.pixelRatio, 150 * viewport.pixelRatio, 42 * viewport.pixelRatio);
  ctx.font = `700 ${12 * viewport.pixelRatio}px system-ui`;
  ctx.textAlign = 'left';
  ctx.fillStyle = TEAM_COLORS.red;
  ctx.fillText(`RED  ${remainingRed}`, viewport.width - 158 * viewport.pixelRatio, 90 * viewport.pixelRatio);
  ctx.fillStyle = TEAM_COLORS.yellow;
  ctx.fillText(`YELLOW  ${remainingYellow}`, viewport.width - 158 * viewport.pixelRatio, 106 * viewport.pixelRatio);
  ctx.restore();
}
