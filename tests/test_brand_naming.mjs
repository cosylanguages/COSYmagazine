import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const LEGACY_BRAND_PHRASES = [
  'COSY Languages',
  'COSY Magazine',
  'COSY Editorial',
  'COSY ecosystem',
  'COSY target languages',
  'COSY community',
  'COSY Founder',
  'COSY Podcast',
  'COSY Gazette',
  'COSY Sightings',
  'COSY Studio',
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!['.git', 'node_modules', 'fonts', 'images', 'og', 'private-issues', 'drafts'].includes(entry.name)) {
        walk(full, out);
      }
    } else if (/\.(html|json|md|txt|xml|js|mjs|ts|py|css)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test('the brand is COSYlanguages, not COSY Languages', () => {
  const files = walk(ROOT).filter((file) => ![
    path.join(ROOT, 'tests/test_brand_naming.mjs'),
    path.join(ROOT, 'AGENTS.md'),
  ].includes(file) && !file.endsWith('js/studio-core.js'));
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf-8');
    const relative = path.relative(ROOT, file);
    for (const phrase of LEGACY_BRAND_PHRASES) {
      assert.ok(!text.includes(phrase), `${relative} contains the legacy brand phrase "${phrase}"`);
    }
    assert.ok(!text.includes('COSYlanguages Languages'), `${relative} duplicates the language suffix`);
    assert.ok(!text.includes('COSYlanguages Magazine'), `${relative} duplicates the magazine product name`);
  }
});

test('page titles never use COSY as the company name', () => {
  const htmlFiles = walk(ROOT).filter((file) => file.endsWith('.html'));
  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, 'utf-8');
    const title = (html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '';
    assert.ok(
      !/(?<![A-Za-z])COSY(?![A-Za-z])/.test(title),
      `${path.relative(ROOT, file)} uses COSY as a standalone title brand`
    );
  }
});

test('legal and project docs use the full COSYlanguages name', () => {
  for (const file of ['README.md', 'LICENSE', 'AGENTS.md']) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf-8');
    assert.ok(text.includes('COSYlanguages'), `${file} must name the brand COSYlanguages`);
  }
});
