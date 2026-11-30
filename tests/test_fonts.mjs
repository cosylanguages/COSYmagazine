import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { LOADED_FONTS, resolveFont } = require('../scripts/build/lib/fonts.js');

const LEGACY = ['DM Sans', 'Nunito', 'Fraunces Italic'];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'private-issues') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

test('legacy font names resolve to fonts the site ships', () => {
  assert.equal(resolveFont('DM Sans'), 'Commissioner');
  assert.equal(resolveFont('Nunito'), 'Commissioner');
  assert.equal(resolveFont('Fraunces Italic'), 'Fraunces');
  assert.equal(resolveFont('Commissioner'), 'Commissioner');
  assert.equal(resolveFont('unknown-face', 'Commissioner'), 'Commissioner');
});

test('content sources no longer request unloaded fonts', () => {
  const posts = walk(path.join(ROOT, 'content')).filter((file) => file.endsWith('.json'));
  const offenders = [];
  for (const file of posts) {
    const text = fs.readFileSync(file, 'utf8');
    for (const font of LEGACY) {
      if (text.includes(`"${font}"`)) offenders.push(`${path.relative(ROOT, file)}: ${font}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('HTML pages use a loaded body font', () => {
  const pages = [
    ...fs.readdirSync(ROOT)
      .filter((name) => name.endsWith('.html'))
      .map((name) => path.join(ROOT, name)),
    ...walk(path.join(ROOT, 'dev')).filter((file) => file.endsWith('.html')),
  ];

  const offenders = [];
  for (const file of pages) {
    const html = fs.readFileSync(file, 'utf8');
    for (const font of LEGACY) {
      if (html.includes(font)) offenders.push(`${path.basename(file)}: ${font}`);
    }
    const match = html.match(/--post-font-body:\s*'([^']+)'/);
    if (match && !LOADED_FONTS.has(match[1])) {
      offenders.push(`${path.basename(file)}: --post-font-body is ${match[1]}`);
    }
  }
  assert.deepEqual(offenders, []);
});
