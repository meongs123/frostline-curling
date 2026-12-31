#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'screenshots');
const BROWSER = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const PLAYWRIGHT_CANDIDATES = [
  path.join(ROOT, 'node_modules/playwright-core'),
  '/home/hatch/workspace/makefun/pw-tools/node_modules/playwright-core',
  '/home/hatch/workspace/makefun/best-survival-game-20261130-2200/qa-tools/node_modules/playwright-core',
];
const SHOTS = [
  ['mid', '01-v5-last-rock.jpg'],
  ['aim', '02-v5-curl-aim.jpg'],
  ['sweep', '03-v5-sweep.jpg'],
  ['result', '04-v5-payoff.jpg'],
];
const MAX_BYTES = 256 * 1024;

function loadPlaywright() {
  for (const candidate of PLAYWRIGHT_CANDIDATES) {
    try {
      return createRequire(path.join(candidate, 'package.json'))('playwright-core');
    } catch { /* Try next local installation. */ }
  }
  throw new Error('playwright-core was not found. Install it or set up one of the configured local paths.');
}

function contentType(file) {
  const ext = path.extname(file).toLowerCase();
  return ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' })[ext] || 'application/octet-stream';
}

function startServer() {
  const server = http.createServer((req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
    catch { res.writeHead(400).end('Bad URL'); return; }
    if (pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
    const requested = path.resolve(ROOT, `.${pathname}`);
    if (requested !== ROOT && !requested.startsWith(`${ROOT}${path.sep}`)) { res.writeHead(403).end('Forbidden'); return; }
    fs.readFile(requested, (error, data) => {
      if (error) { res.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Not found'); return; }
      res.writeHead(200, { 'content-type': contentType(requested), 'cache-control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

function jpegDimensions(buffer) {
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) throw new Error('screenshot output is not JPEG');
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) { offset += 1; continue; }
    const marker = buffer[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > buffer.length) break;
    const length = buffer.readUInt16BE(offset);
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return { width: buffer.readUInt16BE(offset + 5), height: buffer.readUInt16BE(offset + 3) };
    }
    offset += length;
  }
  throw new Error('could not read JPEG dimensions');
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = loadPlaywright();
  if (!fs.existsSync(BROWSER)) throw new Error(`Chromium executable not found: ${BROWSER}`);
  const { server, base } = await startServer();
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: BROWSER,
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    for (const [state, filename] of SHOTS) {
      await page.goto(`${base}/game/index.html?capture=${state}`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForFunction(() => document.querySelector('#sheet')?.width === 1280, { timeout: 10000 });
      await page.waitForTimeout(180);
      // The compact control bar belongs in the cover/aim/sweep shots; the payoff scene
      // hides it from the game code itself (showResultScreen), so nothing is forced here.
      const output = path.join(OUT, filename);
      await page.screenshot({ path: output, type: 'jpeg', quality: 85 });
      const bytes = fs.statSync(output).size;
      const dimensions = jpegDimensions(fs.readFileSync(output));
      if (dimensions.width !== 1280 || dimensions.height !== 800) throw new Error(`${filename} has unexpected dimensions ${dimensions.width}x${dimensions.height}`);
      if (bytes > MAX_BYTES) throw new Error(`${filename} exceeds 256 KiB (${bytes} bytes)`);
      console.log(`${filename}\t${dimensions.width}x${dimensions.height}\t${bytes} bytes`);
    }
    if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`);
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
