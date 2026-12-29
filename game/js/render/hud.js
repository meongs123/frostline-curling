import { drawScoreboard } from './scoreboard.js';

function panel(ctx, x, y, w, h, dpr) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,8,17,.34)'; ctx.shadowBlur = 15 * dpr; ctx.shadowOffsetY = 5 * dpr;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8 * dpr);
  const glass = ctx.createLinearGradient(x, y, x + w, y + h);
  glass.addColorStop(0, 'rgba(20,43,60,.91)'); glass.addColorStop(1, 'rgba(8,23,37,.87)');
  ctx.fillStyle = glass; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(206,233,246,.31)'; ctx.lineWidth = dpr; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 8 * dpr, y + dpr); ctx.lineTo(x + w - 8 * dpr, y + dpr);
  ctx.strokeStyle = 'rgba(255,255,255,.17)'; ctx.stroke(); ctx.restore();
}

export function drawMinimap(ctx, viewport, geometry, stones) {
  const dpr = viewport.pixelRatio;
  const w = Math.min(104 * dpr, viewport.width * .23);
  const x = viewport.width - w - 18 * dpr;
  // Reserve the upper-right HUD lane for the remaining RED/YELLOW counters.
  const y = 124 * dpr;
  const h = Math.min(202 * dpr, Math.max(120 * dpr, viewport.height - y - 16 * dpr));
  panel(ctx, x, y, w, h, dpr);
  const pad = 10 * dpr;
  const sheetW = w - pad * 2;
  const sheetH = h - 31 * dpr;
  const scale = Math.min(sheetW / 4.75, sheetH / 45.72);
  const sx = x + (w - 4.75 * scale) / 2;
  const sy = y + 23 * dpr;
  ctx.save();
  ctx.fillStyle = '#dceaf1'; ctx.fillRect(sx, sy, 4.75 * scale, 45.72 * scale);
  const centerX = sx + 2.375 * scale;
  const teeY = sy + 22.86 * scale;
  for (const [radius, color] of [[1.8288, '#39779a'], [1.2192, '#f6f8f8'], [.6096, '#c74b47']]) {
    ctx.beginPath(); ctx.arc(centerX, teeY, radius * scale, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  }
  ctx.beginPath(); ctx.arc(centerX, teeY, .15 * scale, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,64,80,.55)'; ctx.lineWidth = Math.max(1, dpr);
  for (const worldY of [22.86, 21.03, 29.26, 37.46]) {
    ctx.beginPath(); ctx.moveTo(sx, sy + worldY * scale); ctx.lineTo(sx + 4.75 * scale, sy + worldY * scale); ctx.stroke();
  }
  for (const stone of stones) {
    if (stone.out) continue;
    ctx.beginPath(); ctx.arc(sx + stone.x * scale, sy + stone.y * scale, Math.max(2 * dpr, stone.radius * scale * 1.3), 0, Math.PI * 2);
    ctx.fillStyle = stone.color === 'yellow' ? '#f5bd3f' : '#e94f58'; ctx.fill();
    ctx.strokeStyle = '#263944'; ctx.lineWidth = dpr; ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#dceaf1'; ctx.font = `800 ${7 * dpr}px system-ui`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText('SHEET MAP', x + 9 * dpr, y + 7 * dpr);
}

export function drawHud(ctx, viewport, geometry, match, stones) {
  drawScoreboard(ctx, viewport, match);
  drawMinimap(ctx, viewport, geometry, stones);
}
