import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const SKIP_DIRS = new Set(['.git', 'node_modules', 'tests', 'dev']);

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) out.push(...walk(p));
    } else if (e.name.endsWith('.html')) {
      out.push(p);
    }
  }
  return out;
}

// Pages that carry the injected shell must not mount the removed shared ecosystem strip.
const shellPages = walk(ROOT).filter((f) => fs.readFileSync(f, 'utf-8').includes('<nav id="cosy-nav"></nav>'));

test('shell pages no longer mount the removed ecosystem strip', () => {
  assert.ok(shellPages.length > 0, 'expected magazine pages using the injected shell');
  for (const f of shellPages) {
    const html = fs.readFileSync(f, 'utf-8');
    assert.doesNotMatch(html, /data-ecosystem-strip/, `${f}: ecosystem strip mount remains`);
    assert.doesNotMatch(html, /ecosystem-strip\.(?:js|css)/, `${f}: ecosystem strip asset remains`);
  }
});

