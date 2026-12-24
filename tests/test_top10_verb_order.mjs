import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { renderBlockToHtml } = require('../scripts/build/lib/blocks.js');

const editions = [
  { lang: 'ru', file: 'content/issues/2027-01/posts/top-10-verbs-ru-january-february.json', conjugates: true },
  { lang: 'fr', file: 'content/issues/2027-01/posts/top-10-verbs-fr-january-february.json', conjugates: true },
  { lang: 'en', file: 'content/issues/2027-01/posts/top-10-verbs-en.json', conjugates: false }
];

function load(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
}

test('verb sections put the translation line first, then the conjugation table, then the fan', () => {
  for (const edition of editions) {
    const blocks = load(edition.file).blocks;
    const heads = blocks.filter((block) => block.type === 'verb-head');
    const fans = blocks.filter((block) => block.type === 'verb-fan');
    assert.equal(heads.length, 10, `${edition.lang} verb heads`);
    assert.equal(fans.length, 10, `${edition.lang} verb fans`);

    for (const head of heads) {
      const headIndex = blocks.indexOf(head);
      const fan = blocks.slice(headIndex).find((block) => block.type === 'verb-fan');
      assert.ok(fan, `${edition.lang}/${head.verb} has a fan after its head`);
      assert.equal(fan.head, false, `${edition.lang}/${head.verb} fan has no duplicate head`);
      assert.deepEqual(fan.translations, head.translations, `${edition.lang}/${head.verb} translations`);

      if (edition.conjugates) {
        const table = blocks[headIndex + 1];
        assert.equal(table.type, 'table', `${edition.lang}/${head.verb} table follows the head`);
        assert.equal(blocks.indexOf(fan), headIndex + 2, `${edition.lang}/${head.verb} fan follows the table`);
      }
    }
  }
});

test('verb-head and fan render as two separate pieces', () => {
  const head = {
    type: 'verb-head',
    verb: 'Быть',
    translations: [{ code: 'EN', word: 'be' }, { code: 'FR', word: 'être' }]
  };
  const fan = {
    type: 'verb-fan',
    head: false,
    verb: 'Быть',
    translations: head.translations,
    items: [{ label: 'имя', example: 'Я Иван.' }]
  };

  const headHtml = renderBlockToHtml(head, { lang: 'ru', slug: 'top-10-verbs-ru' });
  assert.match(headHtml, /class="verb-fan-head verb-head"/);
  assert.match(headHtml, /Быть/);
  assert.match(headHtml, /être/);

  const fanHtml = renderBlockToHtml(fan, { lang: 'ru', slug: 'top-10-verbs-ru' });
  assert.match(fanHtml, /verb-fan--no-head/);
  assert.ok(!fanHtml.includes('class="verb-fan-head"'), 'fan must not repeat the translation line');
});
