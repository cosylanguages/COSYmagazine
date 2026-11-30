import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { estimateReadingTime, stripHtml } = require('../scripts/build/lib/reading-time.js');
const { listPostFiles } = require('../scripts/build/lib/content-paths.js');

test('reading time ignores markup and counts visible words', () => {
  const blocks = [
    { type: 'paragraph', text: '<p>one <strong>two</strong> three</p>' },
    { type: 'paragraph', text: '<style>.x{color:red}</style><p>four five</p>', medium: 'print' }
  ];
  assert.equal(stripHtml('<p>one&nbsp;two</p>'), ' one two ');
  assert.equal(estimateReadingTime(blocks, { wordsPerMinute: 2 }), 2);
});

test('generated catalog reading times match the prose estimate', () => {
  const sources = new Map();
  for (const file of listPostFiles()) {
    const post = JSON.parse(fs.readFileSync(file, 'utf8'));
    sources.set(post.slug, post);
  }

  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'posts.json'), 'utf8'));
  const offenders = [];
  for (const entry of catalog) {
    const post = sources.get(entry.slug);
    if (!post) continue;
    const expected = estimateReadingTime(post.blocks);
    if (entry.reading_time !== expected) {
      offenders.push(`${entry.slug}: catalog=${entry.reading_time}, computed=${expected}`);
    }
  }
  assert.deepEqual(offenders, []);
});
