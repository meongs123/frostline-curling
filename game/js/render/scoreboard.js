const TEAM = {
  red: { label: 'NORTH', color: '#e85c55' },
  yellow: { label: 'AURORA', color: '#f1c449' },
};

/** Broadcast scoreboard in the dark left-side lane, clear of the house. */
export function drawScoreboard(ctx, viewport, match) {
  if (!match) return;
  const dpr = viewport.pixelRatio;
  const width = Math.min(232 * dpr, viewport.width - 32 * dpr);
  const x = 16 * dpr;
  const height = 190 * dpr;
  const y = Math.max(16 * dpr, (viewport.height - height) / 2);
  const pad = 12 * dpr;
  const innerWidth = width - pad * 2;
  const cellGap = 2 * dpr;
  const columns = Math.max(8, match.end);
  const cellWidth = (innerWidth - cellGap * (columns - 1)) / columns;
  const cellHeight = 25 * dpr;

  ctx.save();
  ctx.shadowColor = 'rgba(0,8,17,.34)'; ctx.shadowBlur = 20 * dpr; ctx.shadowOffsetY = 7 * dpr;
  ctx.beginPath(); ctx.roundRect(x, y, width, height, 10 * dpr);
  const glass = ctx.createLinearGradient(x, y, x + width, y + height);
  glass.addColorStop(0, 'rgba(20,43,60,.91)'); glass.addColorStop(.52, 'rgba(8,23,37,.88)'); glass.addColorStop(1, 'rgba(15,35,50,.91)');
  ctx.fillStyle = glass; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(219,242,253,.30)'; ctx.lineWidth = dpr;
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 12 * dpr, y + dpr); ctx.lineTo(x + width - 12 * dpr, y + dpr);
  ctx.strokeStyle = 'rgba(255,255,255,.20)'; ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 ${9 * dpr}px system-ui`;
  ctx.fillStyle = '#a8bbc6';
  ctx.fillText('SCOREBOARD', x + pad, y + 17 * dpr);
  ctx.textAlign = 'right';
  ctx.font = `900 ${11 * dpr}px system-ui`;
  ctx.fillStyle = '#fff';
  ctx.fillText(`END ${match.end} / ${match.endsToPlay}`, x + width - pad, y + 17 * dpr);

  ctx.textAlign = 'center';
  ctx.font = `700 ${7 * dpr}px system-ui`;
  ctx.fillStyle = '#90a5b2';
  ctx.fillText('ENDS', x + pad + innerWidth / 2, y + 38 * dpr);
  ctx.textAlign = 'right';
  ctx.fillText('TOTAL', x + width - pad, y + 38 * dpr);

  for (const [row, team] of ['red', 'yellow'].entries()) {
    const rowTop = y + (45 + row * 68) * dpr;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${10 * dpr}px system-ui`;
    ctx.fillStyle = TEAM[team].color;
    ctx.fillText(TEAM[team].label, x + pad, rowTop + 7 * dpr);

    if (match.hammer === team) {
      const hammerX = x + pad + 43 * dpr;
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.fillRect(hammerX, rowTop, 52 * dpr, 14 * dpr);
      ctx.textAlign = 'center';
      ctx.font = `800 ${6.5 * dpr}px system-ui`;
      ctx.fillStyle = '#fff';
      ctx.fillText('HAMMER', hammerX + 26 * dpr, rowTop + 7 * dpr);
    }

    ctx.textAlign = 'right';
    ctx.font = `900 ${15 * dpr}px system-ui`;
    ctx.fillStyle = '#fff';
    ctx.fillText(String(match.scores[team]), x + width - pad, rowTop + 7 * dpr);

    const cellsY = rowTop + 19 * dpr;
    for (let index = 0; index < columns; index += 1) {
      const cellX = x + pad + index * (cellWidth + cellGap);
      const isCurrent = index + 1 === match.end;
      const entry = match.ends[index];
      ctx.fillStyle = isCurrent ? 'rgba(255,255,255,.15)' : 'rgba(255,255,255,.055)';
      ctx.fillRect(cellX, cellsY, cellWidth, cellHeight);
      ctx.strokeStyle = isCurrent ? 'rgba(255,255,255,.36)' : 'rgba(255,255,255,.12)';
      ctx.strokeRect(cellX + dpr / 2, cellsY + dpr / 2, cellWidth - dpr, cellHeight - dpr);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `700 ${6.5 * dpr}px system-ui`;
      ctx.fillStyle = '#9fb4c2';
      ctx.fillText(String(index + 1), cellX + cellWidth / 2, cellsY + 3 * dpr);
      ctx.textBaseline = 'bottom';
      ctx.font = `800 ${9 * dpr}px system-ui`;
      ctx.fillStyle = '#f2f6f8';
      ctx.fillText(entry ? String(entry[team]) : '·', cellX + cellWidth / 2, cellsY + cellHeight - 3 * dpr);
    }
  }
  ctx.restore();
}
