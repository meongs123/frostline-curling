#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME = path.join(ROOT, 'game');
const OUTPUT = path.join(ROOT, 'frostline-playable.html');
const MODULES = [
  'js/config.js',
  'js/state.js',
  'js/sweep.js',
  'js/physics.js',
  'js/scoring.js',
  'js/rules.js',
  'js/match.js',
  'js/input.js',
  'js/render/stone.js',
  'js/render/scoreboard.js',
  'js/render/hud.js',
  'js/render/sheet.js',
  'js/audio.js',
  'js/aim.js',
  'js/ai.js',
  'js/main.js',
];

function inlineModule(relativePath) {
  let source = fs.readFileSync(path.join(GAME, relativePath), 'utf8');
  const importBindings = [];
  source = source.replace(/^import\s+\{\s*([^}]+)\s*\}\s+from\s+['"]([^'"]+)['"];\s*$/gm, (_match, bindings, specifier) => {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(relativePath), specifier));
    if (!MODULES.includes(target)) throw new Error(`Unknown module ${specifier} imported by ${relativePath}`);
    importBindings.push(`const { ${bindings.trim()} } = __module_${MODULES.indexOf(target)};`);
    return '';
  });
  if (/^import\s/m.test(source)) throw new Error(`Unsupported import syntax in ${relativePath}`);
  const exports = [];
  source = source.replace(/^export\s+(?=(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*))/gm, (_match, name) => {
    exports.push(name);
    return '';
  });
  if (/^export\s/m.test(source)) throw new Error(`Unsupported export syntax in ${relativePath}`);
  const index = MODULES.indexOf(relativePath);
  const prefix = importBindings.join('\n');
  const body = `${prefix}${prefix ? '\n' : ''}${source.trim()}`;
  return `// --- ${relativePath} ---\nconst __module_${index} = (() => {\n${body}\n${exports.length ? `return { ${exports.join(', ')} };` : ''}\n})();\n`;
}

const html = fs.readFileSync(path.join(GAME, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(GAME, 'css/hud.css'), 'utf8');
const combinedJs = MODULES.map(inlineModule).join('\n');
const output = html
  .replace('  <link rel="stylesheet" href="./css/hud.css">', `  <style>\n${css}\n  </style>`)
  .replace('  <script type="module" src="./js/main.js"></script>', `  <script>\n${combinedJs}\n  </script>`);

if (output === html || output.includes('./css/hud.css') || output.includes('./js/main.js')) {
  throw new Error('Could not inline the game assets into the HTML shell');
}
fs.writeFileSync(OUTPUT, output);
console.log(`Wrote ${path.relative(ROOT, OUTPUT)} (${fs.statSync(OUTPUT).size} bytes)`);
