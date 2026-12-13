import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf-8');

test('homepage carries a numbered contents page before the feed', () => {
  const html = read('index.html');
  assert.match(html, /id="ns-contents"/);
  assert.match(html, /id="ns-contents-list"/);
  assert.match(html, /index\.contents_title/);
  assert.match(html, /function homepageSelection/);
  assert.match(html, /function renderContents/);
});

test('homepage reserves its feed layout while the index loads', () => {
  const html = read('index.html');
  const css = read('css/newsstand.css');
  assert.match(html, /<body class="ns-page ns-feed-pending"/);
  assert.match(html, /id="ns-feed-loading"/);
  assert.match(html, /classList\.remove\('ns-feed-pending'\)/);
  assert.match(css, /\.ns-feed-pending #ns-hero/);
});

test('catalog opens with a cover wall and folds the archive', () => {
  const html = read('issues-catalog.html');
  assert.match(html, /class="cat-wall"/);
  const wallItems = (html.match(/class="cat-wall-item"/g) || []).length;
  const issueSections = (html.match(/<section class="cat-issue"/g) || []).length;
  assert.equal(wallItems, issueSections);

  const details = (html.match(/class="cat-edition-details"/g) || []).length;
  const open = (html.match(/class="cat-edition-details" open/g) || []).length;
  assert.ok(details > open, 'older editions should be folded away');
});

test('the podcast cover no longer uses the host portrait', async () => {
  const { ISSUE_COVERS } = await import('../js/art/vogue-cover.js');
  assert.notEqual(ISSUE_COVERS['Podcast Special'].photo, 'images/covers/podcast.jpg');
});

test('article pages close with three related stories', () => {
  const html = read('replace-very-50-stronger-adjectives-fr.html');
  assert.match(html, /class="gazette-related"/);
  assert.match(html, /Plus dans ce numéro/);
  const cards = (html.match(/class="gazette-related-card"/g) || []).length;
  assert.equal(cards, 3);
});

test('new editorial labels exist in every interface language', () => {
  for (const lang of ['en', 'fr', 'it', 'ru', 'el']) {
    const dict = JSON.parse(read(`js/i18n/${lang}.json`));
    assert.ok(dict.index?.contents_title, `${lang} index.contents_title`);
    assert.ok(dict.catalog?.show_all, `${lang} catalog.show_all`);
  }
  for (const lang of ['en', 'fr', 'it', 'ru', 'el', 'es', 'de', 'pt', 'br', 'hy', 'ka', 'tt', 'ba', 'cv']) {
    const dict = JSON.parse(read(`js/i18n/${lang}.json`));
    assert.ok(dict.blog?.more_from_issue, `${lang} blog.more_from_issue`);
    assert.ok(dict.blog?.read_next, `${lang} blog.read_next`);
  }
});
