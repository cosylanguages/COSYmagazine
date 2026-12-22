import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const { renderBlockToHtml } = require('../scripts/build/lib/blocks.js');
const { blockAudioUrl, resolveAudioUrl } = require('../scripts/build/lib/audio.js');

// The build used to keep these helpers in build-blog.js, where the block renderer
// could only reach them through module scope. Extracting the renderer without the
// helpers left a ReferenceError that no published post triggered, because no block
// uses `audioUrl` yet. These tests pin the seam shut.

test('blockAudioUrl resolves an absolute URL unchanged', () => {
  assert.equal(blockAudioUrl('https://example.com/a.mp3'), 'https://example.com/a.mp3');
});

test('blockAudioUrl returns null for a file that is not in the repo', () => {
  assert.equal(blockAudioUrl('audio/definitely-missing-file.mp3'), null);
});

test('blockAudioUrl returns null for empty input', () => {
  assert.equal(blockAudioUrl(null), null);
  assert.equal(blockAudioUrl(''), null);
});

test('a pronunciation block with a missing audio file renders no <audio> element', () => {
  const html = renderBlockToHtml({
    type: 'pronunciation',
    word: 'bonjour',
    ipa: 'bɔ̃ʒuʁ',
    audioUrl: 'audio/definitely-missing-file.mp3'
  });
  assert.match(html, /gazette-pronunciation-card/);
  assert.doesNotMatch(html, /<audio/);
});

test('a pronunciation block with a real audio URL renders a player', () => {
  const html = renderBlockToHtml({
    type: 'pronunciation',
    word: 'bonjour',
    ipa: 'bɔ̃ʒuʁ',
    audioUrl: 'https://example.com/a.mp3'
  });
  assert.match(html, /<audio controls/);
  assert.match(html, /https:\/\/example\.com\/a\.mp3/);
});

test('resolveAudioUrl ignores a missing local file but keeps an absolute URL', () => {
  assert.equal(resolveAudioUrl({ podcast: { audioUrl: 'audio/missing.mp3' } }), null);
  assert.equal(
    resolveAudioUrl({ podcast: { audioUrl: 'https://example.com/a.mp3' } }),
    'https://example.com/a.mp3'
  );
});

test('printable tables take slug and lang from the passed state, not module scope', () => {
  const html = renderBlockToHtml(
    { type: 'table', printable: true, listId: 'demo', headers: ['H'], rows: [['a']] },
    { isFirstParagraph: true, slug: 'my-post', lang: 'fr' }
  );
  assert.match(html, /my-post-demo/);
  assert.match(html, /La liste complète/);
});

test('renderBlockToHtml only applies the drop cap to the first paragraph', () => {
  const state = { isFirstParagraph: true, slug: 's', lang: 'en' };
  const first = renderBlockToHtml({ type: 'paragraph', text: 'One' }, state);
  const second = renderBlockToHtml({ type: 'paragraph', text: 'Two' }, state);
  assert.match(first, /gazette-drop-cap/);
  assert.doesNotMatch(second, /gazette-drop-cap/);
});

test('mistake-card labels follow the page language and still allow post overrides', () => {
  const card = { type: 'mistake-card', title: 'Test', wrong: 'x', right: 'y', why: 'z', rule: 'r' };
  const state = { isFirstParagraph: true, slug: 's', lang: 'el' };
  const greek = renderBlockToHtml(card, state);
  assert.match(greek, /Ο κανόνας COSYlanguages/);
  assert.doesNotMatch(greek, /The COSY rule/);

  const overridden = renderBlockToHtml({ ...card, labels: { rule: 'Custom rule' } }, state);
  assert.match(overridden, /Custom rule/);
  assert.doesNotMatch(overridden, /Ο κανόνας COSYlanguages/);
});

// The Culinary Salon prints one recipe per page: the language the recipe came from on the
// left, the edition's language on the right, and a flipbook page break above the pair.

test('a recipe block prints both sides with the origin language on the left', () => {
  const html = renderBlockToHtml({
    type: 'recipe',
    title: 'Greece: vasilopita',
    originLang: 'el',
    originLabel: 'Ελληνικά',
    issueLabel: 'English',
    original: [{ type: 'list-item', items: ['200 γρ. βούτυρο'] }],
    issue: [{ type: 'list-item', items: ['200 g soft butter'] }],
    footer: [{ type: 'paragraph', text: '**Talk about it:** go on.' }]
  }, { isFirstParagraph: true, slug: 's', lang: 'en' });

  assert.match(html, /class="page-break-hint"/, 'the flipbook needs a page break above each recipe');
  assert.match(html, /recipe-col--origin" lang="el"/);
  assert.match(html, /recipe-col--issue" lang="en"/);
  assert.ok(html.indexOf('200 γρ. βούτυρο') < html.indexOf('200 g soft butter'), 'origin side comes first');
  assert.match(html, /Ελληνικά/);
  assert.match(html, /English/);
  assert.match(html, /recipe-footer/);
});

test('a recipe already in the edition language prints one full-width column', () => {
  const html = renderBlockToHtml({
    type: 'recipe',
    title: 'England: cranachan',
    originLang: 'en',
    original: [{ type: 'list-item', items: ['50 g rolled oats'] }],
    issue: [{ type: 'list-item', items: ['50 g rolled oats'] }]
  }, { isFirstParagraph: true, slug: 's', lang: 'en' });

  assert.match(html, /recipe--single/);
  assert.doesNotMatch(html, /recipe-col--issue/);
  assert.equal((html.match(/50 g rolled oats/g) || []).length, 1, 'the recipe must not print twice');
});

test('every Culinary Salon recipe carries an origin language and both sides', () => {
  const files = ['culinary-salon-january-february-en', 'culinary-salon-january-february-fr', 'culinary-salon-january-february'];
  for (const slug of files) {
    const file = path.join(REPO_ROOT, 'content/issues/2027-01/posts', `${slug}.json`);
    const post = JSON.parse(fs.readFileSync(file, 'utf-8'));
    assert.equal(post.presentation, 'recipe-book', `${slug} must print as a recipe book`);
    const recipes = post.blocks.filter((b) => b.type === 'recipe');
    assert.equal(recipes.length, 5, `${slug} should hold five recipes`);
    for (const recipe of recipes) {
      assert.ok(recipe.originLang, `${slug}/${recipe.title} needs originLang`);
      assert.ok(recipe.original.length, `${slug}/${recipe.title} needs a left side`);
      assert.ok(recipe.issue.length, `${slug}/${recipe.title} needs a right side`);
    }
  }
});

test('word-chain renders one aligned row per language with an arrow per gap', () => {
  const html = renderBlockToHtml({
    type: 'word-chain',
    title: 'Time of day',
    relations: ['→', '→', '→'],
    languages: [
      { code: 'EN', label: 'English', words: ['Morning', 'Afternoon', 'Evening', 'Night'] },
      { code: 'FR', label: 'French', words: ['Matin', 'Après-midi', 'Soir', 'Nuit'] },
      { code: 'RU', label: 'Russian', words: ['Утро', 'День', 'Вечер', 'Ночь'] }
    ],
    caption: 'Chain 22'
  }, { isFirstParagraph: true, slug: 's', lang: 'en' });

  assert.match(html, /class="word-chain"/);
  assert.equal((html.match(/class="wc-row/g) || []).length, 3);
  assert.equal((html.match(/class="wc-arrow"/g) || []).length, 9, 'three gaps per row');
  assert.match(html, /Morning/);
  assert.match(html, /Après-midi/);
  assert.match(html, /Ночь/);
});

test('word-chain refuses rows of different lengths instead of misaligning them', () => {
  const html = renderBlockToHtml({
    type: 'word-chain',
    languages: [
      { label: 'English', words: ['Morning', 'Afternoon'] },
      { label: 'French', words: ['Matin'] }
    ]
  });
  assert.equal(html, '');
});

test('heading and paragraph accept an optional className for print furniture', () => {
  const heading = renderBlockToHtml({
    type: 'heading',
    text: 'The 100 chains in five languages',
    className: 'chain-section-heading'
  });
  assert.match(heading, /class="editorial-heading chain-section-heading"/);

  const paragraph = renderBlockToHtml({
    type: 'paragraph',
    text: 'The same map as the cards above.',
    className: 'chain-section-lede'
  }, { isFirstParagraph: true });
  assert.match(paragraph, /class="gazette-drop-cap chain-section-lede"/);
});

test('word-chain inline adds the flow class for the 100-chain list', () => {
  const html = renderBlockToHtml({
    type: 'word-chain',
    inline: true,
    languages: [
      { code: 'EN', label: 'English', words: ['Morning', 'Night'] },
      { code: 'FR', label: 'French', words: ['Matin', 'Nuit'] }
    ],
    relations: ['→']
  });
  assert.match(html, /class="word-chain word-chain--inline"/);
  assert.equal((html.match(/class="wc-row/g) || []).length, 2);
});
