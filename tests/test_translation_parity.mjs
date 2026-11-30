import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { auditTranslations } = require('../scripts/build/validate-translations.js');
const { listPostFiles } = require('../scripts/build/lib/content-paths.js');

function post(slug, language, extra = {}) {
  return {
    slug,
    language,
    title: slug,
    blocks: [{ type: 'paragraph', text: 'one two three four five' }],
    ...extra
  };
}

test('real content has structurally valid translation families', () => {
  const posts = listPostFiles().map((file) => JSON.parse(fs.readFileSync(file, 'utf8')));
  const report = auditTranslations(posts);
  assert.deepEqual(report.errors, []);
  assert.ok(report.families.length >= 30);
});

test('a stub variant is an error', () => {
  const report = auditTranslations([
    post('hub', 'en'),
    post('hub-fr', 'fr', { translationOf: 'hub', blocks: [{ type: 'paragraph', text: 'un' }] })
  ]);
  assert.match(report.errors.join('\n'), /hub-fr: 1 visible words; likely a stub/);
});

test('missing translation targets and duplicate languages are errors', () => {
  const report = auditTranslations([
    post('hub', 'en'),
    post('hub-fr', 'fr', { translationOf: 'missing' }),
    post('hub-fr-2', 'fr', { translationOf: 'hub' }),
    post('hub-fr-3', 'fr', { translationOf: 'hub' })
  ]);
  assert.match(report.errors.join('\n'), /translationOf target "missing" does not exist/);
  assert.match(report.errors.join('\n'), /duplicate fr members/);
});
