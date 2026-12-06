import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A0_TEXT = /(?<![A-Za-z0-9])a0(?![A-Za-z0-9])/i;
const A0_PATH = /(^|[-_/])a0($|[-_/.])/i;
const TEXT_EXTENSIONS = new Set(['.json', '.html', '.htm', '.md', '.txt', '.csv', '.xml', '.yml', '.yaml']);
const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage', 'images', 'img', 'fonts', 'audio', 'sounds']);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

test('published articles have no CEFR A0 references', () => {
  const files = [
    ...walk(path.join(root, 'content')),
    ...walk(path.join(root, 'audio-scripts')),
    ...['posts.json', 'content-manifest.json', 'index.json'].map((file) => path.join(root, file)),
    ...fs.readdirSync(root).filter((file) => file.endsWith('.html')).map((file) => path.join(root, file))
  ];
  const offenders = [];

  for (const file of files) {
    const relative = path.relative(root, file);
    if (A0_PATH.test(relative)) offenders.push(`${relative} (path)`);
    if (!TEXT_EXTENSIONS.has(path.extname(file).toLowerCase())) continue;
    if (A0_TEXT.test(fs.readFileSync(file, 'utf8'))) offenders.push(`${relative} (content)`);
  }

  assert.deepEqual(offenders, []);
});
