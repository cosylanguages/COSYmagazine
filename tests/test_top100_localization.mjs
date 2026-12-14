import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { listPostFiles } = require('../scripts/build/lib/content-paths.js');

function top100Variants() {
  return listPostFiles()
    .map((file) => JSON.parse(fs.readFileSync(file, 'utf8')))
    .filter((post) => /^top-100-a1-.+$/.test(post.slug) && post.language !== 'en');
}

const ENGLISH_ONLY_LABELS = [
  'Daily Verbs', 'General Adjectives', 'Places Transport', 'Food Drink',
  'House Furniture', 'Nationalities', 'Common Nouns', 'Body Health',
  'Adverbs Connectors', 'Auxiliary Verbs', 'Greetings', 'Weather', 'Verbs',
  'Adjectives', 'Time', 'Family', 'School', 'Animals', 'Numbers', 'Clothes',
  'Jobs', 'Pronouns', 'Geography', 'Feelings', 'Colors', 'Prepositions',
  'Objects', 'Shopping', 'Recreation', 'Technology', 'Quantity', 'Properties'
];

test('non-English Top 100 variants do not ship English metadata or chrome', () => {
  const variants = top100Variants();
  assert.equal(new Set(variants.map((post) => post.language)).size, 13);
  for (const post of variants) {
    assert.doesNotMatch(post.title, /Top 100|Master Guide|Native A1/i, post.slug);
    assert.doesNotMatch(post.kicker, /MASTER LIST/i, post.slug);
    assert.doesNotMatch(post.dek, /Native A1|monolingual/i, post.slug);

    const html = post.blocks[0].text;
    assert.doesNotMatch(html, /<h2>[^<]*Top 100[^<]*Essential/i, post.slug);
    assert.doesNotMatch(html, /Looking for the 14-Language|Explore the unified 100-chain|View Master 14-Lang/i, post.slug);
    assert.doesNotMatch(html, /\d+\s+Items/, post.slug);

    const labels = [...html.matchAll(/<span class="lex-theme">(.*?)<\/span>/g)].map((m) => m[1]);
    const leaked = [...new Set(labels)].filter((label) => ENGLISH_ONLY_LABELS.includes(label));
    assert.deepEqual(leaked, [], `${post.slug}: ${leaked.join(', ')}`);

    assert.ok(!post.tags.includes('Vocabulary'), `${post.slug}: untranslated Vocabulary tag`);
  }
});
