import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { renderBlockToHtml } = require('../scripts/build/lib/blocks.js');

const block = {
  type: 'level-up',
  level: 'B1–C1',
  title: 'Can',
  moves: [
    { source: 'can', move: 'be able to', level: 'B2', note: 'all tenses', example: 'I will be able to come.' },
    { source: 'can', move: 'be capable of + -ing', level: 'C1', note: 'capacity', example: 'The system is capable of learning.' }
  ],
  exam: 'Use be able to after will.'
};

test('level-up renders a compact swap box with level tags and an exam note', () => {
  const html = renderBlockToHtml(block, { lang: 'en', slug: 'test' });
  assert.match(html, /class="level-up"/);
  assert.equal((html.match(/class="lu-row"/g) || []).length, 2);
  assert.match(html, /class="lu-source">can</);
  assert.match(html, /class="lu-move">be able to/);
  assert.match(html, /class="lu-level">B2</);
  assert.match(html, /class="lu-level">C1</);
  assert.match(html, /class="lu-exam-label">Exam note</);
  assert.match(html, /Use be able to after will/);
});

test('level-up localizes its chrome without changing the authored moves', () => {
  const fr = renderBlockToHtml(block, { lang: 'fr', slug: 'test' });
  const ru = renderBlockToHtml(block, { lang: 'ru', slug: 'test' });
  assert.match(fr, /Niveau supérieur/);
  assert.match(fr, /Note d’examen/);
  assert.match(ru, /Выше уровня/);
  assert.match(ru, /На экзамене/);
  assert.match(fr, /be able to/);
  assert.match(ru, /be able to/);
});

test('level-up refuses an empty moves array', () => {
  assert.equal(renderBlockToHtml({ type: 'level-up', title: 'Can', moves: [] }, { lang: 'en' }), '');
});

test('every verb in every sold edition carries a level-up box', () => {
  const editions = {
    en: {
      file: 'content/issues/2027-01/posts/top-10-verbs-en.json',
      slug: 'top-10-verbs-en',
      titles: ['Be', 'Have', 'Think', 'Know', 'Like', 'Want / Would like', 'Work / study / learn', 'Go', 'Can', 'Eat / Drink']
    },
    fr: {
      file: 'content/issues/2027-01/posts/top-10-verbs-fr-january-february.json',
      slug: 'top-10-verbs-fr-january-february',
      titles: ['Être', 'Avoir', 'Penser', 'Savoir / Connaître', 'Aimer', 'Vouloir / Voudrais', 'Travailler', 'Aller', 'Pouvoir', 'Manger / Boire']
    },
    ru: {
      file: 'content/issues/2027-01/posts/top-10-verbs-ru-january-february.json',
      slug: 'top-10-verbs-ru-january-february',
      titles: ['Быть', 'Иметь', 'Думать', 'Знать', 'Любить / Нравиться', 'Хотеть', 'Работать', 'Идти / Ехать', 'Мочь', 'Есть / Пить']
    }
  };

  for (const [lang, edition] of Object.entries(editions)) {
    const post = JSON.parse(fs.readFileSync(path.join(ROOT, edition.file), 'utf8'));
    const boxes = post.blocks.filter((entry) => entry.type === 'level-up');
    assert.deepEqual(boxes.map((entry) => entry.title), edition.titles, `${lang} level-up boxes`);
    assert.equal(boxes.length, 10, `${lang} should hold ten level-up boxes`);

    for (const box of boxes) {
      assert.equal(box.medium, 'print', `${lang}/${box.title} must be print-only`);
      assert.equal(box.moves.length, 3, `${lang}/${box.title} should hold three moves`);
      assert.ok(box.exam && box.exam.trim(), `${lang}/${box.title} needs an exam note`);
      for (const move of box.moves) {
        assert.ok(move.source && move.move, `${lang}/${box.title} needs source and move`);
        assert.ok(['B2', 'C1'].includes(move.level), `${lang}/${box.title} level must be B2 or C1`);
        assert.ok(move.example && move.example.trim(), `${lang}/${box.title} needs an example`);
      }
    }
  }
});


test('the website leaves the B1-C1 synonyms out; the PDF owns them', () => {
  for (const slug of ['top-10-verbs-en', 'top-10-verbs-fr-january-february', 'top-10-verbs-ru-january-february']) {
    const html = fs.readFileSync(path.join(ROOT, `${slug}.html`), 'utf8');
    assert.ok(!html.includes('class="level-up"'), `${slug} must not publish the level-up boxes`);
    assert.ok(!html.includes('exam-method'), `${slug} must not publish the exam-method note`);
  }
});
