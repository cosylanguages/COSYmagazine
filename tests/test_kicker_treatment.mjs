import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { titleCase } = require('../scripts/build/lib/text.js');

const CASES = [
  ['И ТУТ Я ЗАДУМАЛСЯ', 'И Тут Я Задумался'],
  ['ТЕМАТИЧЕСКИЙ КРОССВОРД', 'Тематический Кроссворд'],
  ['СЕМАНТИЧЕСКОЕ ДРЕВО', 'Семантическое Древо'],
  ['CLUB DE CONVERSATION', 'Club De Conversation'],
  ['ET LÀ JE M’INTÉRESSE', 'Et Là Je M’intéresse'],
  ['ENGLISH CORE GUIDE — PART 1 OF 2', 'English Core Guide — Part 1 Of 2'],
];

test('department names are set in title case', () => {
  for (const [input, expected] of CASES) {
    assert.equal(titleCase(input), expected, input);
  }
});

test('title case keeps the brand casing', () => {
  assert.equal(titleCase('GRAMMAR MADE COSY'), 'Grammar Made COSY');
  assert.equal(titleCase('COSYLANGUAGES SIGHTINGS'), 'COSYlanguages Sightings');
});

test('the kicker carries the club name apart from its level and descriptor', () => {
  const html = fs.readFileSync(
    path.join(ROOT, 'i-couldnt-help-but-wonder-january-february-who-decided.html'),
    'utf8'
  );
  assert.match(
    html,
    /<span class="kicker-club">И Тут Я Задумался<\/span><span class="kicker-tail">B1–C2 · /,
    'the kicker renders the club in title case and the level tail in small caps'
  );
});

test('the kicker is underlined by hand, not by a text-decoration', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css/magazine-templates.css'), 'utf8');
  const rule = css.slice(css.indexOf('.kicker-club {'), css.indexOf('}', css.indexOf('.kicker-club {')));
  assert.match(rule, /background-image: url\("data:image\/svg\+xml/, 'the pencil stroke is an SVG');
  assert.match(rule, /text-transform: capitalize/);
  assert.doesNotMatch(rule, /text-decoration/);
});
