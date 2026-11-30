import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const LANGUAGES = require('../js/languages.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const EXPECTED = ['en', 'fr', 'ru', 'it', 'el', 'es', 'de', 'pt', 'hy', 'ka', 'tt', 'ba', 'br', 'cv'];

test('language curriculum covers every COSYlanguages language', () => {
  assert.deepEqual(Object.keys(LANGUAGES), EXPECTED);
  for (const code of EXPECTED) {
    assert.ok(LANGUAGES[code].name, `${code} needs a native name`);
    assert.ok(LANGUAGES[code].flag, `${code} needs a flag`);
    assert.ok(LANGUAGES[code].levels, `${code} needs a level range`);
  }
});

test('teaching ranges match the current curriculum', () => {
  for (const code of ['en', 'fr', 'ru']) {
    assert.equal(LANGUAGES[code].levels, 'A0–C2', code);
    assert.equal(LANGUAGES[code].edition, true, code);
  }
  for (const code of ['it', 'el']) {
    assert.equal(LANGUAGES[code].levels, 'A0–B2', code);
    assert.equal(LANGUAGES[code].edition, false, code);
  }
  for (const code of ['es', 'de', 'pt', 'hy', 'ka', 'tt', 'ba', 'br', 'cv']) {
    assert.equal(LANGUAGES[code].levels, 'A0–A1 / A2', code);
    assert.equal(LANGUAGES[code].edition, false, code);
  }
});

test('full editions are only English, French and Russian', () => {
  const editions = Object.entries(LANGUAGES)
    .filter(([, meta]) => meta.edition)
    .map(([code]) => code);
  assert.deepEqual(editions, ['en', 'fr', 'ru']);
});

test('catalog and newsstand read the canonical curriculum', () => {
  const catalog = fs.readFileSync(path.join(ROOT, 'issues-catalog.html'), 'utf8');
  assert.match(catalog, /class="cat-coverage"/);
  assert.match(catalog, /data-i18n="catalog\.coverage_title"/);
  assert.match(catalog, /data-i18n="catalog\.coverage_note"/);
  for (const code of EXPECTED) {
    assert.match(catalog, new RegExp(`class="cat-coverage-item" lang="${code}"`), code);
  }
  const newsstand = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(newsstand, /src="js\/languages\.js"/);
  assert.match(newsstand, /const LANGUAGES = window\.COSY_LANGUAGES/);
});
