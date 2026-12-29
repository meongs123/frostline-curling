import { CONFIG } from '../config.js';
import { drawStones, drawTrails } from './stone.js';

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function makePebbleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = CONFIG.render.ice;
  ctx.fillRect(0, 0, 512, 512);

  const random = seededRandom(CONFIG.render.pebbleSeed);
  for (let i = 0; i < CONFIG.render.pebbleCount; i += 1) {
    const x = random() * 512;
    const y = random() * 512;
    const radius = 1.2 + random() * 2.2;
    const alpha = 0.025 + random() * 0.075;
    const light = random() > 0.48;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * (0.75 + random() * 0.5), radius, random() * Math.PI, 0, Math.PI * 2);
    ctx.fillStyle = light ? `rgba(255,255,255,${alpha})` : `rgba(68,111,137,${alpha})`;
    ctx.fill();
  }
  return ctx.createPattern(canvas, 'repeat');
}

function makeSheetGeometry(width, height, mode) {
  const { sheet, lines, camera } = CONFIG;
  const ratio = width / height;
  const debug = mode === 'debug';
  const visibleLength = mode === 'full'
    ? sheet.length + camera.fullSheetPadding * 2
    : debug ? 29.7 : lines.hackAheadOfTee + lines.backBehindTee + camera.behindBack;
  const visibleWidth = mode === 'full' ? sheet.width + 0.9 : Math.min(sheet.width + 0.8, visibleLength * ratio);
  const scale = Math.min(width / visibleWidth, height / visibleLength);
  const viewWidth = width / scale;
  const viewLength = height / scale;
  const centerX = sheet.width / 2;
  // Keep all world objects (including delivered stones and aim points) in sheet coordinates.
  const teeY = sheet.length / 2;
  const x0 = centerX - viewWidth / 2;
  const mainViewTop = teeY - lines.backBehindTee - camera.behindBack;
  const y0 = mode === 'full'
    ? teeY - viewLength / 2
    : debug ? (sheet.length / 2 + lines.hackAheadOfTee) - viewLength + 0.5
      : mainViewTop - (viewLength - visibleLength) / 2;
  return { scale, x0, y0, viewWidth, viewLength, centerX, teeY };
}

function drawArena(ctx, width, height) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#07111c'); bg.addColorStop(.5, '#0b1925'); bg.addColorStop(1, '#060f19');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, width, height);

  // The stands read as a quiet, distant room: low-contrast seating stays behind the ice.
  const panelWidth = width * .43;
  for (const side of [-1, 1]) {
    const x = side < 0 ? 0 : width - panelWidth;
    const panel = ctx.createLinearGradient(x, 0, side < 0 ? panelWidth : width, 0);
    panel.addColorStop(0, '#08131e'); panel.addColorStop(.52, '#101e2a'); panel.addColorStop(1, '#08131e');
    ctx.fillStyle = panel; ctx.fillRect(x, 0, panelWidth, height);

    const random = seededRandom(side < 0 ? 0x71f20 : 0x54ab3);
    const rows = 9;
    const rowTop = height * .15;
    const rowStep = height * .075;
    for (let row = 0; row < rows; row += 1) {
      const y = rowTop + row * rowStep;
      ctx.fillStyle = 'rgba(2,8,14,.32)';
      ctx.fillRect(x, y + rowStep * .72, panelWidth, rowStep * .28);
      ctx.fillStyle = 'rgba(132,169,190,.035)';
      ctx.fillRect(x, y + rowStep * .68, panelWidth, Math.max(1, dpr));
      const people = Math.max(12, Math.round(panelWidth / (13 * dpr)));
      for (let i = 0; i < people; i += 1) {
        const px = x + (i + .5) * panelWidth / people;
        const py = y + rowStep * (.27 + random() * .12);
        const personW = (1.2 + random() * .7) * dpr;
        const personH = (1.5 + random() * .8) * dpr;
        const shade = 27 + Math.floor(random() * 15);
        ctx.fillStyle = `rgba(${shade},${shade + 9},${shade + 13},.52)`;
        ctx.beginPath(); ctx.ellipse(px, py, personW * .68, personH * .62, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(px - personW, py + personH * .48, personW * 2, personH * .72);
      }
    }

    // A dim parapet gives the sheet a clean architectural edge.
    const edgeX = side < 0 ? panelWidth - 3 * dpr : x;
    ctx.fillStyle = 'rgba(3,10,16,.8)';
    ctx.fillRect(edgeX, 0, 3 * dpr, height);
    ctx.fillStyle = 'rgba(142,181,200,.09)';
    ctx.fillRect(side < 0 ? edgeX + 2 * dpr : edgeX, 0, Math.max(1, dpr), height);
  }

  // One restrained overhead wash hints at arena lighting without competing with play.
  const x = width * .5;
  const beam = ctx.createLinearGradient(x, height * .04, x, height * .72);
  beam.addColorStop(0, 'rgba(190,220,238,.045)');
  beam.addColorStop(.45, 'rgba(126,184,212,.018)');
  beam.addColorStop(1, 'rgba(126,184,212,0)');
  ctx.fillStyle = beam;
  ctx.fillRect(width * .28, 0, width * .44, height * .72);
  const lamp = ctx.createRadialGradient(x, height * .04, 1, x, height * .04, 92 * dpr);
  lamp.addColorStop(0, 'rgba(232,249,255,.13)');
  lamp.addColorStop(.2, 'rgba(126,206,245,.035)');
  lamp.addColorStop(1, 'rgba(126,206,245,0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(x - 96 * dpr, 0, 192 * dpr, 130 * dpr);
  ctx.fillStyle = 'rgba(225,242,250,.45)';
  ctx.fillRect(x - 4 * dpr, height * .035, 8 * dpr, 1.5 * dpr);
}

function drawHouseTexture(ctx, cx, cy, radius) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
  const glaze = ctx.createRadialGradient(cx - radius * .28, cy - radius * .42, radius * .06, cx, cy, radius * 1.2);
  glaze.addColorStop(0, 'rgba(255,255,255,.24)'); glaze.addColorStop(.6, 'rgba(255,255,255,.035)'); glaze.addColorStop(1, 'rgba(16,55,81,.18)');
  ctx.fillStyle = glaze; ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.lineWidth = Math.max(.7, radius * .008);
  for (let i = 0; i < 7; i += 1) {
    ctx.beginPath(); ctx.arc(cx, cy, radius * (.24 + i * .105), -.35 + i * .18, Math.PI * 1.3 + i * .13);
    ctx.strokeStyle = `rgba(255,255,255,${.07 + (i % 3) * .025})`; ctx.stroke();
  }
  ctx.restore();
}

function drawSheet(ctx, geometry, texture, arenaCanvas) {
  const { sheet, lines, house, render } = CONFIG;
  const { scale, x0, y0 } = geometry;
  const sx = (x) => (x - x0) * scale;
  const sy = (y) => (y - y0) * scale;
  const sheetLeft = sx(0);
  const sheetRight = sx(sheet.width);
  const teeY = geometry.teeY;
  const backY = teeY - lines.backBehindTee;
  const hogY = teeY + lines.hogAheadOfTee;
  const hackY = teeY + lines.hackAheadOfTee;
  const iceTop = sy(0);
  const iceBottom = sy(sheet.length);

  ctx.drawImage(arenaCanvas, 0, 0);

  const iceGradient = ctx.createLinearGradient(sheetLeft, iceTop, sheetRight, iceBottom);
  iceGradient.addColorStop(0, '#f3f8fa');
  iceGradient.addColorStop(0.5, render.ice);
  iceGradient.addColorStop(1, '#dbeaf1');
  ctx.fillStyle = iceGradient;
  ctx.fillRect(sheetLeft, iceTop, sheet.width * scale, sheet.length * scale);
  ctx.save();
  ctx.beginPath();
  ctx.rect(sheetLeft, iceTop, sheet.width * scale, sheet.length * scale);
  ctx.clip();
  ctx.fillStyle = texture;
  ctx.fillRect(sheetLeft, iceTop, sheet.width * scale, sheet.length * scale);

  // Faint longitudinal light gives the ice depth without obscuring the markings.
  const sheen = ctx.createLinearGradient(sheetLeft, 0, sheetRight, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,.02)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,.31)');
  sheen.addColorStop(1, 'rgba(255,255,255,.02)');
  ctx.fillStyle = sheen;
  ctx.fillRect(sheetLeft, iceTop, sheet.width * scale, sheet.length * scale);
  // Long, soft arena reflections sit under gameplay marks and subtly break up the ice.
  for (const [fraction, opacity, width] of [[.19, .055, .035], [.79, .045, .024]]) {
    const gx = sheetLeft + sheet.width * scale * fraction;
    const reflection = ctx.createLinearGradient(gx - sheet.width * scale * width, 0, gx + sheet.width * scale * width, 0);
    reflection.addColorStop(0, 'rgba(255,255,255,0)'); reflection.addColorStop(.5, `rgba(255,255,255,${opacity})`); reflection.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = reflection; ctx.fillRect(gx - sheet.width * scale * width, iceTop, sheet.width * scale * width * 2, sheet.length * scale);
  }
  ctx.restore();

  // Compact rink-edge plaques: visible as venue detail, never as a billboard.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const sideSpace = Math.min(sheetLeft, ctx.canvas.width - sheetRight);
  const boardW = Math.min(92 * dpr, Math.max(0, sideSpace - 10 * dpr));
  if (boardW >= 60 * dpr) {
    const boardH = 17 * dpr;
    const top = ctx.canvas.height * .29;
    const step = ctx.canvas.height * .205;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let index = 0; index < 3; index += 1) {
      const y = top + index * step;
      const label = index % 2 === 0 ? 'POLAR' : 'LUMA';
      for (const side of [-1, 1]) {
        const x = side < 0 ? sheetLeft - boardW - 5 * dpr : sheetRight + 5 * dpr;
        ctx.fillStyle = 'rgba(8,18,27,.82)'; ctx.fillRect(x, y, boardW, boardH);
        ctx.fillStyle = 'rgba(154,190,207,.19)'; ctx.fillRect(x, y, boardW, Math.max(1, dpr));
        ctx.strokeStyle = 'rgba(154,190,207,.14)'; ctx.lineWidth = Math.max(.7, dpr * .7);
        ctx.strokeRect(x + .5 * dpr, y + .5 * dpr, boardW - dpr, boardH - dpr);
        ctx.fillStyle = 'rgba(196,216,226,.66)';
        ctx.font = `600 ${Math.min(8 * dpr, boardH * .48)}px system-ui`;
        ctx.fillText(label, x + boardW / 2, y + boardH / 2, boardW - 8 * dpr);
      }
    }
    ctx.restore();
  }
  const vignette = ctx.createRadialGradient(ctx.canvas.width / 2, ctx.canvas.height / 2, ctx.canvas.height * .18, ctx.canvas.width / 2, ctx.canvas.height / 2, ctx.canvas.height * .82);
  vignette.addColorStop(0, 'rgba(7,20,34,0)'); vignette.addColorStop(1, 'rgba(5,15,27,.30)');
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();

  ctx.strokeStyle = 'rgba(54, 87, 107, .38)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(sheetLeft, iceTop);
  ctx.lineTo(sheetLeft, iceBottom);
  ctx.moveTo(sheetRight, iceTop);
  ctx.lineTo(sheetRight, iceBottom);
  ctx.stroke();

  // House rings are concentric and centered on the tee line.
  const rings = [
    { radius: house.radius12Foot, color: render.rings.blue },
    { radius: house.radius8Foot, color: render.rings.white },
    { radius: house.radius4Foot, color: render.rings.red },
  ];
  for (const ring of rings) {
    const cx = sx(sheet.width / 2); const cy = sy(teeY); const radius = ring.radius * scale;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = ring.color; ctx.fill();
    drawHouseTexture(ctx, cx, cy, radius);
  }
  ctx.beginPath();
  ctx.arc(sx(sheet.width / 2), sy(teeY), house.buttonRadius * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 73, 88, .2)';
  ctx.lineWidth = Math.max(1, scale * 0.012);
  ctx.stroke();

  // Tee, back and hog lines.
  ctx.lineWidth = Math.max(1, scale * 0.012);
  ctx.strokeStyle = 'rgba(54, 76, 92, .7)';
  for (const y of [teeY, backY, hogY]) {
    ctx.beginPath();
    ctx.moveTo(sheetLeft, sy(y));
    ctx.lineTo(sheetRight, sy(y));
    ctx.stroke();
  }

  // Hack at the delivery end, shown as paired dark pads and a small center notch.
  const hackWidth = 0.42 * scale;
  const hackHeight = lines.hackDepth * scale;
  const hackCenterX = sx(sheet.width / 2);
  const hackTop = sy(hackY);
  ctx.fillStyle = '#415363';
  for (const direction of [-1, 1]) {
    roundRect(ctx, hackCenterX + direction * 0.16 * scale - hackWidth / 2, hackTop - hackHeight / 2, hackWidth, hackHeight, Math.max(2, scale * 0.045));
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(45, 64, 79, .6)';
  ctx.fillRect(hackCenterX - scale * 0.015, hackTop - hackHeight * 0.72, scale * 0.03, hackHeight * 1.44);
}

function drawDebugObjects(ctx, geometry, stones, prediction) {
  const { scale, x0, y0 } = geometry;
  const sx = (x) => (x - x0) * scale;
  const sy = (y) => (y - y0) * scale;
  if (prediction?.length > 1) {
    ctx.save();
    ctx.beginPath();
    prediction.forEach((point, index) => {
      if (index === 0) ctx.moveTo(sx(point.x), sy(point.y));
      else ctx.lineTo(sx(point.x), sy(point.y));
    });
    ctx.setLineDash([Math.max(4, scale * 0.09), Math.max(3, scale * 0.055)]);
    ctx.strokeStyle = 'rgba(20, 93, 128, .86)';
    ctx.lineWidth = Math.max(2, scale * 0.025);
    ctx.stroke();
    ctx.restore();
  }
  for (const stone of stones ?? []) {
    const x = sx(stone.x);
    const y = sy(stone.y);
    const r = Math.max(stone.radius * scale, 13);
    const red = stone.color !== 'yellow';
    ctx.save();
    ctx.shadowColor = 'rgba(20, 35, 45, .38)';
    ctx.shadowBlur = Math.max(3, r * 0.22);
    ctx.shadowOffsetY = Math.max(1, r * 0.1);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    const body = ctx.createRadialGradient(x - r * 0.32, y - r * 0.38, r * 0.08, x, y, r);
    body.addColorStop(0, red ? '#ff8a81' : '#ffe27b');
    body.addColorStop(0.48, red ? '#df514b' : '#e2b331');
    body.addColorStop(1, red ? '#8f2528' : '#91701a');
    ctx.fillStyle = body;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.strokeStyle = '#152c3a';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, Math.PI * 1.08, Math.PI * 1.92);
    ctx.strokeStyle = 'rgba(255,255,255,.72)';
    ctx.lineWidth = Math.max(1.5, r * 0.10);
    ctx.stroke();

    // The raised colored handle is large enough to distinguish the stone at screenshot scale.
    const handleW = r * 0.92;
    const handleH = r * 0.42;
    roundRect(ctx, x - handleW / 2, y - handleH / 2, handleW, handleH, handleH * 0.45);
    ctx.fillStyle = red ? '#f4d5ce' : '#f6e8b6';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.09);
    ctx.strokeStyle = '#263c47';
    ctx.stroke();
    roundRect(ctx, x - handleW * 0.31, y - handleH * 0.23, handleW * 0.62, handleH * 0.46, handleH * 0.2);
    ctx.fillStyle = red ? '#b92e33' : '#b58a19';
    ctx.fill();
    ctx.restore();
  }
}

export function createSheetRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const texture = makePebbleTexture();
  const arenaCanvas = document.createElement('canvas');
  const arenaCtx = arenaCanvas.getContext('2d');
  let width = 0;
  let height = 0;
  let pixelRatio = 1;

  function resize() {
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
    height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (arenaCanvas.width !== width || arenaCanvas.height !== height) {
      arenaCanvas.width = width;
      arenaCanvas.height = height;
      drawArena(arenaCtx, width, height);
    }
  }

  let lastGeometry = makeSheetGeometry(Math.max(1, width), Math.max(1, height), 'end');
  function render(mode, stones = [], prediction = null, overlay = null, trails = {}, time = 0) {
    if (canvas.clientWidth !== width / pixelRatio || canvas.clientHeight !== height / pixelRatio) resize();
    const geometry = makeSheetGeometry(width, height, mode);
    lastGeometry = geometry;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawSheet(ctx, geometry, texture, arenaCanvas);
    if (mode !== 'debug') {
      drawTrails(ctx, geometry, trails);
      drawStones(ctx, geometry, stones);
    } else drawDebugObjects(ctx, geometry, stones, prediction);
    if (overlay) overlay(ctx, geometry, { width, height, pixelRatio, time });
  }
  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * pixelRatio;
    const py = (clientY - rect.top) * pixelRatio;
    return { x: lastGeometry.x0 + px / lastGeometry.scale, y: lastGeometry.y0 + py / lastGeometry.scale };
  }
  function worldToScreen(x, y) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + ((x - lastGeometry.x0) * lastGeometry.scale) / pixelRatio,
      y: rect.top + ((y - lastGeometry.y0) * lastGeometry.scale) / pixelRatio,
    };
  }

  resize();
  lastGeometry = makeSheetGeometry(width, height, 'end');
  return { render, resize, screenToWorld, worldToScreen };
}
