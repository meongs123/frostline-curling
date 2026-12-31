// Broadcast scoreboard with live end, total, hammer icon, and next-shooter callout.
const TEAM = { red: { label: 'NORTH', color: '#ff3855' }, yellow: { label: 'AURORA', color: '#ffd338' } };
export function drawScoreboard(ctx, viewport, match) {
  if (!match) return;
  const d = viewport.pixelRatio, x = 22 * d, y = 138 * d, w = 365 * d, h = 118 * d;
  ctx.save(); ctx.shadowColor = 'rgba(16,54,74,.24)'; ctx.shadowBlur = 18 * d; ctx.shadowOffsetY = 5 * d;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 13 * d);
  const bg = ctx.createLinearGradient(x, y, x + w, y + h); bg.addColorStop(0, 'rgba(12,48,69,.95)'); bg.addColorStop(1, 'rgba(12,32,48,.94)'); ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.42)'; ctx.lineWidth = 1.5 * d; ctx.stroke();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#c9eaf4'; ctx.font = `900 ${15 * d}px system-ui`; ctx.fillText(match.complete ? 'FINAL' : 'LIVE CURLING', x + 17 * d, y + 20 * d);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.font = `900 ${18 * d}px system-ui`; ctx.fillText(`END ${match.end}/${match.endsToPlay}`, x + w - 16 * d, y + 20 * d);
  for (const [i, team] of ['red','yellow'].entries()) {
    const yy = y + (46 + i * 34) * d;
    ctx.textAlign = 'left'; ctx.fillStyle = TEAM[team].color; ctx.font = `900 ${19 * d}px system-ui`; ctx.fillText(TEAM[team].label, x + 17 * d, yy);
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.font = `950 ${29 * d}px system-ui`; ctx.fillText(String(match.scores[team]), x + 185 * d, yy);
    if (match.hammer === team && !match.complete) {
      const hx = x + 204 * d;
      ctx.fillStyle = '#ffe16a'; ctx.beginPath(); ctx.roundRect(hx - 5 * d, yy - 13 * d, 15 * d, 12 * d, 3 * d); ctx.fill();
      ctx.strokeStyle = '#ffe16a'; ctx.lineWidth = 5 * d; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx + 2 * d, yy - 2 * d); ctx.lineTo(hx - 7 * d, yy + 11 * d); ctx.stroke();
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffe16a'; ctx.font = `900 ${13 * d}px system-ui`; ctx.fillText('HAMMER', hx + 17 * d, yy);
    }
  }
  if (!match.complete && match.currentTeam) {
    ctx.textAlign = 'left'; ctx.fillStyle = '#d8eef5'; ctx.font = `800 ${12 * d}px system-ui`;
    ctx.fillText(`THROW: ${match.currentTeam === 'red' ? 'NORTH' : 'AURORA'}`, x + 17 * d, y + 104 * d);
  }
  ctx.restore();
}
