import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { listPostFiles } from '../scripts/build/lib/content-paths.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CREDITS_PATH = path.join(ROOT, 'images', 'list', 'CREDITS.json');
const CREDITS = JSON.parse(fs.readFileSync(CREDITS_PATH, 'utf-8'));

// The list images sit inside paid editions. Share-alike stays out; attribution
// licences are allowed because the caption prints the author and the licence.
const SELLABLE = new Set([
  'cc0', 'public domain', 'public domain mark', 'pd',
  'cc by 2.0', 'cc by 2.5', 'cc by 3.0', 'cc by 4.0',
]);
const ATTRIBUTION = /^cc by/i;

const credited = Object.values(CREDITS.images);
const byFile = new Map(credited.map((entry) => [entry.file, entry]));

function postsWithListImages() {
  const found = [];
  for (const file of listPostFiles()) {
    const post = JSON.parse(fs.readFileSync(file, 'utf-8'));
    for (const block of post.blocks || []) {
      if (block.type === 'image' && String(block.url).startsWith('images/list/')) {
        found.push({ slug: post.slug, lang: post.language, block });
      }
    }
  }
  return found;
}

test('list images - every credit names a committed file, a licence and a source page', () => {
  assert.ok(credited.length > 0, 'the credits ledger is empty');
  for (const entry of credited) {
    assert.match(entry.file, /^images\/list\/[a-z0-9-]+\.jpg$/, `${entry.file} must be a JPEG under images/list/`);
    const abs = path.join(ROOT, entry.file);
    assert.ok(fs.existsSync(abs), `${entry.file} is missing`);
    assert.ok(fs.statSync(abs).size > 20_000, `${entry.file} looks like a stub`);

    assert.ok(SELLABLE.has(String(entry.license).toLowerCase()),
      `${entry.file} carries "${entry.license}", which cannot ship inside a sold edition`);
    assert.ok(entry.source && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(entry.source),
      `${entry.file} needs the Wikimedia Commons file page it came from`);
    assert.ok(entry.licenseUrl, `${entry.file} needs a licence URL`);
    assert.ok(entry.artist, `${entry.file} needs an author`);
    assert.ok(entry.usedFor, `${entry.file} must say which pick it illustrates`);
  }
});

test('list images - every image in a post has a credit, and every credit is used', () => {
  const used = new Set(postsWithListImages().map((hit) => hit.block.url));
  for (const url of used) {
    assert.ok(byFile.has(url), `${url} is printed without a credit line in images/list/CREDITS.json`);
  }
  for (const entry of credited) {
    assert.ok(used.has(entry.file), `${entry.file} is credited but no post prints it`);
  }
});

test('list images - the caption carries the credit, in the post language', () => {
  const markers = {
    ru: /Общественное достояние|CC0|CC BY/i,
    en: /Public domain|CC0|CC BY/i,
    fr: /Domaine public|CC0|CC BY/i,
  };
  for (const { slug, lang, block } of postsWithListImages()) {
    assert.ok(block.caption && block.caption.length > 30, `${slug} image needs a caption`);
    assert.ok(block.alt && block.alt.length > 10, `${slug} image needs alt text`);
    assert.match(block.caption, markers[lang], `${slug} caption must state the licence in ${lang}`);
    assert.match(block.caption, /Wikimedia|Library|Museum|Collection|Archief/i,
      `${slug} caption must say where the scan came from`);
  }
});

test('list images - a CC BY plate names its author under the picture', () => {
  for (const { slug, lang, block } of postsWithListImages()) {
    const entry = byFile.get(block.url);
    if (!ATTRIBUTION.test(entry.license)) continue;
    const surname = entry.artist.split(/\s+/).filter((word) => word.length > 2).pop();
    assert.ok(block.caption.includes(surname),
      `${slug} (${lang}) is CC BY but the caption does not name ${surname}`);
  }
});

test('list images - no film poster, book jacket or album cover is smuggled in', () => {
  // A rights-reserved cover cannot be described in a credits ledger at all; this
  // guards against a well-meant "just this once" file landing in the folder.
  const stray = fs.readdirSync(path.join(ROOT, 'images', 'list'))
    .filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
    .filter((name) => !byFile.has(`images/list/${name}`));
  assert.deepEqual(stray, [], 'images/list holds files without a credit entry');
});
