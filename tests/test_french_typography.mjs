import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NBSP = '\u00a0';

function postFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'drafts') postFiles(full, out);
    } else if (entry.name.endsWith('.json')) {
      out.push(full);
    }
  }
  return out;
}

function strings(node, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach((entry) => strings(entry, out));
  else if (node && typeof node === 'object') Object.values(node).forEach((entry) => strings(entry, out));
  return out;
}

const PUNCT = / [:;?!»]/g;
const OPEN_GUILLEMET = /« /g;

test('French posts use non-breaking spaces before : ; ? ! and inside guillemets', () => {
  const offences = [];
  for (const file of postFiles(path.join(ROOT, 'content'))) {
    const post = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (post.language !== 'fr') continue;
    for (const raw of strings(post)) {
      const text = raw.replace(/<[^>]+>/g, '');
      for (const match of [...text.matchAll(PUNCT), ...text.matchAll(OPEN_GUILLEMET)]) {
        const at = match.index;
        offences.push(
          `${path.relative(ROOT, file)}: "${text.slice(Math.max(0, at - 28), at + 12).replace(/\n/g, ' ')}"`
        );
      }
    }
  }
  assert.equal(
    offences.length,
    0,
    `ASCII space where ${JSON.stringify(NBSP)} belongs:\n  ${offences.slice(0, 12).join('\n  ')}`
  );
});
