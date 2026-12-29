#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildDossier, htmlFacts, importMapOf, isRelativeRef, isRelativeSpecifier, resolveGamePath, sourceImports } from '../vendor/makefun-game.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gameDir = path.join(root, 'game');
const shotsDir = path.join(root, 'screenshots');
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const report = [];
const pass = (label, detail) => report.push(`PASS ${label}: ${detail}`);
const fail = (label, detail) => { report.push(`FAIL ${label}: ${detail}`); process.exitCode = 1; };

function filesBelow(dir, rel = '') {
  const rows = [];
  for (const entry of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const child = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) rows.push(...filesBelow(dir, child));
    else if (entry.isFile()) rows.push(child);
    else throw new Error(`${child}: not a regular file or directory`);
  }
  return rows.sort();
}
function resolveRef(ref, from) {
  if (ref.startsWith('data:')) return { data: true, target: null };
  if (!isRelativeRef(ref)) return { error: `non-local reference ${JSON.stringify(ref)}` };
  const target = resolveGamePath(ref, from);
  if (!target) return { error: `reference escapes game/: ${JSON.stringify(ref)} from ${from}` };
  const full = path.join(gameDir, target);
  try {
    if (!statSync(full).isFile()) return { error: `${ref} from ${from} is not a regular file` };
  } catch { return { error: `${ref} from ${from} does not exist (${target})` }; }
  return { target };
}

// Exercise the official dossier library's actual caps and structural checks first.
try {
  const gameFiles = filesBelow(gameDir);
  const gameCount = (() => {
    let count = 0;
    const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { count++; if (e.isDirectory()) walk(path.join(dir, e.name)); } };
    walk(gameDir); return count;
  })();
  const gameBytes = gameFiles.reduce((sum, file) => sum + statSync(path.join(gameDir, file)).size, 0);
  assert.ok(gameCount <= caps.game_max_files, `${gameCount} entries > ${caps.game_max_files}`);
  assert.ok(gameBytes <= caps.game_max_bytes, `${gameBytes} bytes > ${caps.game_max_bytes}`);
  assert.ok(statSync(path.join(gameDir, 'index.html')).size <= 1024 * 1024, 'index.html exceeds 1 MiB');
  assert.ok(gameFiles.every((file) => Buffer.byteLength(file) <= caps.game_path_max_bytes), 'game path exceeds 1000 UTF-8 bytes');
  pass('game_files', `${gameCount} entries, ${gameBytes} bytes; plain tree, paths and index.html within caps`);
} catch (error) { fail('game_files', error.message); }

// Follow all local scripts/modules named by the page and their static/dynamic literal imports.
try {
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const facts = htmlFacts(html);
  const importMapResult = importMapOf(facts);
  assert.equal(importMapResult.error, null, importMapResult.error ?? 'invalid import map');
  assert.ok(facts.importMaps.length <= 1, 'multiple import maps');
  const queue = [];
  for (const script of facts.scripts) {
    if (script.src !== null) {
      const ref = resolveRef(script.src, 'index.html');
      assert.ok(!ref.error, ref.error);
      if (script.type === 'module' && ref.target) queue.push(ref.target);
    } else if (script.type === 'module') {
      for (const spec of sourceImports(script.text)) {
        assert.ok(isRelativeSpecifier(spec), `bare inline-module specifier ${JSON.stringify(spec)}`);
        const target = resolveGamePath(spec, 'index.html');
        assert.ok(target && statSync(path.join(gameDir, target), { throwIfNoEntry: false })?.isFile(), `unresolved inline import ${spec}`);
        queue.push(target);
      }
    }
  }
  for (const link of facts.links) {
    const ref = resolveRef(link.href, 'index.html');
    assert.ok(!ref.error, ref.error);
    if (link.rel.split(/\s+/).includes('modulepreload') && ref.target) queue.push(ref.target);
  }
  for (const item of facts.resources) { const ref = resolveRef(item.src, 'index.html'); assert.ok(!ref.error, `${item.tag}: ${ref.error}`); }
  const map = importMapResult.map;
  if (map) {
    for (const value of [...Object.values(map.imports), ...Object.values(map.scopes).flatMap((items) => Object.values(items))]) {
      if (value === null) continue;
      const ref = resolveRef(value, 'index.html'); assert.ok(!ref.error, `import-map target: ${ref.error}`);
    }
  }
  const visited = new Set();
  while (queue.length) {
    const from = queue.shift();
    if (visited.has(from)) continue;
    visited.add(from);
    const source = readFileSync(path.join(gameDir, from), 'utf8');
    const specs = sourceImports(source);
    for (const spec of specs) {
      assert.ok(isRelativeSpecifier(spec), `${from}: bare static specifier ${JSON.stringify(spec)}`);
      const target = resolveGamePath(spec, from);
      assert.ok(target, `${from}: import escapes game/: ${spec}`);
      assert.ok(statSync(path.join(gameDir, target), { throwIfNoEntry: false })?.isFile(), `${from}: import not found: ${target}`);
      if (/\.(?:m?js)$/i.test(target)) queue.push(target);
    }
    for (const match of source.matchAll(/\bimport\s*\(\s*(['"])(.*?)\1\s*\)/g)) {
      const spec = match[2];
      if (!isRelativeSpecifier(spec)) { assert.ok(spec.startsWith('data:'), `${from}: dynamic bare/scheme specifier ${spec}`); continue; }
      const target = resolveGamePath(spec, from);
      assert.ok(target && statSync(path.join(gameDir, target), { throwIfNoEntry: false })?.isFile(), `${from}: unresolved dynamic import ${spec}`);
      if (/\.(?:m?js)$/i.test(target)) queue.push(target);
    }
  }
  pass('references', `${facts.scripts.length} page script(s), ${visited.size} reachable module(s), all local and resolvable; no HTTP(S), traversal or bare imports`);
} catch (error) { fail('references', error.message); }

// Parse every shipped JavaScript module and inline module script as ES modules.
try {
  const sources = filesBelow(gameDir).filter((file) => /\.(?:js|mjs)$/i.test(file));
  for (const file of sources) {
    const result = spawnSync(process.execPath, ['--check', path.join(gameDir, file)], { encoding: 'utf8', timeout: 10000 });
    assert.equal(result.status, 0, `${file}: ${result.stderr || result.stdout}`);
  }
  pass('js_parses', `${sources.length} game JavaScript modules parse as ES modules`);
} catch (error) { fail('js_parses', error.message); }

// Screen for TODO markers in shipped game source (case-insensitive, including comments).
try {
  const gameFiles = filesBelow(gameDir);
  const todoHits = [];
  for (const file of gameFiles) {
    if (/\.(?:html|js|mjs|css|json)$/i.test(file)) {
      const text = readFileSync(path.join(gameDir, file), 'utf8');
      if (/\bTODO\b/i.test(text)) todoHits.push(file);
    }
  }
  assert.deepEqual(todoHits, [], `TODO markers in: ${todoHits.join(', ')}`);
  pass('TODO', `no TODO markers in ${gameFiles.length} shipped files`);
} catch (error) { fail('TODO', error.message); }

// Validate screenshot file count, names, encoded format/dimensions and size without external packages.
try {
  const shots = readdirSync(shotsDir, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).sort();
  assert.ok(shots.length >= 3 && shots.length <= 4, `${shots.length} images; expected 3–4`);
  for (const name of shots) {
    assert.match(name, /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/, `invalid screenshot name ${name}`);
    const data = readFileSync(path.join(shotsDir, name));
    assert.ok(data.length <= 262144, `${name}: ${data.length} bytes > 262144`);
    let width, height;
    if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      width = data.readUInt32BE(16); height = data.readUInt32BE(20);
    } else if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
      let i = 2;
      while (i + 9 < data.length) {
        if (data[i] !== 0xff) { i++; continue; }
        const marker = data[i + 1]; i += 2;
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
        const size = data.readUInt16BE(i);
        if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) { height = data.readUInt16BE(i + 3); width = data.readUInt16BE(i + 5); break; }
        i += size;
      }
    } else throw new Error(`${name}: not PNG/JPEG`);
    assert.ok(width && height, `${name}: dimensions unreadable`);
    assert.ok(Math.max(width, height) <= 1280 && Math.min(width, height) >= 480, `${name}: ${width}x${height} outside screenshot dimensions`);
  }
  pass('screenshots', `${shots.length} images; all valid, <=256 KiB, long side <=1280 and short side >=480 (${shots.join(', ')})`);
} catch (error) { fail('screenshots', error.message); }

// Ensure this exact output is the official dossier, then compare two independent executions byte-for-byte.
const temp = mkdtempSync(path.join(tmpdir(), 'curling-validate-'));
try {
  const built = buildDossier(root, caps);
  const outputs = [];
  for (const label of ['first', 'second']) {
    const out = path.join(temp, label);
    const run = spawnSync(process.execPath, [path.join(root, 'main.ts')], { cwd: root, env: { ...process.env, MAKEFUN_OUTPUT_DIR: out }, encoding: 'utf8', timeout: 10000 });
    assert.equal(run.status, 0, `${label} main.ts exit ${run.status}: ${run.stderr}`);
    outputs.push(filesBelow(out).map((rel) => [rel, readFileSync(path.join(out, rel))]));
    assert.deepEqual(readFileSync(path.join(out, 'dossier.json')), Buffer.from(built), `${label} dossier differs from buildDossier`);
  }
  assert.deepEqual(outputs[0].map(([name]) => name), outputs[1].map(([name]) => name), 'output file lists differ');
  for (let i = 0; i < outputs[0].length; i++) {
    assert.equal(outputs[0][i][0], outputs[1][i][0]);
    assert.deepEqual(outputs[0][i][1], outputs[1][i][1], `${outputs[0][i][0]} differs between runs`);
  }
  pass('dossier_matches', `dossier exactly equals buildDossier; two output trees match (${outputs[0].length} files)`);
  pass('determinism', `main.ts executed twice; byte-for-byte diff is 0 across ${outputs[0].length} output files`);
} catch (error) { fail('determinism/dossier', error.message); }
finally { rmSync(temp, { recursive: true, force: true }); }

console.log('VALIDATION REPORT');
console.log(report.join('\n'));
if (process.exitCode) process.exit(process.exitCode);
console.log(`ALL ${report.length} VALIDATION CHECKS PASSED`);
