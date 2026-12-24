import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const study = require('../content/issues/2027-01/study.js');

const MARKER = /\((?:(?:-er|-ir|-re)|!|m\.|f\.|n\.|м\.|ж\.|ср\.)\)/;

test('English glossary terms carry no French or Russian grammar markers', () => {
  for (const [slug, editions] of Object.entries(study)) {
    for (const entry of editions.en || []) {
      assert.doesNotMatch(entry.term, MARKER, `${slug}: ${entry.term}`);
    }
  }
});

test('French glossary entries use only French gender and verb markers', () => {
  for (const [slug, editions] of Object.entries(study)) {
    for (const entry of editions.fr || []) {
      assert.doesNotMatch(entry.term, /\((?:n\.|м\.|ж\.|ср\.)\)/, `${slug}: French has no neuter or Cyrillic marker`);
      if (/\((?:-er|-ir|-re|!|m\.|f\.)\)/.test(entry.term)) {
        assert.ok(entry.match, `${slug}: ${entry.term} needs a match for highlighting`);
      }
    }
  }
});

test('Russian glossary entries avoid French verb markers and marked nouns keep a match', () => {
  for (const [slug, editions] of Object.entries(study)) {
    for (const entry of editions.ru || []) {
      assert.doesNotMatch(entry.term, /\((?:-er|-ir|-re|!|m\.|f\.|n\.)\)/, `${slug}: ${entry.term}`);
      if (/\((?:м\.|ж\.|ср\.)\)/.test(entry.term)) {
        assert.ok(entry.match, `${slug}: ${entry.term} needs a match for highlighting`);
      }
    }
  }
});
