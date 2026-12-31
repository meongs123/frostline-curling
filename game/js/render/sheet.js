// Broadcast sheet renderer: arena stands, crowd silhouettes, LED strips, floodlights, ice aprons,
// house, lines, and crew people (thrower, skip, sweepers).
import { CONFIG } from '../config.js';
import { drawTrails, drawStones } from './stone.js';

function geometry(width, height) {
  const sheetMid = CONFIG.sheet.length / 2;
  const teeY = sheetMid;
  const hackY = sheetMid + CONFIG.lines.hackAheadOfTee;
  const scaleLong = Math.min(width / 29.9, 43);
  const standHeight = 88;
  const scaleSide = Math.min((height - standHeight * 2) / CONFIG.sheet.width, 131.4);
  const xHack = 205;
  const teeCenter = height / 2;
  const sx = (x) => teeCenter + (x - CONFIG.sheet.width / 2) * scaleSide;
  const sy = (y) => xHack + (hackY - y) * scaleLong;
  const radiusScale = Math.min(238, height * 0.3);
  return { scale: scaleLong, sideScale: scaleSide, x0: xHack, y0: 4, centerX: CONFIG.sheet.width / 2, teeY, hackY, sx, sy, radiusScale, standHeight };
}

function drawStand(ctx, top, bandH, width, isTop) {
  const grad = ctx.createLinearGradient(0, top, 0, top + bandH);
  grad.addColorStop(0, isTop ? '#0e2334' : '#0a1c2b');
  grad.addColorStop(1, isTop ? '#081521' : '#0d2436');
  ctx.fillStyle = grad;
  ctx.fillRect(0, top, width, bandH);
  ctx.save();
  ctx.globalAlpha = .5;
  for (let row = 0; row < 2; row += 1) {
    const y = top + (isTop ? 22 + row * 26 : bandH - 22 - row * 26);
    const r = row === 0 ? 5.5 : 6.5;
    const dx = row ? 11 : 0;
    for (let x = 18; x < width; x += 38) {
      const seed = (x * 31 + (isTop ? 7 : 19) * 131 + row * 17) % 5;
      ctx.fillStyle = ['#31536a', '#3d5f77', '#4a6e85', '#565f6b', '#5d4a4a'][seed];
      ctx.beginPath(); ctx.arc(x + dx, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + dx, y + r + 6, r * 1.7, r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  const ledY = isTop ? top + bandH - 18 : top + 4;
  const led = ctx.createLinearGradient(0, ledY, width, ledY);
  led.addColorStop(0, 'rgba(36,127,166,.7)');
  led.addColorStop(1, 'rgba(230,183,74,.6)');
  if (isTop) {
    // Top board: solid dark backing with readable club text at both ends; the middle of the band sits behind the HUD banner.
    ctx.fillStyle = 'rgba(4,13,21,.95)';
    ctx.fillRect(0, ledY - 4, width, 18);
    ctx.fillStyle = led;
    ctx.fillRect(0, ledY + 11, width, 2);
    ctx.fillStyle = '#d7edf9';
    ctx.font = '900 10px system-ui';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('FROSTLINE', 22, ledY + 4);
    ctx.textAlign = 'right';
    ctx.fillText('THE NIGHT SHEET', width - 22, ledY + 4);
  } else {
    ctx.fillStyle = led;
    ctx.fillRect(0, ledY, width, 10);
    ctx.fillStyle = 'rgba(5,14,23,.55)';
    ctx.fillRect(0, ledY + 10, width, 2);
  }
  ctx.save();
  ctx.globalAlpha = .16;
  for (const fx of [90, 320, 640, 960, 1190]) {
    const fy = isTop ? top + 26 : top + bandH - 26;
    const glow = ctx.createRadialGradient(fx, fy, 4, fx, fy, 54);
    glow.addColorStop(0, 'rgba(214,240,255,.9)');
    glow.addColorStop(1, 'rgba(214,240,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(fx, fy, 54, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawArena(ctx, width, height, g) {
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#122c40');
  bg.addColorStop(1, '#081521');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  drawStand(ctx, 0, g.standHeight, width, true);
  drawStand(ctx, height - g.standHeight, g.standHeight, width, false);
}

function drawSheet(ctx, g, width, height) {
  const top = g.standHeight;
  const bottom = height - g.standHeight;
  const left = g.sy(g.hackY);
  const right = g.sy(g.teeY - 3.65);
  const cy = g.sx(g.centerX);
  const hx = g.sy(g.teeY);
  ctx.fillStyle = '#cde2ee';
  ctx.fillRect(0, top, width, bottom - top);
  const lane = ctx.createLinearGradient(left, 0, right, 0);
  lane.addColorStop(0, '#f4fbff');
  lane.addColorStop(.55, '#eef7fd');
  lane.addColorStop(1, '#dcecf5');
  ctx.fillStyle = lane;
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.strokeStyle = 'rgba(24,58,78,.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.strokeStyle = 'rgba(27,63,84,.3)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(left, cy); ctx.lineTo(right, cy); ctx.stroke();
  const glaze = ctx.createRadialGradient(hx, cy, 30, hx, cy, g.radiusScale + 24);
  glaze.addColorStop(0, 'rgba(148,198,222,.2)');
  glaze.addColorStop(1, 'rgba(148,198,222,0)');
  ctx.fillStyle = glaze;
  ctx.beginPath(); ctx.arc(hx, cy, g.radiusScale + 24, 0, Math.PI * 2); ctx.fill();
  // Saturated broadcast house: blue 12-foot, white 8-foot, red 4-foot, small white button.
  const housePPM = g.radiusScale / CONFIG.house.radius12Foot;
  const houseRings = [
    [CONFIG.house.radius12Foot, '#1f6fb2'],
    [CONFIG.house.radius8Foot, '#f7fafb'],
    [CONFIG.house.radius4Foot, '#d93a3a'],
    [CONFIG.house.buttonRadius, '#ffffff'],
  ];
  for (const [meters, color] of houseRings) {
    ctx.beginPath(); ctx.arc(hx, cy, meters * housePPM, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(9,42,66,.5)';
  ctx.beginPath(); ctx.arc(hx, cy, CONFIG.house.radius12Foot * housePPM, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255,255,255,.6)';
  ctx.beginPath(); ctx.arc(hx, cy, CONFIG.house.radius4Foot * housePPM + 1.2, 0, Math.PI * 2); ctx.stroke();
  // Small sheet watermark, clear of the house so it reads intact.
  ctx.save();
  ctx.globalAlpha = .13;
  ctx.fillStyle = '#0f2735';
  ctx.font = '900 44px system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('FROSTLINE', left + 26, cy + 170);
  ctx.restore();
  const lines = [
    [g.sy(g.hackY), 2, 'rgba(27,63,84,.85)'],
    [hx, 3.5, 'rgba(199,71,67,.95)'],
    [g.sy(g.teeY - CONFIG.lines.backBehindTee), 2.5, 'rgba(199,71,67,.9)'],
    [g.sy(g.teeY + CONFIG.lines.hogAheadOfTee), 2.5, 'rgba(243,189,54,.95)'],
  ];
  for (const [lx, lw, color] of lines) {
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(lx, top); ctx.lineTo(lx, bottom); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(226,242,249,.55)';
  ctx.font = '800 10px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labelY = bottom + 34;
  ctx.fillText('HOG', g.sy(g.teeY + CONFIG.lines.hogAheadOfTee), labelY);
  ctx.fillText('TEE', hx, labelY);
  ctx.fillText('BACK', g.sy(g.teeY - CONFIG.lines.backBehindTee), labelY);
  ctx.fillStyle = '#22384a';
  ctx.beginPath(); ctx.roundRect(g.x0 - 4, g.sx(0) + 8, 8, 46, 4); ctx.fill();
  ctx.beginPath(); ctx.roundRect(g.x0 - 4, g.sx(CONFIG.sheet.width) - 54, 8, 46, 4); ctx.fill();
}

function drawPerson(ctx, x, y, team, pose, time, scale = 2.38, flip = 1, brush = null) {
  const bob = Math.sin(time * 0.0026 + (flip > 0 ? 1 : 2.4)) * 1.1 * scale;
  ctx.save();
  ctx.translate(x, y + bob * .35);
  ctx.scale(scale * flip, scale);
  const uniform = team === 'red' ? '#d93a3a' : '#e8b425';
  ctx.fillStyle = 'rgba(10,24,36,.25)';
  ctx.beginPath(); ctx.ellipse(0, 16, 13, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  const pants = team === 'red' ? '#243b50' : '#3a3f52';
  ctx.fillStyle = pants;
  ctx.beginPath(); ctx.roundRect(-7.5, 1, 6, 14, 2.4); ctx.fill();
  ctx.beginPath(); ctx.roundRect(1.5, 1, 6, 14, 2.4); ctx.fill();
  ctx.fillStyle = '#0f1f2c';
  ctx.beginPath(); ctx.roundRect(-8.5, 14.5, 8, 3.4, 1.2); ctx.fill();
  ctx.beginPath(); ctx.roundRect(0.5, 14.5, 8, 3.4, 1.2); ctx.fill();
  // Team kit torso.
  ctx.fillStyle = uniform;
  ctx.beginPath(); ctx.roundRect(-9.5, -12, 19, 16, 4.5); ctx.fill();
  ctx.fillStyle = 'rgba(244,249,252,.4)';
  ctx.fillRect(-9.5, -12, 19, 2.8);
  ctx.strokeStyle = uniform;
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  let arm1 = .62, arm2 = 2.52;
  if (pose === 'sweep') { arm1 = .42; arm2 = 1.05; }
  else if (pose === 'point') { arm1 = -.4; arm2 = 2.6; }
  else if (pose === 'deliver') { arm1 = 1.25; arm2 = 1.95; }
  else if (pose === 'idle' || pose === 'ready') { arm1 = .78; arm2 = 2.36; }
  const h2x = 7 + Math.cos(arm2) * 12;
  const h2y = -7 + Math.sin(arm2) * 12;
  ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(-7 + Math.cos(arm1) * 12, -7 + Math.sin(arm1) * 12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(7, -7); ctx.lineTo(h2x, h2y); ctx.stroke();
  if (pose === 'point') {
    // Skip rests with the broom held upright: a long visible handle and a flat
    // rectangular head sitting on the ice at their feet.
    ctx.save();
    ctx.translate(h2x, h2y + 4);
    ctx.strokeStyle = '#6d4a2c';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 15); ctx.stroke();
    ctx.fillStyle = '#d9c9a8';
    ctx.fillRect(-9, 15, 18, 5);
    ctx.strokeStyle = 'rgba(93,85,71,.55)'; ctx.lineWidth = 1;
    ctx.strokeRect(-9, 15, 18, 5);
    ctx.restore();
  } else if (pose === 'ready') {
    // Waiting sweepers lean a broom at their side: long handle, flat rectangular head on the ice.
    ctx.save();
    ctx.translate(h2x, h2y + 4);
    ctx.rotate(.38);
    ctx.strokeStyle = '#6d4a2c';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 19); ctx.stroke();
    ctx.fillStyle = '#d9c9a8';
    ctx.fillRect(-10, 19, 20, 5);
    ctx.strokeStyle = 'rgba(93,85,71,.55)'; ctx.lineWidth = 1;
    ctx.strokeRect(-10, 19, 20, 5);
    ctx.restore();
  } else if (pose === 'deliver') {
    // Stone held at the hack: granite crown with team band cupped under both hands,
    // so the stone reads as attached at hand height, never floating overhead.
    const band = team === 'red' ? '#ff4d63' : '#ffd400';
    ctx.fillStyle = '#f8fafb';
    ctx.strokeStyle = '#2c4356';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(-0.1, 9.5, 6.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = band;
    ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.arc(-0.1, 9.5, 5.1, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = band;
    ctx.fillRect(-3, 8.7, 5.8, 1.6);
  }
  // Head plus team cap.
  ctx.fillStyle = '#e7c39f';
  ctx.beginPath(); ctx.arc(0, -18, 6.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#25313d';
  ctx.beginPath(); ctx.arc(0, -19.2, 6, Math.PI, 0); ctx.fill();
  ctx.fillStyle = uniform;
  ctx.beginPath(); ctx.arc(0, -20.4, 5.7, Math.PI, 0); ctx.fill();
  ctx.fillRect(-5.7, -20.4, 11.4, 1.8);
  ctx.restore();
  if (pose === 'sweep' && brush) {
    // Long broom handle angling from the hand down to a flat rectangular brush head
    // resting on the ice in front of the stone — never an oval paddle at the feet.
    const handX = x + h2x * scale * flip;
    const handY = y + bob * .35 + h2y * scale;
    ctx.save();
    ctx.strokeStyle = '#6d4a2c';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(handX, handY); ctx.lineTo(brush.x, brush.y); ctx.stroke();
    ctx.translate(brush.x, brush.y);
    ctx.rotate(Math.atan2(brush.y - handY, brush.x - handX) + Math.PI / 2);
    const headW = 24, headH = 8;
    ctx.fillStyle = '#d9c9a8';
    ctx.strokeStyle = 'rgba(93,85,71,.55)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(-headW / 2, -headH / 2, headW, headH, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(93,85,71,.35)';
    ctx.fillRect(-headW / 2, headH / 2 - 2.5, headW, 2.5);
    ctx.restore();
  }
}

function drawPeople(ctx, g, stones, time, team, crew = 'all') {
  const active = [...stones].reverse().find((s) => s.moving && !s.out);
  const teamColor = active?.color ?? team;
  const hackX = g.sy(g.hackY);
  const laneY = g.sx(g.centerX);
  if (active) {
    // Sweep shot: thrower rests at the hack; two sweepers flank the moving stone
    // from behind, each broom angling down to the ice just ahead of the stone.
    drawPerson(ctx, hackX + 16, laneY + 70, teamColor, 'idle', time, 2.38);
    const stX = g.sy(active.y);
    const stY = g.sx(active.x);
    drawPerson(ctx, stX - 40, stY - 52, teamColor, 'sweep', time, 2.07, 1, { x: stX + 34, y: stY - 26 });
    drawPerson(ctx, stX - 40, stY + 52, teamColor, 'sweep', time + 700, 2.07, 1, { x: stX + 34, y: stY + 26 });
  } else if (crew === 'all') {
    // Delivery: thrower at the hack with the stone cupped at hand height — if a
    // stone waits on the hack line the figure sits level with it instead of above it.
    const hackStone = stones.find((s) => !s.out && !s.moving && Math.abs(s.y - g.hackY) < 0.8);
    drawPerson(ctx, hackX, (hackStone ? g.sx(hackStone.x) : laneY) - 22.6, teamColor, 'deliver', time, 2.38);
    const waitX = g.sy(g.teeY + 7.3);
    drawPerson(ctx, waitX, laneY - 52, teamColor, 'ready', time, 1.9);
    drawPerson(ctx, waitX + 38, laneY + 54, teamColor, 'ready', time + 700, 1.9);
  }
  // Skip stands behind the house, right side of the sheet, broom held upright.
  drawPerson(ctx, g.sy(g.teeY) + g.radiusScale + 44, laneY, teamColor, 'point', time, 2.55, -1);
}

export function createSheetRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let width = 0, height = 0, pixelRatio = 1, lastGeometry = null;

  function resize() {
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
    height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    lastGeometry = geometry(width, height);
  }

  function render(mode, stones = [], prediction = null, overlay = null, trails = {}, time = 0, throwingTeam = 'red', crowd = true, crew = 'all') {
    if (canvas.clientWidth !== Math.round(width / pixelRatio) || canvas.clientHeight !== Math.round(height / pixelRatio)) resize();
    const g = lastGeometry = geometry(width, height);
    drawArena(ctx, width, height, g);
    drawSheet(ctx, g, width, height);
    drawTrails(ctx, g, trails);
    drawStones(ctx, g, stones);
    if (prediction) {
      ctx.save();
      const points = prediction.points ?? [prediction];
      ctx.fillStyle = 'rgba(122,231,255,.55)';
      for (let i = 0; i < points.length; i += 2) {
        ctx.beginPath(); ctx.arc(g.sy(points[i].y), g.sx(points[i].x), Math.max(2.5, g.scale * .045), 0, Math.PI * 2); ctx.fill();
      }
      const last = points[points.length - 1];
      if (last) {
        ctx.globalAlpha = .5;
        ctx.beginPath(); ctx.arc(g.sy(last.y), g.sx(last.x), Math.max(16, g.scale * .5), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    if (crowd) drawPeople(ctx, g, stones, time, throwingTeam, crew);
    if (overlay) overlay(ctx, g, { width, height, pixelRatio, time });
  }

  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * pixelRatio;
    const py = (clientY - rect.top) * pixelRatio;
    const g = lastGeometry ?? geometry(1600, 900);
    return { x: CONFIG.sheet.width / 2 + (py - g.sx(g.centerX)) / g.sideScale, y: g.hackY - (px - g.x0) / g.scale };
  }

  function worldToScreen(x, y) {
    const rect = canvas.getBoundingClientRect();
    const g = lastGeometry ?? geometry(1600, 900);
    return { x: rect.left + g.sy(y) / pixelRatio, y: rect.top + g.sx(x) / pixelRatio };
  }

  resize();
  return { render, resize, screenToWorld, worldToScreen };
}
