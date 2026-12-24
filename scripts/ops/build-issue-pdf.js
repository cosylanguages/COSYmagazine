#!/usr/bin/env node
/**
 * Builds a print-ready PDF for one issue edition (volume + language) from the same
 * JSON sources the site renders from:
 *
 *   content/blueprint.json            the editorial charter (not printed; see docs)
 *   content/issues/<volume>/posts/*   the published articles for that language
 *
 * One PDF per language, because the editions are sold separately.
 *
 * Usage:
 *   node scripts/ops/build-issue-pdf.js --volume 2026.08 --lang en [--out <file>]
 *   node scripts/ops/build-issue-pdf.js --volume 2026.08 --lang en --all-langs
 */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const { renderBlockToHtml } = require('../build/lib/blocks.js');
const { escapeHtml, titleCase } = require('../build/lib/text.js');
const { issueMetaFor } = require('../build/lib/issues.js');

// The department name is the club: title case, and underlined by hand on the
// pages that introduce a piece. The level/descriptor tail stays small caps.
function kickerHtml(value) {
  const parts = String(value).split(' · ');
  const club = `<span class="kicker-club">${escapeHtml(titleCase(parts[0]))}</span>`;
  const tail = parts.length > 1
    ? `<span class="kicker-tail">${parts.slice(1).map(escapeHtml).join(' · ')}</span>`
    : '';
  return club + tail;
}
const { selectEditionPosts } = require('../build/lib/print-edition.js');
const pacing = require('../../js/pacing.js');

const ROOT = path.resolve(__dirname, '..', '..');
const ISSUES_DIR = path.join(ROOT, 'content', 'issues');

const LANG_NAMES = {
  en: 'English', fr: 'French', ru: 'Russian', it: 'Italian', el: 'Greek',
  de: 'German', es: 'Spanish', pt: 'Portuguese', hy: 'Armenian', ka: 'Georgian',
  tt: 'Tatar', ba: 'Bashkir', br: 'Breton', cv: 'Chuvash'
};

// The editions that are actually sold. Other languages exist as article
// translations, but they are not printed or sold as their own edition.
const SOLD_EDITIONS = ['en', 'fr', 'ru'];

// Section order for the printed edition: the founder opens, the desks follow,
// the reflective columns close. Unknown sections sort last rather than being
// dropped, so a new desk still reaches the PDF.
// Where the second movement starts in the running order. The teacher conversation closes
// the fear half, so the turn lands on the first piece after it.
const PART_TWO_FROM = 100;
const PART_SEAMS = {
  en: {
    kicker: 'Part two',
    title: 'The turn to love',
    note: 'The first half was about fear: bad trips, other people\u2019s judgment, the ten minutes before a first lesson. This half opens with the list \u2014 films, songs, books and five ways to say I love you \u2014 then goes to what people love in a language: a grammar that clicks, words that finally get said out loud, tables people talk across.'
  },
  fr: {
    kicker: 'Partie deux',
    title: 'Le tournant vers l\u2019amour',
    note: 'La premi\u00e8re moiti\u00e9 parlait de peur\u00a0: les bad trips, le jugement des autres, les dix minutes avant un premier cours. Celle-ci s\u2019ouvre sur la liste \u2014 des films, des chansons, des livres et cinq fa\u00e7ons de dire je t\u2019aime \u2014 puis va vers ce qu\u2019on aime dans une langue\u00a0: une grammaire qui s\u2019embo\u00eete, des mots qu\u2019on ose enfin dire, des tables o\u00f9 l\u2019on parle.'
  },
  ru: {
    kicker: 'Часть вторая',
    title: 'Поворот к любви',
    note: 'Первая половина была о страхе: bad trip, чужая оценка, десять минут перед первым уроком. Вторая начинается со списка — фильмы, песни, книги и пять способов сказать «я тебя люблю», — а дальше о том, что в языке любят: грамматика, которая складывается, слова, которые наконец произносятся, столы, за которыми говорят.'
  }
};
function partSeamHtml(lang) {
  const seam = PART_SEAMS[lang] || PART_SEAMS.en;
  return `<section class="part-seam">
  <p class="part-seam-kicker">${escapeHtml(seam.kicker)}</p>
  <h2 class="part-seam-title">${escapeHtml(seam.title)}</h2>
  <p class="part-seam-note">${escapeHtml(seam.note)}</p>
</section>`;
}

const SECTION_ORDER = [
  'founder_dispatch', 'founder_interview', 'in_conversation', 'debatable_relatable',
  'student_teacher_spotlight', 'mind_matters', 'words_desk', 'if_you_were',
  'grammar', 'grammar_made_cosy', 'science', 'science_expander',
  'wonder_contest_showcase', 'life_with_without', 'wonder', 'essay',
  'philosophy', 'culture', 'cultural_salon', 'culinary_salon', 'recipes',
  'fiction', 'poetry', 'greatest_quotes', 'test_yourself', 'quiz', 'crossword'
];

function parseArgs(argv) {
  const options = { volume: '', lang: '', out: '', allLangs: false, keepHtml: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--volume') options.volume = argv[++i];
    else if (arg === '--lang') options.lang = argv[++i];
    else if (arg === '--out') options.out = argv[++i];
    else if (arg === '--all-langs') options.allLangs = true;
    else if (arg === '--keep-html') options.keepHtml = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!/^\d{4}\.\d{2}$/.test(options.volume)) {
    throw new Error('Usage: --volume YYYY.MM (e.g. 2026.08)');
  }
  if (!options.allLangs && !options.lang) {
    throw new Error('Pass --lang <code> or --all-langs');
  }
  return options;
}

function issueVolume(number) {
  return `Vol. ${number}`;
}

function i18nDict(lang) {
  const file = path.join(ROOT, 'js', 'i18n', `${lang}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

/** Canonical issue title, taken from the generated newsstand feed. */
function issueTitle(volume) {
  const file = path.join(ROOT, 'index.json');
  if (!fs.existsSync(file)) return '';
  const index = JSON.parse(fs.readFileSync(file, 'utf8'));
  const issue = (index.issues || []).find((entry) => entry.number === issueVolume(volume));
  return issue ? String(issue.title || '') : '';
}

/**
 * `index.json` only carries the English issue title, so a French or Russian PDF
 * would print English front matter. Prefer the localized dictionary entry.
 */
function localizedIssueTitle(volume, lang) {
  const m = String(volume).match(/(\d{4})\.(\d{2})/);
  if (m) {
    const month = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1))
      .toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }).toLowerCase();
    const localized = ((i18nDict(lang).blog || {})[`issue_${month}_title`] || '').trim();
    if (localized) return localized;
  }
  return issueTitle(volume);
}

// Volumes are keyed "2026.08" but the content directories are "2026-08".
function issueDir(volume) {
  return path.join(ISSUES_DIR, volume.replace('.', '-'));
}

/**
 * "Vol. 2026.08 · English Edition" and its localized equivalents. The old build
 * hardcoded "Edition", so every French and Russian PDF printed an English label in
 * the running head, the zone openers, the article meta line and the cover foot.
 */
function editionLabel(volume, lang) {
  const catalog = i18nDict(lang).catalog || {};
  const volumeLabel = catalog.volume_label || 'Vol.';
  const edition = catalog.edition || `${LANG_NAMES[lang] || lang.toUpperCase()} Edition`;
  return `${volumeLabel} ${volume} · ${edition}`;
}

/** Published posts for one issue + language, in print order. */
function loadEdition(volume, lang) {
  const dir = path.join(issueDir(volume), 'posts');
  if (!fs.existsSync(dir)) throw new Error(`No posts directory for ${volume}: ${dir}`);

  const posts = selectEditionPosts(
    fs.readdirSync(dir)
      .filter((name) => name.endsWith('.json'))
      .map((name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))),
    lang
  );

  // An issue can author its own running order with `printOrder` on each post. Departments
  // then sit where the editor put them — an opener immediately before the piece it opens —
  // instead of being boxed into the three acts. The number is copied to every language
  // edition, so the same department lands in the same place in each.
  if (posts.some((post) => Number.isFinite(post.printOrder))) {
    return posts.sort((a, b) => (a.printOrder ?? Number.MAX_SAFE_INTEGER) - (b.printOrder ?? Number.MAX_SAFE_INTEGER)
      || String(a.title).localeCompare(String(b.title)));
  }

  const rank = (section) => {
    const index = SECTION_ORDER.indexOf(String(section || ''));
    return index === -1 ? SECTION_ORDER.length : index;
  };
  return posts.sort((a, b) => rank(a.section) - rank(b.section)
    || String(a.title).localeCompare(String(b.title)));
}

/** Sold editions that have at least one published post for the issue. */
function editionLanguages(volume) {
  const dir = path.join(issueDir(volume), 'posts');
  if (!fs.existsSync(dir)) return [];
  const available = new Set();
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const post = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    if (!post.draft) available.add(post.language);
  }
  return SOLD_EDITIONS.filter((lang) => available.has(lang));
}

// The sold PDFs should use the magazine's own type, not a system fallback. Fraunces
// only covers Latin, so every stack ends in a Cyrillic/Greek-capable face and
// Chromium falls back per glyph for the Russian and Greek editions.
// These are variable fonts. A "100 900" range makes Chromium's PDF writer pick the
// thinnest instance, so each face is registered at the weights the print CSS uses.
const FONT_WEIGHTS = [400, 600, 700, 900];
const FONT_FACES = [
  { family: 'Fraunces', files: ['fraunces-latin-soft-normal.woff2', 'fraunces-latin-ext-soft-normal.woff2'] },
  { family: 'Literata', files: [
    'literata-latin-wght-normal.woff2',
    'literata-cyrillic-wght-normal.woff2',
    'literata-greek-wght-normal.woff2'
  ] },
  { family: 'Commissioner', files: [
    'commissioner-latin-wght-normal.woff2',
    'commissioner-latin-ext-wght-normal.woff2',
    'commissioner-cyrillic-wght-normal.woff2',
    'commissioner-cyrillic-ext-wght-normal.woff2',
    'commissioner-greek-wght-normal.woff2'
  ] },
  { family: 'Caveat', files: [
    'caveat-latin-wght-normal.woff2',
    'caveat-latin-ext-wght-normal.woff2',
    'caveat-cyrillic-wght-normal.woff2',
    'caveat-cyrillic-ext-wght-normal.woff2'
  ] }
];

// Fraunces has no Cyrillic or Greek, so a Russian edition would mix two serifs in
// the same paragraph. Those editions use Literata, which covers all three scripts.
const LATIN_SERIF_STACK = "Fraunces, 'DejaVu Serif', Georgia, 'Times New Roman', serif";
const MULTISCRIPT_SERIF_STACK = "Literata, 'DejaVu Serif', Georgia, 'Times New Roman', serif";
const MULTISCRIPT_LANGS = new Set(['ru', 'el', 'uk', 'bg', 'sr']);

function fontFaceCss() {
  const rules = [];
  for (const { family, files } of FONT_FACES) {
    for (const file of files) {
      const filePath = path.join(ROOT, 'fonts', file);
      if (!fs.existsSync(filePath)) continue;
      const base64 = fs.readFileSync(filePath).toString('base64');
      for (const weight of FONT_WEIGHTS) {
        rules.push(`@font-face { font-family: '${family}'; font-style: normal; font-weight: ${weight};`
          + ` font-display: block; src: url(data:font/woff2;base64,${base64}) format('woff2'); }`);
      }
    }
  }
  return rules.join('\n');
}

const SANS_STACK = "Commissioner, 'DejaVu Sans', 'Helvetica Neue', Arial, sans-serif";

/**
 * The print-spec proof is set in Bodoni Moda, Fraunces, EB Garamond, Jost and Caveat.
 * Keep those files under fonts/proof/ and embed them as data URIs so Chromium does
 * not silently fall back to DejaVu when the PDF is rendered on another machine.
 */
const PROOF_FONT_FACES = [
  { family: 'EB Garamond', style: 'normal', files: ['EBGaramond.ttf'] },
  { family: 'EB Garamond', style: 'italic', files: ['EBGaramond-Italic.ttf'] },
  { family: 'Jost', style: 'normal', files: ['Jost.ttf'] },
  { family: 'Jost', style: 'italic', files: ['Jost-Italic.ttf'] },
  { family: 'Bodoni Moda', style: 'normal', files: ['BodoniModa.ttf'] },
  { family: 'Bodoni Moda', style: 'italic', files: ['BodoniModa-Italic.ttf'] },
  { family: 'Fraunces', style: 'normal', files: ['Fraunces.ttf'] },
  { family: 'Fraunces', style: 'italic', files: ['Fraunces-Italic.ttf'] }
];

function proofFontFaceCss() {
  const rules = [];
  for (const { family, style, files } of PROOF_FONT_FACES) {
    for (const file of files) {
      const filePath = path.join(ROOT, 'fonts', 'proof', file);
      if (!fs.existsSync(filePath)) continue;
      const base64 = fs.readFileSync(filePath).toString('base64');
      rules.push(`@font-face { font-family: '${family}'; font-style: ${style}; font-weight: 100 900;`
        + ` font-display: block; src: url(data:font/ttf;base64,${base64}) format('truetype'); }`);
    }
  }
  return rules.join('\n');
}

const PROOF_SERIF_STACK = "'EB Garamond', 'Literata', 'DejaVu Serif', Georgia, serif";
const PROOF_DISPLAY_STACK = "'Fraunces', 'EB Garamond', 'Literata', 'DejaVu Serif', Georgia, serif";
const PROOF_SANS_STACK = "'Jost', 'Commissioner', 'DejaVu Sans', Helvetica, Arial, sans-serif";
const PROOF_NUMERAL_STACK = "'Bodoni Moda', 'EB Garamond', 'DejaVu Serif', Georgia, serif";
const PROOF_HAND_STACK = "'Caveat', 'Segoe Print', 'Bradley Hand', cursive";

function caveatFontFaceCss() {
  const files = [
    'caveat-latin-wght-normal.woff2',
    'caveat-latin-ext-wght-normal.woff2',
    'caveat-cyrillic-wght-normal.woff2',
    'caveat-cyrillic-ext-wght-normal.woff2'
  ];
  const rules = [];
  for (const file of files) {
    const filePath = path.join(ROOT, 'fonts', file);
    if (!fs.existsSync(filePath)) continue;
    const base64 = fs.readFileSync(filePath).toString('base64');
    for (const weight of [400, 600, 700]) {
      rules.push(`@font-face { font-family: 'Caveat'; font-style: normal; font-weight: ${weight};`
        + ` font-display: block; src: url(data:font/woff2;base64,${base64}) format('woff2'); }`);
    }
  }
  return rules.join('\n');
}

const ASSET_CACHE = new Map();

function assetDataUri(relativePath, mime) {
  const file = path.join(ROOT, relativePath);
  if (!ASSET_CACHE.has(file)) {
    if (!fs.existsSync(file)) return '';
    ASSET_CACHE.set(file, `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`);
  }
  return ASSET_CACHE.get(file);
}

const iconUri = (name) => assetDataUri(`images/icons/${name}.png`, 'image/png');
function illustrationUri(name) {
  const svg = `images/illustrations/${name}.svg`;
  if (fs.existsSync(path.join(ROOT, svg))) return assetDataUri(svg, 'image/svg+xml');
  return assetDataUri(`images/illustrations/${name}.png`, 'image/png');
}

const ARTICLE_ILLUSTRATIONS = {
  editor_letter: 'editor-letter-fall',
  wonder_column: 'wonder-reflecting',
  debatable_relatable: 'debatable-run',
  mind_matters: 'mind-matters-read',
  if_you_were: 'if-you-were-sit',
  grammar_made_cosy: 'grammar-dance',
  life_with_without: 'idioms-jump',
  greatest_quotes: 'quotes-read',
  cultural_salon: 'culinary-calm',
  thematic_crossword: 'crossword-sit',
  culinary_salon: 'culinary-chef'
};

function illustrationFor(post) {
  if (post.section === 'words_desk' && /top-100/i.test(post.slug) && !/semantic|sémantique|мастер-список/i.test(post.title || '')) return 'top-100-phone';
  return ARTICLE_ILLUSTRATIONS[post.section] || '';
}

function articleDoodleHtml(post) {
  // A text-heavy piece that already fills its page loses the closing doodle:
  // the figure cannot split, so it pushes the last paragraph onto a blank sheet.
  if (post.printDoodle === false) return '';
  const name = illustrationFor(post);
  if (!name) return '';
  const wide = name === 'wonder-reflecting' ? ' article-doodle--wonder' : '';
  return `<figure class="article-doodle${wide}" aria-hidden="true"><img src="${illustrationUri(name)}" alt=""></figure>`;
}

function articleBodyHtml(post, volume) {
  const html = renderBlocks(post, volume);
  if (post.presentation === 'handwritten-facsimile') return inlineArticleImages(html);
  const doodle = articleDoodleHtml(post);
  if (!doodle) return inlineArticleImages(html);
  // The 100-word master list runs for many pages, so its landscape doodle belongs beside
  // the opening spread; placing it at the end would leave a sheet holding only the image.
  if (post.section === 'words_desk' && /top-100/i.test(post.slug)) {
    const firstEnd = html.indexOf('</p>');
    if (firstEnd > 0) return inlineArticleImages(`${html.slice(0, firstEnd + 4)}${doodle}${html.slice(firstEnd + 4)}`);
    return inlineArticleImages(`${doodle}${html}`);
  }
  // The wonder column closes on its research box; the doodle belongs beneath it,
  // filling the lower half of the questions page rather than interrupting the box.
  if (post.section === 'wonder_column') return inlineArticleImages(`${html}${doodle}`);
  // Otherwise place the doodle before the closing paragraph so a full page hands the
  // overflow to text, not to a sheet containing nothing but the illustration.
  const anchor = html.lastIndexOf('<p');
  return inlineArticleImages(anchor > 0 ? `${html.slice(0, anchor)}${doodle}${html.slice(anchor)}` : `${html}${doodle}`);
}

const HEADING_ICONS = [
  { icon: 'eye', rx: /^(watch for|à regarder|смотреть)$/i },
  { icon: 'headphones', rx: /^(listen for|à écouter|слушать)$/i },
  { icon: 'book-open', rx: /^(read for|à lire|читать)$/i },
  { icon: 'microphone', rx: /^(discuss|talk about it|parlons-en|parlez-en|поговорим|обсудите)$/i },
  { icon: 'pencil', rx: /^(write it|écrivez|напишите)$/i }
];

function addIconClass(attrs, classes) {
  if (/class="/.test(attrs)) return attrs.replace(/class="([^"]*)"/, `class="$1 ${classes}"`);
  return `${attrs} class="${classes}"`;
}

function decorateArticleHtml(html) {
  let out = html.replace(/<h([2-4])([^>]*)>([^<]*)<\/h\1>/g, (match, tag, attrs, text) => {
    const label = text.trim();
    const found = HEADING_ICONS.find((entry) => entry.rx.test(label));
    if (!found) return match;
    return `<h${tag}${addIconClass(attrs, `icon-head icon-${found.icon}`)}>${text}</h${tag}>`;
  });
  out = out.replace(/<strong>(Talk about it|Parlons-en|Parlez-en|Поговорим|Обсудите|Say it|Dites-le|Скажите|Write it|Écrivez|Напишите):<\/strong>/gi,
    (match, label) => {
      const icon = /^(say it|dites-le|скажите)$/i.test(label) ? 'microphone'
        : /^(write it|écrivez|напишите)$/i.test(label) ? 'pencil'
          : 'microphone';
      return `<strong class="icon-head icon-${icon}">${label}:</strong>`;
    });
  return out;
}

const LEGEND_LABELS = {
  en: {
    title: 'How to read this issue',
    say: 'Say it', listen: 'Listen (soon)', write: 'Write it',
    words: 'Words to take away', research: 'Research question',
    didYouKnow: 'Did you know', definition: 'Working definition',
    note: 'Level badge: one dot = A (easy), two = B (medium), three = C (hard). Highlighted words are explained before each article and indexed at the back.'
  },
  fr: {
    title: 'Comment lire ce numéro',
    say: 'Dites-le', listen: 'Écoutez (bientôt)', write: 'Écrivez',
    words: 'Mots à emporter', research: 'Question de recherche',
    didYouKnow: 'Le saviez-vous', definition: 'Définition de travail',
    note: 'Niveau\u00A0: un point = A (facile), deux = B (moyen), trois = C (difficile). Les mots surlignés sont expliqués avant chaque article et indexés à la fin.'
  },
  ru: {
    title: 'Как читать этот номер',
    say: 'Скажите', listen: 'Слушайте (скоро)', write: 'Напишите',
    words: 'Слова, которые стоит забрать', research: 'Вопрос для исследования',
    didYouKnow: 'А вы знали', definition: 'Рабочее определение',
    note: 'Уровень: одна точка = A (просто), две = B (средне), три = C (сложно). Выделенные слова объяснены перед каждой статьёй и собраны в указателе в конце.'
  }
};

function proofArtCss() {
  const icon = (name, size = '3.8mm') => `content:"";display:inline-block;width:${size};height:${size};`
    + `flex:0 0 ${size};background:url("${iconUri(name)}") center/contain no-repeat;`;
  return `
.article-level-row {
  display: flex; align-items: center; gap: 7mm; flex-wrap: wrap;
  margin: 1.5mm 0 0; font-family: __PROOF_SANS__;
}
.level-pill {
  display: inline-flex; align-items: center; gap: 2.4mm;
  border: .7pt solid var(--proof-teal); border-radius: 999px;
  padding: 1.1mm 3.2mm; color: var(--proof-teal);
  font-size: 6.6pt; font-weight: 500; letter-spacing: .08em;
}
.level-dots { display: inline-flex; gap: 1.1mm; }
.level-dot { width: 1.4mm; height: 1.4mm; border-radius: 50%; background: var(--proof-teal); }
.level-dot.is-empty { background: transparent; border: .5pt solid var(--proof-teal); }
.article-byline, .article-readtime {
  font-size: 6.4pt; font-weight: 500; letter-spacing: .12em;
  text-transform: uppercase; color: var(--proof-muted);
}
.article-body > h2.editorial-heading { color: var(--proof-ink); }
.article-doodle {
  break-inside: avoid; page-break-inside: avoid;
  width: 58mm; max-width: 72%; margin: 5mm 0 0 auto;
}
.article-doodle img { display: block; width: 100%; height: auto; }
.article-doodle--wonder { width: 76mm; max-width: 100%; }
.dark-opener { position: relative; }
.dark-doodle { position: absolute; right: 22mm; bottom: 22mm; width: 62mm; margin: 0; }
.dark-doodle img { display: block; width: 100%; height: auto; }
.toc-legend-kinds { margin-top: 1.6mm; }
.toc-legend-item.legend-kind { font-weight: 700; }
.toc-legend-item.research-question { color: #5B4B8A; }
.toc-legend-item.did-you-know { color: #8A6410; }
.toc-legend-item.working-definition { color: #4A6330; }
.study-takeaway .study-label, .research-question .gazette-marginalia-title,
.did-you-know .gazette-marginalia-title, .working-definition .gazette-marginalia-title,
.icon-head { display: inline-flex; align-items: center; gap: 2mm; }
.study-takeaway .study-label::before { ${icon('lightbulb', '3.9mm')} }
.research-question .gazette-marginalia-title::before { ${icon('flask', '3.5mm')} }
.did-you-know .gazette-marginalia-title::before { ${icon('eye', '3.5mm')} }
.working-definition .gazette-marginalia-title::before { ${icon('book-open', '3.5mm')} }
.icon-eye::before { ${icon('eye', '3.3mm')} }
.icon-headphones::before { ${icon('headphones', '3.3mm')} }
.icon-book-open::before { ${icon('book-open', '3.3mm')} }
.icon-microphone::before { ${icon('microphone', '3.3mm')} }
.icon-pencil::before { ${icon('pencil', '3.3mm')} }
.icon-lightbulb::before { ${icon('lightbulb', '3.3mm')} }
.icon-flask::before { ${icon('flask', '3.3mm')} }
.part-seam {
  margin: 0 0 9mm; padding: 0 0 6mm;
  border-bottom: .6pt solid var(--proof-rule);
  break-inside: avoid; break-before: page;
}
.part-seam-kicker {
  font-family: __PROOF_SANS__; font-size: 6.6pt; font-weight: 500; letter-spacing: .18em;
  text-transform: uppercase; color: var(--proof-teal); margin: 0 0 2mm;
}
.part-seam-title {
  font-family: __PROOF_SERIF__; font-size: 27pt; line-height: 1.02;
  color: var(--proof-ink); margin: 0 0 3.5mm;
}
.part-seam-note {
  font-family: __PROOF_SERIF__; font-style: italic; font-size: 10pt; line-height: 1.45;
  color: var(--proof-muted); margin: 0; max-width: 150mm;
}
.toc-legend {
  margin-top: 3mm; padding-top: 2.5mm; border-top: .8pt solid var(--proof-rule);
  break-inside: avoid;
}
.toc-legend-title {
  font-family: __PROOF_SANS__; font-size: 6.2pt; font-weight: 500;
  letter-spacing: .16em; text-transform: uppercase; color: var(--proof-teal);
  margin: 0 0 3mm;
}
.toc-legend-items { display: flex; flex-wrap: wrap; gap: 2.4mm 7mm; align-items: center; }
.toc-legend-item {
  display: inline-flex; align-items: center; gap: 1.8mm;
  font-family: __PROOF_SANS__; font-size: 6.4pt; color: var(--proof-ink);
}
.toc-legend-note {
  font-family: __PROOF_SERIF__; font-style: italic; font-size: 8.2pt;
  line-height: 1.4; color: var(--proof-muted); margin: 2.5mm 0 0; max-width: 175mm;
}
/* French titles run longer than the English ones; tighten the contents so the legend
   stays on the same page instead of becoming a page of its own. */
html[lang="fr"] .contents-page { padding-top: 12mm; }
html[lang="fr"] .contents-title { font-size: 38pt; }
html[lang="fr"] .contents-intro { font-size: 11.5pt; margin-bottom: 4mm; }
html[lang="fr"] .toc-item { padding: .9mm 0; }
html[lang="fr"] .toc-title { font-size: 9.1pt; line-height: 1.08; }
html[lang="fr"] .toc-legend { margin-top: 4mm; padding-top: 3mm; }
html[lang="fr"] .toc-legend-note { font-size: 7.4pt; line-height: 1.3; }
html[lang="fr"] .article-doodle { width: 50mm; }
/* The French letter runs longer than the English one; a touch smaller keeps the
   signature on the sheet instead of leaving it alone on the next page. */
html[lang="fr"] .page.article.handwritten-letter .article-body { font-size: 16pt; line-height: 1.3; }
html[lang="fr"] .page.article.handwritten-letter .article-doodle { width: 34mm; }
html[lang="fr"] .article-doodle--wonder { width: 66mm; }
.notes-page { padding-top: 16mm; }
.notes-page .wi-title, .word-index .wi-title { color: var(--proof-ink); }
.note-lines { margin-top: 7mm; }
.note-line { height: 8.8mm; border-bottom: .5pt solid #CDE9E1; }
.colophon-section { margin: 0 0 5mm; }
.colophon-section h3 {
  margin: 0 0 2mm; padding-bottom: 1.4mm; border-bottom: .5pt solid var(--proof-rule);
}
.colophon-copy {
  font-family: __PROOF_SERIF__; font-size: 9.4pt; line-height: 1.42;
  color: var(--proof-ink); margin: 0;
}
.colophon-logo { width: 44mm; height: auto; display: block; margin-top: 8mm; }
.page.back-cover { position: relative; }
.back-logo { width: 44mm; height: auto; display: block; margin: 0 auto 10mm; }
.back-brand {
  font-family: __PROOF_DISPLAY__; font-weight: 500; font-size: 30pt;
  line-height: 1; letter-spacing: -.015em; color: var(--proof-cream);
}
.back-issue {
  font-family: __PROOF_SANS__; font-size: 6.4pt; font-weight: 500;
  letter-spacing: .22em; text-transform: uppercase; color: var(--proof-gold);
  margin: 5mm 0 0;
}
.back-url {
  position: absolute; left: 19mm; right: 19mm; bottom: 16mm;
  font-family: __PROOF_SANS__; font-size: 6pt; font-weight: 500;
  letter-spacing: .16em; text-transform: uppercase; color: var(--proof-mint);
}
`;
}

function printCss(lang) {
  const serif = MULTISCRIPT_LANGS.has(lang) ? MULTISCRIPT_SERIF_STACK : LATIN_SERIF_STACK;
  const display = lang === 'ru' ? PROOF_SERIF_STACK : PROOF_DISPLAY_STACK;
  const base = PRINT_CSS
    .replaceAll('#A2532F', '#0F6E56')
    .replaceAll('#1E1A17', '#1F2333')
    .replaceAll('#8A7A6D', '#6B6B66')
    .replaceAll('#D9CFC4', '#D8E3DF')
    .replaceAll('#FAF7F2', '#F9F6F2')
    .replaceAll('#F4EFE8', '#EDF7F3')
    .replaceAll('#4A3E35', '#3A3F4A')
    .replaceAll('#6B5B4E', '#6B6B66');
  return base.replaceAll('__SERIF__', serif).replaceAll('__SANS__', SANS_STACK)
    + (PROOF_CSS + proofArtCss())
      .replaceAll('__PROOF_SERIF__', PROOF_SERIF_STACK)
      .replaceAll('__PROOF_DISPLAY__', display)
      .replaceAll('__PROOF_SANS__', PROOF_SANS_STACK)
      .replaceAll('__PROOF_NUMERAL__', PROOF_NUMERAL_STACK)
      .replaceAll('__PROOF_HAND__', PROOF_HAND_STACK);
}

const PRINT_CSS = `
@page { size: A4; margin: 16mm 18mm 18mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: __SERIF__;
  font-size: 9.5pt; line-height: 1.43; color: #1E1A17;
  background: #fff;
}

/* Reader-only chrome. Everything below is an affordance of the website (buttons,
   flip navigation, audio players, screen-reader captions, "continue on page N" hints
   and the web verb map) and has no meaning on paper. Quiz options are study content,
   so they are restyled as a list instead of hidden. */
.fulllist-btn, .flip-nav, .dog-ear, .podcast-box, .podcast-embed, audio,
.print-running-header, .page-break-hint, .verb-map-container, .sr-only,
.quiz-mark, .quiz-explanation { display: none !important; }

/* The fixed width is the printed text measure (A4 minus the page margins). It keeps
   on-screen measurement identical to the printed layout, which is what lets the
   contents page carry real page numbers. */
.page { width: 174mm; page-break-after: always; break-after: page; }
.page:last-child { page-break-after: auto; break-after: auto; }
/* Articles run on: a piece that ends mid-page hands the rest of the page to the next one,
   instead of leaving three-quarters of a sheet blank. */
.page.article { break-after: auto; page-break-after: auto; }
.page.article + .page.article { margin-top: 10mm; }
.article-head { break-inside: avoid; break-after: avoid; }

/* ---- Running heads and folios ---- */
.mast, .folio {
  display: flex; justify-content: space-between; align-items: baseline; gap: 6mm;
  font-family: __SANS__;
  font-size: 6.8pt; letter-spacing: .14em; text-transform: uppercase;
  color: #8A7A6D;
}
.mast { border-bottom: .6pt solid #D9CFC4; padding-bottom: 2.2mm; margin-bottom: 7mm; }
.mast > span:last-child { text-align: right; }
.folio { border-top: .6pt solid #D9CFC4; padding-top: 2.2mm; margin-top: 6mm; }

/* ---- Base type ---- */
.kicker {
  font-family: __SANS__;
  font-size: 7.2pt; font-weight: 700; letter-spacing: .18em;
  text-transform: uppercase; color: #A2532F; margin: 0 0 2.4mm;
}

/* The department name reads as the club it is: title case, underlined by hand
   on the pages that open a piece. Page furniture (the running-head mast) keeps
   its caps. */

.kicker-club { text-transform: none; }
.kicker .kicker-club, .dark-kicker .kicker-club {
  display: inline-block;
  padding: 0 .4mm 1.2mm;
  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 8' preserveAspectRatio='none'%3E%3Cdefs%3E%3ClinearGradient id='p' x1='0' y1='0' x2='1' y2='0'%3E%3Cstop offset='0' stop-color='%233c3830' stop-opacity='.08'/%3E%3Cstop offset='.1' stop-color='%233c3830' stop-opacity='.6'/%3E%3Cstop offset='.62' stop-color='%233c3830' stop-opacity='.64'/%3E%3Cstop offset='.93' stop-color='%233c3830' stop-opacity='.44'/%3E%3Cstop offset='1' stop-color='%233c3830' stop-opacity='.1'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath d='M1.2 5.4C13 3.9 24 5.9 37 4.8 50 3.7 61 5.7 74 4.6 87 3.5 101 5.5 118.6 4.3' fill='none' stroke='url(%23p)' stroke-width='2' stroke-linecap='round'/%3E%3Cpath d='M22 6.6C38 6 54 6.9 70 6.2 86 5.5 100 6.5 108 6.1' fill='none' stroke='%233c3830' stroke-width='.8' stroke-linecap='round' opacity='.18'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: 0 calc(100% - .1mm);
  background-size: 100% .85mm;
}
.dark-kicker .kicker-club { background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 8' preserveAspectRatio='none'%3E%3Cdefs%3E%3ClinearGradient id='p' x1='0' y1='0' x2='1' y2='0'%3E%3Cstop offset='0' stop-color='%2387d7c4' stop-opacity='.08'/%3E%3Cstop offset='.1' stop-color='%2387d7c4' stop-opacity='.6'/%3E%3Cstop offset='.62' stop-color='%2387d7c4' stop-opacity='.64'/%3E%3Cstop offset='.93' stop-color='%2387d7c4' stop-opacity='.44'/%3E%3Cstop offset='1' stop-color='%2387d7c4' stop-opacity='.1'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath d='M1.2 5.4C13 3.9 24 5.9 37 4.8 50 3.7 61 5.7 74 4.6 87 3.5 101 5.5 118.6 4.3' fill='none' stroke='url(%23p)' stroke-width='2' stroke-linecap='round'/%3E%3Cpath d='M22 6.6C38 6 54 6.9 70 6.2 86 5.5 100 6.5 108 6.1' fill='none' stroke='%2387d7c4' stroke-width='.8' stroke-linecap='round' opacity='.18'/%3E%3C/svg%3E"); }
.kicker-tail { margin-left: 1.1mm; }
h1 { font-size: 30pt; line-height: 1.04; margin: 0 0 5mm; font-weight: 400; letter-spacing: -.012em; }
h2 { font-size: 15pt; line-height: 1.18; margin: 0 0 3.4mm; font-weight: 400; }
h3 { font-size: 10.6pt; margin: 5mm 0 2mm; color: #0F6E56; }
h4 { font-size: 9.6pt; margin: 4mm 0 1.5mm; }
h1, h2, h3, h4 { break-after: avoid; page-break-after: avoid; }
p { margin: 0 0 3.1mm; orphans: 3; widows: 3; }
em { font-style: italic; }
strong { font-weight: 700; }
a { color: inherit; text-decoration: none; }
ul, ol { margin: 0 0 3.1mm; padding-left: 5.5mm; }
li { margin-bottom: 1.3mm; }
hr { border: 0; border-top: .6pt solid #D9CFC4; margin: 5mm 0; }
code { font-family: 'SF Mono', Menlo, monospace; font-size: 8.4pt; background: #F4EFE8; padding: .3mm 1mm; }
img, svg { max-width: 100%; height: auto; }
figure { margin: 5mm 0; }
figcaption { font-family: __SANS__; font-size: 7pt; color: #8A7A6D; margin-top: 1.6mm; }

/* Printed highlights carry meaning (the corrected form in a before/after pair), so
   they stay — but as a warm tint rather than a web highlighter. */
mark { background: #F3E3CC; color: inherit; padding: 0 .08em; }

/* ---- Tables: always full measure, never squeezed into a column ---- */
.table-responsive-container { margin: 4mm 0; }
table { width: 100%; border-collapse: collapse; font-size: 8pt; line-height: 1.34; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: .5pt solid #D9CFC4; padding: 1.5mm 1.8mm; text-align: left; vertical-align: top; }
th { background: #F4EFE8; font-family: __SANS__; font-size: 7.2pt; letter-spacing: .02em; }
td { hyphens: auto; overflow-wrap: break-word; }
caption { caption-side: top; text-align: left; font-family: __SANS__; font-size: 7pt; color: #8A7A6D; padding-bottom: 1.4mm; }
.fulllist-bar {
  display: flex; justify-content: space-between; align-items: baseline;
  font-family: __SANS__; font-size: 7pt; letter-spacing: .14em; text-transform: uppercase;
  color: #A2532F; border-bottom: .9pt solid #1E1A17; padding-bottom: 1.4mm; margin-bottom: 2mm;
}

/* ---- Contents ---- */
.contents-page { display: flex; flex-direction: column; }
.contents-title { font-size: 26pt; margin: 0 0 4mm; }
.contents-intro { font-size: 10.2pt; line-height: 1.5; color: #4A3E35; margin: 0 0 5mm; max-width: 152mm; }
.contents-langs { font-size: 9.4pt; font-style: italic; color: #6B5B4E; margin: -4mm 0 4mm; max-width: 152mm; }
.toc-zone { margin-bottom: 6mm; break-inside: avoid; }
.toc-zone-note { font-size: 9.2pt; font-style: italic; color: #6B5B4E; margin: 1.6mm 0 0; }
.toc-zone-head {
  display: flex; justify-content: space-between; align-items: baseline;
  font-family: __SANS__; font-size: 7.4pt; font-weight: 700;
  letter-spacing: .16em; text-transform: uppercase; color: #A2532F;
  border-bottom: .9pt solid #1E1A17; padding-bottom: 1.4mm; margin-bottom: 1.2mm;
}
.toc-zone-pages { color: #8A7A6D; font-weight: 400; }
.toc-item { display: flex; gap: 4mm; align-items: baseline; padding: 1.4mm 0; border-bottom: .5pt dotted #D9CFC4; }
.toc-sec {
  font-family: __SANS__; font-size: 6.6pt; font-weight: 700;
  letter-spacing: .1em; text-transform: uppercase; color: #0F6E56;
  width: 34mm; flex-shrink: 0;
}
.toc-title { flex: 1; font-size: 9.6pt; }
.toc-pages {
  font-family: __SANS__; font-size: 7.6pt; color: #1E1A17; text-align: right;
  width: 16mm; flex-shrink: 0;
}
.colophon-page { display: flex; flex-direction: column; min-height: 261mm; }
.colophon-title { font-size: 26pt; margin: 0 0 4mm; }
.colophon-lede { font-size: 10.2pt; line-height: 1.5; color: #4A3E35; margin: 0 0 10mm; }
.colophon-list { margin: 0; padding: 0; }
.colophon-list > div { display: grid; grid-template-columns: 55mm 1fr; gap: 6mm; padding: 3mm 0; border-bottom: .5pt dotted #D9CFC4; }
.colophon-list dt { font-family: __SANS__; font-size: 7pt; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #A2532F; }
.colophon-list dd { margin: 0; font-size: 10pt; }
.colophon-foot { margin-top: auto; border-top: .6pt solid #D9CFC4; padding-top: 3mm; font-family: __SANS__; font-size: 6.6pt; line-height: 1.6; letter-spacing: .04em; color: #8A7A6D; }

/* ---- Zone openers: a full page that is mostly air ---- */
.zone-opener { display: flex; flex-direction: column; height: 261mm; }
.zone-open-body {
  display: flex; flex: 1; flex-direction: column; justify-content: center;
  text-align: center; padding: 0 10mm;
}
.zone-open-name { font-size: 34pt; line-height: 1.06; font-weight: 400; margin: 0 0 4mm; }
.zone-open-note { font-size: 11.5pt; font-style: italic; color: #4A3E35; margin: 0 0 7mm; }
.zone-open-count {
  font-family: __SANS__; font-size: 7.2pt; letter-spacing: .16em;
  text-transform: uppercase; color: #8A7A6D;
}

/* ---- Articles: a two-column magazine grid ---- */
/* Zone openers, the contents page and the appendix open on a fresh page; articles run on. */
.article { break-before: auto; }
.article.print-new-page { break-before: page; page-break-before: always; }
.page:not(.article) { break-before: page; }
.article-head { border-bottom: 1.6pt solid #1E1A17; padding-bottom: 3.2mm; margin-bottom: 5mm;
  break-after: avoid; break-inside: avoid; }
.article-meta {
  font-family: __SANS__; font-size: 6.8pt; letter-spacing: .12em;
  text-transform: uppercase; color: #8A7A6D; margin-top: 2mm;
}
.dek { font-size: 11.4pt; line-height: 1.42; color: #4A3E35; font-style: italic; margin: 0 0 4mm; }
.editorial-heading { color: #0F6E56; }
.article-body { column-count: 2; column-gap: 7mm; text-align: justify; hyphens: auto; }
.article-body > * { break-inside: auto; }
.long-read .article-body { column-count: 2; }
/* A subhead at the foot of a column that continues in the next one reads as a mistake. */
.article-body h2, .article-body h3, .article-body h4 { break-after: avoid; }
.article-body > h2 { column-span: all; margin-top: 5mm; }
.article-body li { break-inside: avoid; }

/* A table that flows from the bottom of the left column to the top of the right one reads
   out of order, so any block carrying a table spans the gutter whatever its wrapper. */
.article-body > .print-wide,
.article-body > .list-section { column-span: all; }

/* Wide furniture spans the gutter; prose keeps its two-column measure. */
.article-body > .gazette-pullquote,
.article-body > blockquote.gazette-pullquote,
.article-body > .table-responsive-container,
.article-body > .gazette-figure,
.article-body > .gazette-quiz-card,
.article-body > .mc,
.article-body > .vcard,
.article-body > .instead-try-spread,
.article-body > .cosy-fig,
.article-body > .fulllist-bar,
.article-body > .ba,
.article-body > .flow,
.article-body > .flow3,
.article-body > .cards-grid,
.article-body > .chains-grid,
.article-body > .warning-callout,
.article-body > .verb-fan,
.article-body > .verb-head,
.article-body > .level-up,
.article-body > .exam-method,
.article-body > .word-chain:not(.word-chain--inline),
.article-body > .chain-section-heading,
.article-body > .chain-section-lede { column-span: all; }

/* ---- Verb fan: a verb at the top right with one wire to each everyday job ---- */
.verb-fan { margin: 2mm 0; break-inside: avoid; page-break-inside: avoid; }
.verb-head { margin: 2.4mm 0 .2mm; }
.verb-fan--no-head { margin-top: .8mm; }
.verb-fan-head {
  display: flex; flex-wrap: wrap; align-items: baseline;
  gap: .2mm 1.2mm; padding-bottom: 1.6mm; margin-bottom: 1.4mm;
  border-bottom: .5pt dotted #D9CFC4;
}
.verb-fan-verb {
  font-family: __PROOF_DISPLAY__; font-size: 17pt; font-weight: 700;
  line-height: 1; color: #0F6E56;
}
.verb-fan-sep {
  font-family: __PROOF_DISPLAY__; font-size: 17pt; font-weight: 700;
  line-height: 1; color: #0F6E56;
}
.verb-fan-translations { font-size: 9.4pt; line-height: 1.35; color: #1E1A17; }
.verb-fan-anchor {
  position: absolute; top: -.4mm; right: 1mm; z-index: 2;
  padding: 0 1mm 1mm 2mm;
  font-family: __PROOF_DISPLAY__; font-size: 13pt; font-weight: 700; line-height: 1;
  color: #0F6E56; background: #FFFDF8;
}
.vf-word { font-style: italic; }
.vf-comma { font-style: normal; }
.verb-fan-body { position: relative; }
.verb-fan-wires { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.verb-fan-wires path {
  fill: none; stroke: #0F6E56; stroke-width: 1.4; stroke-linecap: round;
  vector-effect: non-scaling-stroke;
}
.verb-fan-wires .vf-wire-ghost { stroke-width: .6; opacity: .28; }
.verb-fan-items { position: relative; z-index: 1; margin: 0; padding: 0; list-style: none; }
.vf-item {
  height: 10.4mm; display: grid; grid-template-columns: 27mm minmax(0, 1fr);
  align-items: center; column-gap: 1.6mm; padding-right: 24%;
}
.vf-label {
  font-family: __SANS__; font-size: 6.2pt; font-weight: 700; letter-spacing: .08em;
  text-transform: uppercase; color: #0F6E56; white-space: nowrap; text-align: right;
}
.vf-example { font-size: 9pt; line-height: 1.2; color: #1E1A17; text-align: left; }

/* ---- Level up: optional B1–C1 precision, kept out of the A1–A2 core ---- */
.level-up {
  margin: 4mm 0; padding: 3mm 3.2mm 2.6mm;
  border: .5pt solid #D5E6DF; border-left: 2.5pt solid #0F6E56;
  border-radius: 1.4mm; background: #F5FBF8;
  break-inside: avoid; page-break-inside: avoid;
}
.level-up-head {
  display: flex; align-items: baseline; justify-content: space-between;
  gap: 1mm 4mm; padding-bottom: 1.4mm; margin-bottom: 1.8mm;
  border-bottom: .5pt dotted #CFE4DC;
}
.level-up-kicker {
  font-family: __SANS__; font-size: 6pt; font-weight: 700; letter-spacing: .1em;
  text-transform: uppercase; color: #5F7A70;
}
.level-up-title {
  margin: 0; font-family: __PROOF_DISPLAY__; font-size: 12pt; font-weight: 700;
  line-height: 1; color: #0F6E56;
}
.level-up-intro { margin: 0 0 1.6mm; font-size: 7.6pt; line-height: 1.35; color: #4B5C55; }
.level-up-rows { display: flex; flex-direction: column; }
.lu-row {
  display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: .8mm 3mm; padding: 1.8mm 0; border-top: .4pt dotted #D5E6DF;
}
.lu-row:first-child { border-top: 0; }
.lu-swap { display: flex; flex-wrap: wrap; align-items: baseline; gap: .5mm 1.2mm; }
.lu-source { font-size: 7.4pt; color: #5F6B66; }
.lu-arrow { color: #0F6E56; font-weight: 700; }
.lu-move { font-size: 8.2pt; font-weight: 700; color: #1E1A17; }
.lu-level {
  display: inline-block; margin-left: 1mm; padding: 0 .8mm;
  border: .45pt solid #9CC9BA; border-radius: .6mm;
  font-family: __SANS__; font-size: 5.6pt; font-weight: 700; letter-spacing: .06em;
  vertical-align: .1em; color: #0F6E56;
}
.lu-detail { display: flex; flex-direction: column; gap: .5mm; }
.lu-note {
  font-size: 6.1pt; font-weight: 700; letter-spacing: .06em;
  text-transform: uppercase; color: #7B8B84;
}
.lu-example { font-size: 7.4pt; line-height: 1.25; color: #3D4A44; font-style: italic; }
.lu-exam {
  margin: 2mm 0 0; padding-top: 1.6mm; border-top: .45pt solid #CFE4DC;
  font-size: 7pt; line-height: 1.35; color: #3D4A44;
}
.lu-exam-label {
  margin-right: .8mm; font-weight: 700; text-transform: uppercase; letter-spacing: .06em;
  font-size: 5.8pt; color: #8A6410;
}

.exam-method {
  margin: 3mm 0 4mm; padding: 2.2mm 2.6mm;
  border-left: 2pt solid #B9AE9F; background: #FBF8F2;
  font-size: 8pt; line-height: 1.4; color: #4B4238;
}
.exam-method strong { color: #1E1A17; }

/* ---- Word chain: one sequence of words in parallel languages ---- */
.word-chain {
  margin: 2.5mm 0; padding: 2.2mm 2.6mm 2mm;
  border: .5pt solid #D9CFC4; border-radius: 1.6mm; background: #FFFDF8;
  break-inside: avoid; page-break-inside: avoid;
}
.word-chain-title {
  margin: 0 0 1.8mm; font-family: __PROOF_DISPLAY__; font-size: 10pt; font-weight: 700;
  line-height: 1.2; color: #0F6E56;
}
.word-chain-rows { display: flex; flex-direction: column; gap: 1mm; }
.wc-row {
  display: grid; grid-template-columns: 24mm minmax(0, 1fr);
  align-items: baseline; gap: 2mm;
}
.wc-lang {
  font-family: __SANS__; font-size: 5.6pt; font-weight: 700; letter-spacing: .05em;
  text-transform: uppercase; color: #0F6E56; white-space: nowrap;
}
.wc-lang-code { display: none; }
.wc-line { display: flex; align-items: baseline; min-width: 0; }
.wc-word { flex: 1 1 0; min-width: 0; font-size: 8.6pt; line-height: 1.3; color: #1E1A17; }
.wc-row--head .wc-word { font-weight: 700; }
.wc-arrow { flex: 0 0 4mm; text-align: center; font-size: 8pt; font-weight: 600; color: #0F6E56; }
.word-chain-caption { margin: 1.6mm 0 0; font-size: 7pt; line-height: 1.35; color: #6B6560; }
/* Inline chains are the 100-row master list: two cards per page column, no box. */
.word-chain--inline {
  margin: 0 0 2.6mm; padding: 0 0 2.2mm; border: 0; border-bottom: .4pt solid #E4DCD2;
  border-radius: 0; background: transparent;
}
.word-chain--inline .wc-row { grid-template-columns: 15mm minmax(0, 1fr); gap: 1.2mm; }
.word-chain--inline .wc-lang { font-size: 5pt; letter-spacing: .04em; }
.word-chain--inline .wc-line { flex-wrap: wrap; row-gap: .4mm; }
.word-chain--inline .wc-word { flex: 0 1 auto; font-size: 7.4pt; line-height: 1.28; }
.word-chain--inline .wc-arrow { flex: 0 0 2.6mm; font-size: 7pt; }

/* ---- Culinary Salon: one recipe per page, origin language | edition language ---- */
/* Each recipe is emitted on its own .page, so the sheet break is structural, not a
   break-before that multicol may drop. Inside it the body is one column and the recipe
   paints its own two sides. */
.page.recipe-page { break-before: page; page-break-before: always; }
.recipe-page .article-body { column-count: 1; text-align: left; }
.recipe { column-span: all; }
.recipe-head { border-bottom: 1pt solid #C9BFB4; padding-bottom: 2.5mm; margin-bottom: 4mm; break-after: avoid; }
.recipe-langs {
  font-family: __SANS__; font-size: 6.8pt; letter-spacing: .12em; text-transform: uppercase;
  color: #993C1D; margin: 0 0 1.5mm;
}
.recipe-arrow { opacity: .55; }
.recipe-title { font-size: 15pt; line-height: 1.15; margin: 0; color: #1E1A17; }
.recipe-cols { display: grid; grid-template-columns: 1fr 1fr; column-gap: 7mm; align-items: start; }
.recipe-cols--single { grid-template-columns: 1fr; }
.recipe-col--origin { padding-right: 7mm; border-right: .5pt solid #C9BFB4; }
.recipe-cols--single .recipe-col--origin { border-right: 0; padding-right: 0; }
.recipe-col h2, .recipe-col h3, .recipe-col h4,
.recipe-footer h2, .recipe-footer h3, .recipe-footer h4 {
  font-family: __SANS__; font-size: 6.8pt; letter-spacing: .12em; text-transform: uppercase;
  color: #8A7A6D; margin: 3mm 0 1.5mm; break-after: avoid;
}
.recipe-col > :first-child, .recipe-footer > :first-child { margin-top: 0; }
.recipe-col ul, .recipe-col ol, .recipe-footer ul, .recipe-footer ol {
  margin: 0 0 2mm; padding-left: 4mm; font-size: 9pt; line-height: 1.45;
}
.recipe-col li, .recipe-footer li { margin-bottom: 1mm; break-inside: avoid; }
.recipe-footer { margin-top: 4mm; padding-top: 3mm; border-top: .5pt solid #C9BFB4; column-span: all; }

/* ---- Drop cap ---- */
.gazette-drop-cap::first-letter {
  float: left;
  font-size: 3.15em;
  line-height: .82;
  padding: .07em .1em 0 0;
  font-weight: 700;
  color: #A2532F;
}
.gazette-drop-cap::first-line { font-variant: small-caps; letter-spacing: .02em; }

/* ---- Pull quotes ---- */
.gazette-pullquote, blockquote.gazette-pullquote {
  border: 0;
  border-top: .9pt solid #1E1A17;
  border-bottom: .9pt solid #1E1A17;
  margin: 7mm 0;
  padding: 4.5mm 0;
  font-size: 16pt;
  line-height: 1.28;
  font-style: italic;
  color: #1E1A17;
  text-align: center;
  break-inside: avoid;
}
.gazette-pullquote p { margin: 0; }
.gazette-pullquote cite {
  display: block;
  margin-top: 2.6mm;
  font-family: __SANS__;
  font-size: 6.8pt;
  font-style: normal;
  letter-spacing: .16em;
  text-transform: uppercase;
  color: #8A7A6D;
}

/* ---- Example boxes, marginalia ---- */
.gazette-example-box, .gazette-marginalia, .example, .culture-bite {
  border: .5pt solid #D9CFC4; background: #FAF7F2;
  padding: 2.8mm 3.2mm; margin: 3.4mm 0;
  font-size: 8.8pt; break-inside: avoid;
}
.example-target { display: block; font-weight: 700; font-size: 10pt; margin-bottom: 1mm; }
.example-gloss { margin: 0 0 1.2mm; }
.example-context { margin: 0; font-size: 8pt; color: #6B5B4E; font-style: italic; }
.gazette-marginalia-title {
  font-family: __SANS__; font-size: 7pt; font-weight: 700; letter-spacing: .14em;
  text-transform: uppercase; color: #6B5B4E; margin-bottom: 1.4mm;
}
/* A marginal note is labelled, and the label says what kind of note it is. Each kind
   gets its own ink so the reader knows before reading: violet asks, sky tells, sage
   defines, and the plain terracotta note stays for everything else. */
.gazette-marginalia { background: #F7F5F2; border-color: #DCD5CB; }
.gazette-marginalia.research-question { background: #F4F1F8; border-color: #CFC3E0; border-left: 1.4pt solid #6B5B95; }
.gazette-marginalia.research-question .gazette-marginalia-title { color: #5B4B8A; }
.gazette-marginalia.did-you-know { background: #FBF3E1; border-color: #E7D3A8; border-left: 1.4pt solid #A97B12; }
.gazette-marginalia.did-you-know .gazette-marginalia-title { color: #8A6410; }
.gazette-marginalia.working-definition { background: #EFF4E6; border-color: #CDDABC; border-left: 1.4pt solid #5A7538; }
.gazette-marginalia.working-definition .gazette-marginalia-title { color: #4A6330; }
.marginalia-body { margin: 0; }

/* ---- Lexicon cards (the A1 vocabulary chains) ---- */
.lex-card {
  border-left: 1.6pt solid #0F6E56; padding: 1mm 0 1mm 2.6mm; margin: 1.2mm 0;
  break-inside: avoid; text-align: left;
}
.lex-theme {
  display: block; font-family: __SANS__; font-size: 6.4pt; font-weight: 700;
  letter-spacing: .13em; text-transform: uppercase; color: #8A7A6D; margin-bottom: .8mm;
}
.lex-pair {
  display: flex; flex-wrap: wrap; align-items: baseline; justify-content: flex-start;
  gap: 0 1.4mm; line-height: 1.35; text-align: left;
  /* The source sets 1.1rem inline on these pairs; the print measure is narrower. */
  font-size: 9.2pt !important;
}
.lex-pair span { font-size: inherit !important; }
.lex-arrow { color: #A2532F !important; font-size: 8pt; }
.lex-ex { font-size: 8pt; font-style: italic; color: #6B5B4E; margin-top: .8mm; text-align: left; }

/* ---- The source's "14 Official Languages Edition" banner, as a boxed opener ---- */
.august-issue-banner {
  column-span: all; display: flex; gap: 5mm; align-items: baseline;
  border-top: .9pt solid #1E1A17; border-bottom: .5pt solid #D9CFC4;
  padding: 2.4mm 0 2.6mm; margin: 0 0 4.5mm;
}
.august-banner-badge {
  flex: 0 0 52mm; font-family: __SANS__; font-size: 6.2pt; font-weight: 700;
  letter-spacing: .12em; text-transform: uppercase; color: #A2532F;
}
.august-banner-content { flex: 1; }
.august-banner-content h4 { font-family: __SERIF__; font-size: 9.8pt; font-weight: 500; margin: 0 0 .9mm; }
.august-banner-content p { margin: 0; font-size: 8.4pt; line-height: 1.45; }

/* A subhead that follows a full-width table needs air above it, or it reads as a caption. */
.article-body .print-wide + h2, .article-body .print-wide + h3,
.article-body table + h2, .article-body table + h3 { margin-top: 5mm; }

/* ---- Quiz: printed as a lettered list, answers never shown ---- */
.gazette-quiz-card { border: .6pt solid #D9CFC4; padding: 3.2mm 3.4mm; margin: 4mm 0; break-inside: avoid; }
.quiz-question {
  font-size: 9.6pt; margin: 0 0 2mm; color: #1E1A17;
  display: flex; gap: 2mm; align-items: baseline;
}
.quiz-question::before {
  content: ""; width: 2.2mm; height: 2.2mm; flex-shrink: 0;
  background: #A2532F; display: inline-block; transform: translateY(-.4mm);
}
/* Chromium draws no ::marker on a <button>, so the letters come from a counter with a
   hanging indent: the answer text wraps under itself, not under the letter. */
.quiz-options-list { counter-reset: quiz-option; margin: 0; padding: 0; }
.quiz-option-btn {
  display: list-item; list-style: none; counter-increment: quiz-option;
  text-align: left; border: 0; background: none;
  padding: 0 0 0 6mm; text-indent: -6mm;
  margin: 0 0 1.5mm; font: inherit; font-size: 9.2pt; line-height: 1.35;
}
.quiz-option-btn::before {
  content: counter(quiz-option, upper-alpha) ".";
  display: inline-block; width: 6mm; text-indent: 0;
  font-family: __SANS__; font-weight: 700; color: #A2532F;
}

/* ---- Saturday Mistakes card ---- */
.mc { border: .7pt solid #1E1A17; padding: 3.4mm 3.6mm; margin: 5mm 0; }
.mc-head { display: flex; gap: 3mm; align-items: baseline; margin-bottom: 2.6mm; }
.mc-num {
  font-family: __SANS__; font-size: 7pt; font-weight: 700; letter-spacing: .12em;
  color: #A2532F;
}
.mc-title { margin: 0; font-size: 11pt; color: #1E1A17; }
.mc-compare { display: flex; gap: 3mm; margin-bottom: 2.6mm; break-inside: avoid; }
.mc-side { flex: 1; border-top: 1.4pt solid; padding-top: 1.6mm; }
.mc-wrong { border-color: #A2532F; }
.mc-right { border-color: #0F6E56; }
.mc-label {
  display: block; font-family: __SANS__; font-size: 6.6pt; font-weight: 700;
  letter-spacing: .14em; text-transform: uppercase; margin-bottom: 1mm;
}
.mc-wrong .mc-label { color: #A2532F; }
.mc-right .mc-label { color: #0F6E56; }
.mc-sentence { margin: 0; font-size: 9.4pt; }
.mc-why, .mc-rule { font-size: 8.8pt; margin: 0 0 1.6mm; }
.mc-more { font-size: 8.8pt; }
.mc-more-label {
  display: block; font-family: __SANS__; font-size: 6.6pt; letter-spacing: .12em;
  text-transform: uppercase; color: #8A7A6D; margin-bottom: .8mm;
}
.mc-more ul { margin: 0; padding-left: 4.5mm; }
.mc-turn { margin-top: 2.4mm; }
.mc-turn-label {
  display: block; font-family: __SANS__; font-size: 6.6pt; letter-spacing: .12em;
  text-transform: uppercase; color: #8A7A6D; margin-bottom: 1.2mm;
}

/* ---- Verb cards (top-10 synonym guides) ---- */
.vcard { border-top: 1.4pt solid #1E1A17; padding-top: 2.4mm; margin: 6mm 0; }
.vcard-head { display: flex; gap: 3mm; align-items: baseline; margin-bottom: 2.4mm; }
.vcard-num { font-family: __SANS__; font-size: 7pt; font-weight: 700; color: #A2532F; }
.vcard-title { margin: 0; font-size: 15pt; color: #1E1A17; }
.vcard-sub { margin: 0; font-size: 8.8pt; font-style: italic; color: #4A3E35; }
.vrows { list-style: none; margin: 0; padding: 0; }
.vrow {
  display: grid; grid-template-columns: 34mm 1fr; gap: 2mm 4mm;
  padding: 2mm 0; border-top: .4pt solid #E5DCD1; break-inside: avoid;
}
.vrow-meaning {
  font-family: __SANS__; font-size: 7pt; font-weight: 700; letter-spacing: .06em;
  text-transform: uppercase; color: #6B5B4E; grid-row: span 2;
}
.vrow-verbs { display: flex; flex-wrap: wrap; gap: 1.4mm; }
.vtag {
  display: inline-block; font-family: __SANS__; font-size: 7.4pt; font-weight: 600;
  padding: .4mm 1.6mm; border: .4pt solid #D9CFC4; border-radius: 1mm; color: #1E1A17;
}
.vtag.is-work { border-color: #0F6E56; color: #0F6E56; }
.vtag.is-formal { border-color: #A2532F; color: #A2532F; }
.vtag.is-stretch { border-style: dashed; }
.vrow-ex { font-size: 8.8pt; }
.ex-from { color: #6B5B4E; }
.ex-arrow { color: #A2532F; margin: 0 1.4mm; }
.vrow-note { grid-column: 2; font-size: 8.2pt; color: #4A3E35; }

/* ---- Word chains / lexicon cards ---- */
.chains-grid {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 2.4mm 5mm; margin: 4mm 0;
}
.article-body > .domain-section { column-span: all; }
.cards-grid {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 2.6mm 5mm; margin: 4mm 0;
}
.sec-head { display: flex; align-items: baseline; justify-content: space-between; gap: 4mm; }
.sec-head h2 { margin: 0 0 1.5mm; }
.cat-badge {
  font-family: __SANS__; font-size: 6.6pt; letter-spacing: .14em; text-transform: uppercase;
  color: #8A7A6D; white-space: nowrap;
}
.chain-card, .lex-card {
  border-top: .7pt solid #D9CFC4; padding-top: 1.8mm; break-inside: avoid;
}
.chain-head { display: flex; justify-content: space-between; gap: 2mm; font-family: __SANS__; font-size: 6.8pt; letter-spacing: .1em; text-transform: uppercase; color: #A2532F; }
.chain-badge { color: #8A7A6D; }
.chain-body { font-size: 9pt; margin-top: 1mm; }
.chain-rel { color: #A2532F; }
.chain-translations {
  margin-top: 1.4mm;
  padding-top: 1mm;
  border-top: .4pt dashed #D9CFC4;
}
.chain-translations .wc-row {
  grid-template-columns: 12mm minmax(0, 1fr);
  gap: 1mm;
  align-items: baseline;
}
.chain-translations .wc-lang { font-size: 5.4pt; letter-spacing: .05em; }
.chain-translations .wc-line { flex-wrap: wrap; row-gap: .2mm; }
.chain-translations .wc-word { flex: 0 1 auto; font-size: 7.1pt; line-height: 1.25; }
.chain-translations .wc-arrow { flex: 0 0 2.2mm; font-size: 6.8pt; }

.lex-arrow { color: #A2532F; margin: 0 1mm; }

/* ---- Before / after, instead / try ---- */
.instead-try-spread, .ba { border: .6pt solid #D9CFC4; margin: 4.5mm 0; break-inside: avoid; }
.instead-try-headers { display: flex; }
.instead-try-header, .ba-label {
  flex: 1;
  font-family: __SANS__; font-size: 6.8pt; font-weight: 700; letter-spacing: .14em;
  text-transform: uppercase; color: #8A7A6D; padding: 2mm 3mm;
}
.instead-try-row, .ba-panel { display: flex; border-top: .4pt solid #D9CFC4; }
.instead-cell, .try-cell, .ba-before, .ba-after {
  flex: 1; padding: 2.2mm 3mm; font-size: 8.8pt;
}
.instead-cell, .ba-before { background: #FBF3EC; border-right: .4pt solid #D9CFC4; }
.try-cell, .ba-after { background: #F2F7F3; }
.instead-badge, .try-badge {
  display: block; font-family: __SANS__; font-size: 6.4pt; font-weight: 700;
  letter-spacing: .14em; text-transform: uppercase; margin-bottom: 1mm;
}
.instead-badge { color: #A2532F; }
.try-badge { color: #0F6E56; }
.col-instead, .col-try { flex: 1; padding: 2mm 3mm; font-size: 8.8pt; }

/* ---- Scales, decision trees, plans, collocations ---- */
.scale-ends { display: flex; justify-content: space-between; font-family: __SANS__; font-size: 6.6pt; letter-spacing: .12em; text-transform: uppercase; color: #8A7A6D; margin: 3mm 0 1mm; }
.scale { list-style: none; margin: 0 0 4mm; padding: 0; }
.scale-step { display: flex; gap: 2.4mm; align-items: flex-start; padding: 1.4mm 0; border-top: .4pt solid #E5DCD1; break-inside: avoid; }
.scale-dot { width: 2.2mm; height: 2.2mm; border-radius: 50%; background: var(--scale-n, #A2532F); flex-shrink: 0; margin-top: 1.4mm; }
.scale-verb { font-weight: 700; }
.scale-desc { color: #4A3E35; }
.scale-ex { font-size: 8.4pt; font-style: italic; color: #6B5B4E; }
.dtree-q { font-family: __SANS__; font-size: 7pt; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #A2532F; margin: 3mm 0 1mm; }
.dtree { list-style: none; margin: 0 0 4mm; padding: 0; }
.dtree li { display: grid; grid-template-columns: 1fr 1.2fr; gap: 3mm; padding: 1.6mm 0; border-top: .4pt solid #E5DCD1; break-inside: avoid; font-size: 8.6pt; }
.dtree-if { color: #4A3E35; }
.dtree-then { display: flex; flex-wrap: wrap; gap: 1.2mm; align-items: center; }
.dtree-ex { grid-column: 1 / -1; font-size: 8.2pt; font-style: italic; color: #6B5B4E; }
.plan7 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2mm 5mm; margin: 3mm 0; }
.plan-day { border-top: .5pt solid #D9CFC4; padding-top: 1.4mm; break-inside: avoid; font-size: 8.6pt; }
.plan-task { color: #4A3E35; }
.collo { display: flex; gap: 5mm; margin: 3mm 0 4mm; }
.collo-col { flex: 1; border-top: .9pt solid #1E1A17; padding-top: 1.6mm; break-inside: avoid; }
.collo-verb { font-weight: 700; font-size: 10pt; margin: 0 0 .8mm; }
.collo-hint { font-size: 8.2pt; color: #6B5B4E; margin: 0 0 1.2mm; }
.collo-chips { display: flex; flex-wrap: wrap; gap: 1.2mm; }
.chip { font-family: __SANS__; font-size: 7.4pt; border: .4pt solid #D9CFC4; padding: .3mm 1.4mm; border-radius: 1mm; }

/* ---- Figures and flows ---- */
.cosy-fig { margin: 5mm 0; break-inside: avoid; }
.cosy-fig-kicker { font-family: __SANS__; font-size: 6.6pt; letter-spacing: .14em; text-transform: uppercase; color: #A2532F; }
.cosy-fig-title { font-size: 11pt; font-weight: 700; margin: .6mm 0 1.2mm; }
.cosy-fig-cap { font-size: 8.4pt; color: #4A3E35; }
.flow, .flow3 { margin: 4mm 0; break-inside: avoid; }
.flow-step, .flow-row { display: flex; flex-wrap: wrap; gap: 1.6mm; align-items: center; padding: 1.4mm 0; border-top: .4pt solid #E5DCD1; font-size: 8.6pt; }
.flow-n { font-family: __SANS__; font-size: 6.6pt; font-weight: 700; color: #A2532F; }
.flow-title { font-weight: 700; }
.flow-arrow { color: #A2532F; }
.flow-step-bad { color: #8A3A22; }
.flow-step-good { color: #0F6E56; }
.warning-callout {
  border-left: 2.2pt solid #A2532F; background: #FAF7F2;
  padding: 2.2mm 3mm; margin: 3.4mm 0; font-size: 8.6pt; break-inside: avoid;
}
/* Source copy wraps example sentences in <mark class="example-chip"> inside running
   text and inside table cells. They must stay inline; as blocks they collapse the cell
   box and the sentence prints on top of itself. */
.example-chip, mark.hl-handwritten { display: inline; background: #F3E3CC; border: 0; padding: 0 .12em; }
.bad { color: #8A3A22; }
.good { color: #0F6E56; }
.weak { color: #6B5B4E; }

/* ---- Quote wall ---- */
.format-quote-wall { margin: 4mm 0; }
.quote-tile { border-top: .5pt solid #D9CFC4; padding: 2mm 0; break-inside: avoid; }
.quote-tile-text { font-style: italic; font-size: 9.2pt; margin: 0 0 1mm; }
.quote-tile-author { font-family: __SANS__; font-size: 6.6pt; letter-spacing: .12em; text-transform: uppercase; color: #8A7A6D; }

/* ---- Crossword: the grid is drawn from the letters, so it prints without JS ---- */
/* The stamped running head sits 12 mm down, so the kicker starts below it instead of
   printing on top of it. */
.page.article.crossword-page {
  padding-top: 17mm;
  /* A puzzle is a sheet, not a flow: run-on pagination dropped the title and the
     how-to copy at the foot of the previous page and left the grid alone overleaf. */
  page-break-before: always; break-before: page;
}
.crossword-page .cw-page-body { column-count: 1; }
.crossword-page .cw-page-title {
  font-size: 21pt; line-height: 1.12; margin: 0 0 5mm; color: #1E1A17;
}
.crossword-page .kicker { margin-bottom: 2.5mm; }
/* The puzzle owns its sheet, so the grid can use the room an article body would
   give a column of text instead of the 82 mm it had beside the how-to copy. */
.crossword-page .crossword-grid {
  --cw-max-h: 165mm;
  width: min(155mm, calc(var(--cw-max-h) * var(--cw-cols, 15) / var(--cw-rows, 15)));
}
.crossword-page .crossword-clue-list li { font-size: 7.9pt; line-height: 1.3; margin-bottom: .7mm; }
.crossword-page .crossword-clue-head { margin-bottom: 1.1mm; }

.crossword { column-span: all; margin: 0; max-width: 100%; }
.crossword-title {
  font-family: __SANS__; font-size: 7.4pt; font-weight: 700; letter-spacing: .16em;
  text-transform: uppercase; color: #A2532F; margin: 0 0 3mm;
}
.crossword-board { break-inside: avoid; }
.crossword-grid {
  break-inside: avoid;
  display: grid; grid-template-columns: repeat(var(--cw-cols, 13), minmax(0, 1fr));
  box-sizing: border-box; margin: 0 auto 6mm;
  width: min(140mm, calc(var(--cw-max-h, 122mm) * var(--cw-cols, 15) / var(--cw-rows, 15)));
}
.cw-cell {
  position: relative; aspect-ratio: 1 / 1; min-width: 0; display: flex;
  align-items: center; justify-content: center;
  border: .5pt solid #6B5B4E; font-size: 9.6pt; font-weight: 600; color: #1E1A17;
}
/* The puzzle is drawn as a floating lattice: only the letter cells carry a rule, so
   blocked cells read as paper and the silhouette of the grid does the work. */
.cw-block { background: transparent; border: 0; }
.cw-blank { border: 0; background: transparent; }
.cw-num { position: absolute; top: .3mm; left: .7mm; font-family: __SANS__; font-size: 5.2pt; color: #6B5B4E; }
.crossword-clues { column-count: 2; column-gap: 8mm; }
.crossword-clue-col { break-inside: avoid; }
.crossword-clue-head {
  font-family: __SANS__; font-size: 6.4pt; font-weight: 700; letter-spacing: .14em;
  text-transform: uppercase; color: #8A7A6D; margin: 0 0 1.4mm;
}
.crossword-clue-list { list-style: none; margin: 0 0 3mm; padding: 0; }
.crossword-clue-list li { font-size: 8.2pt; line-height: 1.34; margin: 0 0 1mm; }
.cw-clue-num { font-weight: 700; margin-right: .6mm; }
.crossword-wordbank {
  break-inside: avoid; margin-top: 3mm; border-top: .5pt solid #D9CFC4; padding-top: 2mm;
  font-size: 7.4pt; line-height: 1.6; letter-spacing: .07em; text-transform: uppercase;
  color: #57534E; text-align: center;
  hyphens: none; -webkit-hyphens: none;
}
.crossword-wordbank-label { display: block; font-weight: 700; font-size: 6.2pt; letter-spacing: .18em; margin-bottom: 1mm; }

.crossword-answers { break-inside: avoid; border-top: .5pt solid #D9CFC4; padding-top: 2mm; margin-top: 2mm; }
.crossword-answers-title {
  font-family: __SANS__; font-size: 6.2pt; font-weight: 700; letter-spacing: .14em;
  text-transform: uppercase; color: #8A7A6D; margin: 0 0 1mm;
}
.crossword-answers-body { font-size: 7.8pt; line-height: 1.55; color: #3A322C; margin: 0; letter-spacing: .01em; }

/* ---- Figures from blocks.js ---- */
.gazette-figure { margin: 5mm 0; }
/* A list thumbnail stays inside its column: five plates per section would
   otherwise break the flow five times. */
.article-body > .gazette-figure--thumb {
  column-span: none; width: 58mm; margin: 3mm 0 4mm;
  /* The stamped running head sits 12 mm down; a picture that lands at the top
     of a page would print under it, so the box starts below that line. */
  padding-top: 3mm;
}
.gazette-figure--thumb .gazette-figure-caption { font-size: 6.4pt; line-height: 1.35; }
.gazette-figure-img { display: block; width: 100%; }
.gazette-figure-caption { font-family: __SANS__; font-size: 7pt; color: #8A7A6D; margin-top: 1.6mm; }
.gazette-pronunciation-card { border: .5pt solid #D9CFC4; padding: 2.4mm 3mm; margin: 3mm 0; break-inside: avoid; }
.pronunciation-word { font-weight: 700; }
.pronunciation-ipa { font-family: __SANS__; color: #6B5B4E; margin-left: 2mm; }
.editorial-list { padding-left: 5.5mm; }
`;

/**
 * Print-spec overrides. The proof is a cream/navy/mint magazine: Bodoni numerals,
 * Fraunces or EB Garamond headlines, EB Garamond body copy, Jost labels. These
 * rules sit after the legacy print sheet so the content markup does not change.
 */
const PROOF_CSS = `
:root {
  --proof-ink: #1F2333;
  --proof-cream: #F9F6F2;
  --proof-teal: #0F6E56;
  --proof-mint: #BFE6DF;
  --proof-gold: #C9A227;
  --proof-rule: #D8E3DF;
  --proof-muted: #6B6B66;
}
@page { size: 216mm 303mm; margin: 0; }
html, body { background: var(--proof-cream); }
body {
  font-family: __PROOF_SERIF__;
  font-size: 10.2pt; line-height: 1.46; color: var(--proof-ink);
}
.page {
  width: 216mm; min-height: 303mm; padding: 18mm 19mm 23mm;
  background: var(--proof-cream);
  page-break-after: always; break-after: page;
  -webkit-box-decoration-break: clone; box-decoration-break: clone;
}
.page.article {
  min-height: 0; padding: 16mm 19mm 16mm;
  page-break-after: auto; break-after: auto;
  /* Articles run on. A forced break per article left the previous piece's last three
     lines alone on a sheet; only openers and printPageBreak pieces start a page. */
  page-break-before: auto; break-before: auto;
}
.page.article.print-new-page { page-break-before: always; break-before: page; }
/* Each verb in the Top 10 guide gets a fresh sheet, so a reader can study one
   verb without a fragment of the previous one above it. */
.page.article.verb-guide .article-body > .verb-head {
  page-break-before: always; break-before: page;
}
.page.article + .page.article { margin-top: 0; }
.page:last-child { page-break-after: auto; break-after: auto; }
.page > .mast { margin-bottom: 6mm; }

/* ---- Running head, folios, article heads ---- */
.mast, .folio {
  border: 0; padding: 0; color: var(--proof-teal);
  font-family: __PROOF_SANS__; font-size: 6.4pt; font-weight: 500;
  letter-spacing: .16em; text-transform: uppercase;
}
.mast { margin: 0 0 6mm; }
.folio { margin: 6mm 0 0; color: var(--proof-muted); }
.kicker {
  font-family: __PROOF_SANS__; font-size: 6.8pt; font-weight: 500;
  letter-spacing: .2em; color: var(--proof-teal); margin: 0 0 3mm;
}
h1, h2, h3, h4 { color: var(--proof-ink); }
h1 { font-family: __PROOF_DISPLAY__; font-weight: 600; font-size: 34pt; line-height: 1.02; letter-spacing: -.02em; }
h2 { font-family: __PROOF_DISPLAY__; font-weight: 600; font-size: 16pt; line-height: 1.2; }
h3 { font-family: __PROOF_SANS__; font-size: 7.4pt; font-weight: 500; letter-spacing: .16em; text-transform: uppercase; color: var(--proof-teal); }
h4 { font-family: __PROOF_SANS__; font-size: 8.4pt; font-weight: 500; letter-spacing: .08em; }
.article-head { border: 0; padding: 0; margin: 0 0 5mm; }
.article-head h1::after {
  content: ""; display: block; width: 60mm; margin-top: 4mm;
  border-top: 1.2pt solid var(--proof-gold);
}
.article-head .dek {
  font-family: __PROOF_SERIF__; font-style: italic; font-size: 15.6pt;
  line-height: 1.3; color: var(--proof-ink); margin: 5mm 0 3mm;
}
.article-meta {
  font-family: __PROOF_SANS__; font-size: 6.2pt; font-weight: 500;
  letter-spacing: .13em; color: var(--proof-muted); margin-top: 3mm;
}

/* ---- The editor's letter: a clean handwritten page ---- */
.page.article.handwritten-letter { padding: 16mm 20mm 18mm 24mm; background: #fbf7ee; }
.page.article.handwritten-letter .article-head { border: 0; margin-bottom: 6mm; }
.page.article.handwritten-letter .article-body {
  column-count: 1; text-align: left; hyphens: none;
  font-family: __PROOF_HAND__; font-size: 17pt; line-height: 1.33; font-weight: 500; color: #1e3a8a;
}
.page.article.handwritten-letter .article-body p { margin: 0 0 2.6mm; }
.page.article.handwritten-letter .article-body p:first-of-type::first-letter {
  font: inherit; float: none; margin: 0; color: inherit;
}
.page.article.handwritten-letter .article-body .gazette-pullquote {
  margin: 4mm 0; padding: 0; border: 0; background: none;
  font-family: inherit; font-size: 1.08em; font-style: normal; line-height: 1.35;
  text-align: center; color: inherit;
}
.page.article.handwritten-letter .article-body .gazette-pullquote p { margin: 0; }
.page.article.handwritten-letter .article-body .gazette-pullquote::before,
.page.article.handwritten-letter .article-body .gazette-pullquote p::before { content: none; }
.page.article.handwritten-letter .article-doodle { width: 40mm; margin-top: 3mm; }
.page.article.handwritten-letter .article-body > p:last-of-type {
  break-inside: avoid; page-break-inside: avoid;
  margin: 4.5mm 0 0; padding-top: 3mm; border-top: .5pt solid #c9bda8;
  font-family: __PROOF_SANS__; font-size: 6.4pt; line-height: 1.5;
  letter-spacing: .08em; text-transform: uppercase; color: var(--proof-muted);
}
.page.article.handwritten-letter .article-body > p:last-of-type strong {
  display: block; margin-bottom: 2mm; color: #1e3a8a;
  font-family: __PROOF_HAND__; font-size: 17pt; font-weight: 600;
  letter-spacing: 0; text-transform: none;
}

/* ---- The editor's letter: the author's scanned manuscript ---- */
.page.article.handwritten-facsimile { padding: 10mm 10mm 10mm; background: #fff; }
.page.article.handwritten-facsimile .article-head { border: 0; margin-bottom: 3mm; }
.page.article.handwritten-facsimile .article-body { column-count: 1; text-align: center; hyphens: none; }
.page.article.handwritten-facsimile .article-body .gazette-figure {
  margin: 0; break-inside: avoid; page-break-inside: avoid;
}
.page.article.handwritten-facsimile .article-body .gazette-figure-img {
  display: block; width: auto; max-width: 100%; max-height: 208mm;
  height: auto; margin: 0 auto; background: #fff;
}
.page.article.handwritten-facsimile .article-body .gazette-figure-caption {
  margin-top: 3mm; font-family: __PROOF_SANS__; font-size: 6.4pt;
  letter-spacing: .1em; text-transform: uppercase; color: var(--proof-muted);
}

/* ---- Two-column body ---- */
.article-body { column-gap: 7mm; text-align: justify; hyphens: auto; }
/* Tracking plus auto-hyphenation splits words mid-syllable in the uppercase headings
   ("ХОРОШ ИЙ В ОП РОС"), which reads as a typo. Headings never hyphenate. */
.article-body h1, .article-body h2, .article-body h3, .article-body h4,
.article-body .kicker, .article-body .mc-title, .article-body .gazette-marginalia-title,
.article-body .chain-head, .article-body .chain-head span, .article-body .chain-badge,
.article-body .domain-goal, .article-body .domain-title, .article-body .milestone-title,
.article-body .toc-title { hyphens: none; }
.article-body p { margin: 0 0 3.4mm; }
/* A domain head is a number, a goal and a name. Split from its cards — or from itself —
   it reads as a stray figure at the foot of a page. */
.article-body .domain-head { break-inside: avoid; break-after: avoid; }
.article-body .domain-num { break-after: avoid; }
.article-body > h2 { margin-top: 6mm; }
.article-body > h2, .article-body > h3 { column-span: none; }
.article-body a { color: var(--proof-teal); }
mark { background: #E8F3EF; color: inherit; }

/* ---- Drop cap: the proof sets it in Bodoni, in the issue teal ---- */
.gazette-drop-cap::first-letter {
  font-family: __PROOF_NUMERAL__; font-weight: 500; color: var(--proof-teal);
  font-size: 3.35em; line-height: .78; padding: .08em .12em 0 0;
}
.gazette-drop-cap::first-line { font-variant: normal; letter-spacing: 0; }

/* ---- Pull quotes and boxes ---- */
.gazette-pullquote, blockquote.gazette-pullquote {
  border-color: var(--proof-gold);
  font-family: __PROOF_SERIF__; font-size: 18pt; line-height: 1.25;
  color: var(--proof-ink); margin: 7mm 0; padding: 4mm 0;
}
.gazette-pullquote cite {
  font-family: __PROOF_SANS__; font-size: 6.2pt; font-weight: 500;
  letter-spacing: .16em; color: var(--proof-teal);
}
.gazette-example-box, .gazette-marginalia, .example, .culture-bite, .gazette-quiz-card {
  background: #EDF7F3; border: 0; border-left: 2.2pt solid var(--proof-teal);
  padding: 3mm 3.4mm; margin: 4mm 0;
}
.gazette-marginalia-title, .example-target, .mc-num, .vcard-num, .toc-sec {
  color: var(--proof-teal);
}
.example-target { font-family: __PROOF_SERIF__; font-style: italic; font-size: 12pt; font-weight: 600; }
.example-context { color: var(--proof-muted); }
.gazette-marginalia-title { font-family: __PROOF_SANS__; font-size: 6.6pt; letter-spacing: .14em; }
.marginalia-body { font-family: __PROOF_SERIF__; font-style: italic; font-size: 10pt; line-height: 1.4; }

/* ---- Study apparatus: highlighted words, take-away box, word index ---- */
mark.study-mark {
  background: #CDE9E1; color: inherit; padding: 0 .08em;
  -webkit-box-decoration-break: clone; box-decoration-break: clone;
}
.study-takeaway {
  break-inside: avoid; page-break-inside: avoid;
  margin: 0 0 5mm; padding: 4mm 5mm 3.4mm;
  background: #EDF7F3; border-left: 2.4pt solid var(--proof-teal);
}
.study-label, .wi-title {
  font-family: __PROOF_SANS__; font-size: 6.4pt; font-weight: 500;
  letter-spacing: .17em; text-transform: uppercase; color: var(--proof-teal);
}
.study-label { margin: 0 0 2.6mm; }
.study-list {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.4mm 8mm; margin: 0; padding: 0;
}
.study-entry { display: grid; grid-template-columns: 30mm minmax(0, 1fr); gap: 3mm; break-inside: avoid; }
.study-entry dt { font-family: __PROOF_SANS__; font-size: 7.2pt; font-weight: 600; color: var(--proof-teal); }
.study-entry dd { margin: 0; font-family: __PROOF_SERIF__; font-size: 8.6pt; line-height: 1.35; }
.study-definition {
  break-inside: avoid; margin: 4mm 0; padding: 3.6mm 4mm;
  background: #F7EFE2; border-left: 2.4pt solid var(--proof-gold);
}
.study-definition .study-label { color: var(--proof-ink); margin-bottom: 2mm; }
.study-definition p { margin: 0; font-style: italic; }

.word-index { padding-top: 12mm; }
.wi-title { font-family: __PROOF_DISPLAY__; font-size: 21pt; line-height: 1.05; letter-spacing: -.015em; text-transform: none; margin: 0 0 3mm; }
.wi-intro { font-family: __PROOF_SERIF__; font-style: italic; font-size: 9.4pt; line-height: 1.35; color: var(--proof-muted); margin: 0 0 4mm; max-width: 130mm; }
.wi-grid { column-count: 3; column-gap: 8mm; font-family: __PROOF_SANS__; font-size: 6.6pt; }
.wi-item { display: flex; align-items: baseline; justify-content: space-between; gap: 3mm; break-inside: avoid; border-bottom: .4pt solid var(--proof-rule); padding: .8mm 0; }
.wi-term { font-weight: 500; color: var(--proof-ink); }
.wi-page { color: var(--proof-teal); font-size: 6.5pt; white-space: nowrap; }

/* ---- Mistake cards: a panel, not a Word text box ---- */
.article-body .mc {
  border: 0 !important; border-radius: 0 !important; box-shadow: none !important;
  background: transparent !important; padding: 3mm 0 2mm !important;
  border-top: 1.2pt solid var(--proof-gold) !important;
  break-inside: avoid;
}
.article-body .mc-head { margin-bottom: 2.4mm; }
.article-body .mc-num { font-family: __PROOF_NUMERAL__; color: var(--proof-teal); }
.article-body .mc-compare { gap: 6mm; }
.article-body .mc-side { background: transparent !important; border: 0 !important; padding: 0 !important; }
.article-body .mc-wrong .mc-sentence { color: #8a2b1d; }
.article-body .mc-right .mc-sentence { color: var(--proof-ink); }
.article-body .mc-label { font-family: __PROOF_SANS__; font-size: 6.2pt; letter-spacing: .12em; text-transform: uppercase; color: var(--proof-muted); }
.article-body .mc-rule, .article-body .mc-why { font-size: 9pt; }
.article-body .mc-turn { border-top: .5pt solid var(--proof-rule); padding-top: 2.4mm; }

/* ---- Tables: thin rules, no grid boxes ---- */
table { font-family: __PROOF_SERIF__; font-size: 9pt; line-height: 1.36; }
th, td { border: 0; border-bottom: .5pt solid var(--proof-rule); padding: 2mm 1.4mm; }
th {
  background: transparent; font-family: __PROOF_SANS__; font-size: 6.4pt;
  font-weight: 500; letter-spacing: .12em; color: var(--proof-teal);
  hyphens: none; -webkit-hyphens: none;
}
caption { font-family: __PROOF_SANS__; color: var(--proof-muted); }
.fulllist-bar { border-bottom: .8pt solid var(--proof-gold); color: var(--proof-teal); font-family: __PROOF_SANS__; }

/* ---- Lexicon/chains/cards ---- */
.lex-card, .chain-card { border-top: .5pt solid var(--proof-rule); }
.lex-arrow, .chain-rel { color: var(--proof-teal); }
.lex-theme, .chain-head, .cat-badge { font-family: __PROOF_SANS__; color: var(--proof-teal); }
.chain-head { color: var(--proof-teal); }
.lex-pair { font-family: __PROOF_SERIF__; }
.lex-ex { font-family: __PROOF_SERIF__; font-style: italic; color: var(--proof-muted); }

/* ---- Contents: the proof's visual index ---- */
.contents-page { padding: 18mm 19mm 23mm; }
.contents-title {
  font-family: __PROOF_DISPLAY__; font-weight: 500; font-size: 46pt;
  line-height: .98; letter-spacing: -.025em; margin: 0 0 2mm;
}
.contents-issue {
  font-family: __PROOF_SANS__; font-size: 6.6pt; font-weight: 500;
  letter-spacing: .2em; text-transform: uppercase; color: var(--proof-teal);
  margin: 0 0 8mm;
}
.contents-intro {
  font-family: __PROOF_SERIF__; font-style: italic; font-size: 13pt;
  line-height: 1.35; color: var(--proof-ink); margin: 0 0 7mm; max-width: 150mm;
}
.contents-langs {
  font-family: __PROOF_SERIF__; font-style: italic; font-size: 9.6pt;
  color: var(--proof-teal); margin: 0 0 6mm; max-width: 150mm;
}
.toc-grid { column-count: 2; column-gap: 12mm; }
.toc-zone { margin: 0; break-inside: auto; }
.toc-zone-head, .toc-zone-note { display: none; }
.toc-item {
  display: grid; grid-template-columns: 14mm 1fr; column-gap: 3.5mm;
  align-items: start; padding: 1.05mm 0; border-bottom: .5pt solid var(--proof-rule);
  break-inside: avoid;
}
.toc-pages {
  font-family: __PROOF_NUMERAL__; font-size: 17pt; line-height: .95;
  color: var(--proof-teal); text-align: left; width: auto;
}
.toc-sec {
  display: block; font-family: __PROOF_SANS__; font-size: 5.4pt;
  font-weight: 500; letter-spacing: .13em; text-transform: uppercase;
  color: var(--proof-teal); margin: 0 0 .7mm;
}
.toc-title { display: block; font-family: __PROOF_DISPLAY__; font-size: 9.5pt; line-height: 1.12; color: var(--proof-ink); }
.toc-backmatter { margin-top: 1mm; }

/* ---- Full-bleed dark section cards ---- */
.page.dark-opener {
  padding: 0; background: var(--proof-ink); color: var(--proof-cream);
  display: flex; align-items: center;
}
.dark-inner { width: 100%; padding: 0 30mm; }
.dark-kicker {
  font-family: __PROOF_SANS__; font-size: 6.6pt; font-weight: 500;
  letter-spacing: .24em; text-transform: uppercase; color: var(--proof-mint);
  margin: 0 0 10mm;
}
.dark-quote {
  font-family: __PROOF_DISPLAY__; font-style: italic; font-weight: 500;
  font-size: 38pt; line-height: 1.08; letter-spacing: -.02em;
  color: var(--proof-cream); margin: 0;
}
.dark-rule { width: 62mm; border-top: .9pt solid var(--proof-gold); margin: 9mm 0; }
.dark-src {
  font-family: __PROOF_SANS__; font-size: 6.2pt; font-weight: 500;
  letter-spacing: .16em; text-transform: uppercase; color: var(--proof-mint);
}

/* ---- Colophon and back cover ---- */
.colophon-page { min-height: 303mm; }
.colophon-title { font-family: __PROOF_DISPLAY__; font-size: 46pt; font-weight: 500; }
.colophon-lede { font-family: __PROOF_SERIF__; font-style: italic; font-size: 14pt; }
.colophon-list > div { border-bottom: .5pt solid var(--proof-rule); }
.colophon-list dt { font-family: __PROOF_SANS__; color: var(--proof-teal); }
.colophon-foot { border-top: .5pt solid var(--proof-rule); font-family: __PROOF_SANS__; color: var(--proof-muted); }
.page.back-cover {
  padding: 0; background: var(--proof-ink); color: var(--proof-cream);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center;
}
.back-kicker {
  font-family: __PROOF_SANS__; font-size: 6.6pt; font-weight: 500;
  letter-spacing: .24em; text-transform: uppercase; color: var(--proof-mint);
  margin: 0 0 6mm;
}
.back-title {
  font-family: __PROOF_DISPLAY__; font-style: italic; font-weight: 500;
  font-size: 38pt; line-height: 1.08; color: var(--proof-cream);
  margin: 0 0 8mm; max-width: 150mm;
}
.back-rule { width: 62mm; border-top: .9pt solid var(--proof-gold); margin: 0 0 22mm; }
.back-brand { font-family: __PROOF_DISPLAY__; font-weight: 900; font-size: 27pt; letter-spacing: -.03em; color: var(--proof-cream); }
.back-url {
  margin-top: 5mm; font-family: __PROOF_SANS__; font-size: 6.2pt;
  letter-spacing: .18em; text-transform: uppercase; color: var(--proof-mint);
}

/* ---- Proof folios are lighter and closer to the edge ---- */
.zone-opener { height: auto; min-height: 303mm; }
.zone-open-name, .zone-open-note { font-family: __PROOF_DISPLAY__; }
`;


async function renderIssueCover(volume, lang, title) {
  const { renderIssueCover: render } = await import(
    pathToFileURL(path.join(ROOT, 'js', 'art', 'vogue-cover.js')).href
  );
  const meta = issueMetaFor(issueVolume(volume)) || {};
  const dict = i18nDict(lang);
  const cover = (((dict.catalog || {}).covers || {})[volume.replace('.', '_')]) || {};
  const fitTexts = {};
  for (const [key, value] of Object.entries(cover)) {
    if (typeof value === 'string' && value) fitTexts[key] = [value];
  }
  // Size the hero from the issue name that is drawn, not from any cover copy.
  fitTexts.hero = [title];
  return render({
    number: issueVolume(volume),
    title,
    tag: cover.tag || meta.tag || '',
    i18nKey: `catalog.covers.${volume.replace('.', '_')}`,
    // The hero is the issue name, matching the web catalog.
    hero: title,
    heroI18nKey: '',
    fitTexts
  }, {
    // A4 portrait. The web cover is 3:4; the printed page is 1:1.414, so the viewBox
    // must match or the photograph and the type are cropped by the page box.
    width: 900,
    height: Math.round(900 * 297 / 210)
  });
}

// No emoji font is installed for the print browser, so emoji would print as empty
// boxes. The typographic marks the copy actually uses (✓, ✗, ➔) are in DejaVu Sans and
// carry meaning, so they are protected from the strip.
// The print fonts carry Latin, Greek, Cyrillic, Armenian and Georgian, the arrows the copy
// uses, and the tick/cross marks. Every other pictograph is drawn as a missing-glyph box,
// so it is dropped here — including the clock and hourglass symbols in Miscellaneous
// Technical, which are emoji in practice and were printing as tofu.
const EMOJI_RE = /([\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}\u{203C}\u{2049}\u{FE0F}\u{20E3}\u{1F1E6}-\u{1F1FF}])\s?/gu;
const KEPT_MARKS = new Set(['\u2713', '\u2717']);
// The copy uses dingbat arrows (➔ ➜ ➤ ➡) that no print font carries. They are the same
// editorial mark as →, so map them onto it instead of deleting the direction they carry.
const ARROW_MAP = {
  '\u2794': '\u2192', '\u279C': '\u2192', '\u27A1': '\u2192', '\u27A4': '\u2192',
  '\u2B05': '\u2190', '\u2B06': '\u2191', '\u2B07': '\u2193',
};

function stripEmoji(html) {
  return String(html)
    .replace(/[\u2794\u279C\u27A1\u27A4\u2B05\u2B06\u2B07]/g, (ch) => ARROW_MAP[ch])
    .replace(EMOJI_RE, (match, ch) => {
      if (KEPT_MARKS.has(ch)) return match;
      // A variation selector or keycap follows a character that stays; drop only the
      // selector so "▶️ Start" keeps the space after the arrow.
      if (ch === '\uFE0F' || ch === '\u20E3') return ' ';
      return '';
    })
    .replace(/[ \t]{2,}/g, ' ');
}

// Web-only blocks that carry no meaning on paper: `links` renders "Read more ↗"
// navigation, and `medium: 'digital'` marks quizzes and practice prompts that only work
// on the site. Both are excluded here so the printed edition matches the press spec.
const PRINT_SKIP_BLOCKS = new Set(['links']);

const STUDY_LABELS = {
  en: {
    box: 'Words to take away',
    indexTitle: 'Words to take away',
    indexIntro: 'Every word highlighted in this issue, in alphabetical order, with the page where we explain it. Say each one aloud, then use it in a sentence of your own.',
    pagePrefix: 'p.'
  },
  fr: {
    box: 'Mots à emporter',
    indexTitle: 'Mots à emporter',
    indexIntro: 'Chaque mot mis en évidence dans ce numéro, par ordre alphabétique, avec la page où nous l’expliquons. Dites-le à voix haute, puis employez-le dans une phrase à vous.',
    pagePrefix: 'p.'
  },
  ru: {
    box: 'Слова, которые стоит забрать',
    indexTitle: 'Слова, которые стоит забрать',
    indexIntro: 'Каждое выделенное слово этого номера — по алфавиту и с номером страницы, где мы его объясняем. Произнесите его вслух, а затем употребите в собственном предложении.',
    pagePrefix: 'с.'
  }
};

const studyCache = new Map();

function loadStudy(volume) {
  if (!studyCache.has(volume)) {
    const file = path.join(issueDir(volume), 'study.js');
    studyCache.set(volume, fs.existsSync(file) ? require(file) : {});
  }
  return studyCache.get(volume);
}

function studyKey(slug) {
  return String(slug || '').replace(/-(en|fr|ru)$/, '');
}

function studyFor(volume, slug, lang) {
  const issue = loadStudy(volume);
  return (issue[studyKey(slug)] && issue[studyKey(slug)][lang]) || [];
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Marks the first printed occurrence of each glossary word. The source copy is the
 * authority; a term that has been reworded simply stays unmarked rather than producing
 * a highlight around the wrong phrase.
 */
function markStudyTerms(html, entries, marked) {
  if (!entries.length) return html;
  return String(html).replace(/>([^<]*)</g, (match, text) => {
    let out = text;
    for (const entry of entries) {
      if (marked.has(entry.term)) continue;
      const needle = entry.match || entry.term;
      if (!needle) continue;
      const rx = new RegExp(`(${escapeRegExp(needle)})`, 'iu');
      if (rx.test(out)) {
        out = out.replace(rx, '<mark class="study-mark">$1</mark>');
        marked.add(entry.term);
      }
    }
    return `>${out}<`;
  });
}

function studyTermHtml(term) {
  return escapeHtml(term).replace(/ \(([^()]+)\)$/, '&nbsp;($1)');
}

function studyBoxHtml(entries, lang) {
  if (!entries.length) return '';
  const L = STUDY_LABELS[lang] || STUDY_LABELS.en;
  return `<aside class="study-takeaway" aria-label="${escapeHtml(L.box)}">
  <p class="study-label">${escapeHtml(L.box)}</p>
  <dl class="study-list">
    ${entries.map((entry) => `<div class="study-entry"><dt>${studyTermHtml(entry.term)}</dt><dd>${escapeHtml(entry.def)}</dd></div>`).join('\n    ')}
  </dl>
</aside>`;
}

function levelBadgeHtml(post, lang) {
  if (post.section === 'editor_letter') return '';
  const level = String(post.level || '').trim();
  const highest = (level.match(/[ABC]/g) || []).sort().pop() || '';
  const filled = { A: 1, B: 2, C: 3 }[highest] || 0;
  const dots = [1, 2, 3].map((n) => `<span class="level-dot${n > filled ? ' is-empty' : ''}"></span>`).join('');
  const readLabel = { en: 'min read', fr: 'min de lecture', ru: 'мин чтения' }[lang] || 'min read';
  const minutes = Number(post.readingTime) || 0;
  const byline = post.section === 'founder_interview' ? 'Alfinur M. with James (JY DM)' : '';
  return `<div class="article-level-row">
    ${level ? `<span class="level-pill">${escapeHtml(level)}<span class="level-dots">${dots}</span></span>` : ''}
    ${byline ? `<span class="article-byline">${escapeHtml(byline)}</span>` : ''}
    ${minutes ? `<span class="article-readtime">${minutes} ${escapeHtml(readLabel)}</span>` : ''}
  </div>`;
}

function collectStudyEntries(volume, posts, lang) {
  const seen = new Map();
  for (const post of posts) {
    for (const entry of studyFor(volume, post.slug, lang)) {
      const key = entry.term.toLocaleLowerCase(lang);
      if (!seen.has(key)) seen.set(key, { ...entry, slug: post.slug });
    }
  }
  return [...seen.values()].sort((a, b) => a.term.localeCompare(b.term, lang));
}

function wordIndexHtml(entries, lang, label) {
  if (!entries.length) return '';
  const L = STUDY_LABELS[lang] || STUDY_LABELS.en;
  return `<section class="page word-index" data-word-index="true">
  <div class="mast"><span>${escapeHtml(L.indexTitle)}</span><span>${escapeHtml(label)}</span></div>
  <h2 class="wi-title">${escapeHtml(L.indexTitle)}</h2>
  <p class="wi-intro">${escapeHtml(L.indexIntro)}</p>
  <div class="wi-grid">
    ${entries.map((entry) => `<div class="wi-item"><span class="wi-term">${studyTermHtml(entry.term)}</span><span class="wi-page" data-wi-term="${escapeHtml(entry.term)}">—</span></div>`).join('\n    ')}
  </div>
</section>`;
}

function renderBlocks(post, volume, blocks) {
  if (post.presentation === 'handwritten-facsimile' && post.facsimile?.url) {
    return `<figure class="gazette-figure facsimile-figure">
  <img src="${escapeHtml(post.facsimile.url)}" alt="${escapeHtml(post.facsimile.alt || '')}" class="gazette-figure-img">
  ${post.facsimile.caption ? `<figcaption class="gazette-figure-caption">${escapeHtml(post.facsimile.caption)}</figcaption>` : ''}
</figure>`;
  }
  const state = { isFirstParagraph: true, slug: post.slug, lang: post.language };
  const entries = studyFor(volume, post.slug, post.language);
  const marked = new Set();
  const html = stripEmoji(((blocks || post.blocks) || [])
    .filter((block) => block && block.medium !== 'digital' && !PRINT_SKIP_BLOCKS.has(block.type))
    .map((block, index) => {
      // The drop cap belongs to the opening paragraph only. An article that opens with
      // a rich HTML block would otherwise drop-cap whichever paragraph came first.
      if (index > 0) state.isFirstParagraph = false;
      const rendered = renderBlockToHtml(block, state);
      if (entries.length && !['heading', 'pullquote'].includes(block.type)) {
        return markStudyTerms(rendered, entries, marked);
      }
      return rendered;
    })
    .join('\n'));
  // A "working definition" is a study box, not a section heading. Wrapping the label
  // and its explanation keeps the definition beside the term it defines.
  return decorateArticleHtml(html.replace(
    /<h[2-4] class="editorial-heading">((?:Working definition|Définition de travail|Рабочее определение)[^<]*)<\/h[2-4]>\s*<p>([\s\S]*?)<\/p>/,
    '<aside class="study-definition"><p class="study-label">$1</p><p>$2</p></aside>'
  ));
}


/**
 * The PDF is assembled as HTML in private-issues/ and loaded from a file:// URL, where a
 * relative "images/covers/..." href would resolve next to the PDF and miss. Inline the
 * photograph as a data URI so the print edition and the web edition draw the same cover.
 */
function inlineCoverPhoto(svg) {
  return svg.replace(/href="(images\/covers\/[^"]+)"/g, (match, rel) => {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) return match;
    const mime = rel.endsWith('.png') ? 'image/png' : 'image/jpeg';
    return `href="data:${mime};base64,${fs.readFileSync(abs).toString('base64')}"`;
  });
}

/**
 * Article images use root-relative "images/..." paths. The print HTML is assembled in
 * private-issues/ and loaded over file://, so inline them for the same reason as covers.
 */
function inlineArticleImages(html) {
  return html.replace(/src="(images\/[^"]+)"/g, (match, rel) => {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) return match;
    const mime = /\.png$/i.test(rel) ? 'image/png' : /\.webp$/i.test(rel) ? 'image/webp' : 'image/jpeg';
    return `src="data:${mime};base64,${fs.readFileSync(abs).toString('base64')}"`;
  });
}

/**
 * The cover is its own one-page document. Chromium shrinks a document whose widest
 * element overflows the printable area, so a full-bleed cover inside the body document
 * made every body page render at 91% scale. A separate document with zero page margins
 * prints the cover edge to edge and leaves the body at its true measure.
 */
function splitCoverTitle(title) {
  const words = String(title).trim().split(/\s+/);
  if (words.length === 1) return `<span class="cover-title-word">${escapeHtml(words[0])}</span>`;
  return words.map((word, index) => `<span class="cover-title-word${index ? ' italic' : ''}">${escapeHtml(word)}</span>`).join('');
}

function shortCoverLine(text, max = 66) {
  const clean = String(text || '').replace(/[ \t\n\r]+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max).replace(/[\s,.;:—-]+$/, '');
  return `${cut}…`;
}

function openingSentence(text, max = 150) {
  const clean = String(text || '').replace(/[ \t\n\r]+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const window = clean.slice(0, max);
  const end = Math.max(window.lastIndexOf('. '), window.lastIndexOf('? '), window.lastIndexOf('! '));
  if (end > 40) return window.slice(0, end + 1);
  return `${window.replace(/\s+\S*$/, '').replace(/[\s,.;:—-]+$/, '')}…`;
}

async function buildCoverHtml(volume, lang, title) {
  const posts = loadEdition(volume, lang);
  const dict = i18nDict(lang);
  const catalog = dict.catalog || {};
  const meta = issueMetaFor(issueVolume(volume)) || {};
  const issueTag = {
    en: 'THE NEW YEAR ISSUE',
    fr: 'LE NUMÉRO DU NOUVEL AN',
    ru: 'НОВОГОДНИЙ НОМЕР'
  }[lang] || ((catalog.issue_meta || {})[volume.replace('.', '_')] || {}).tag || meta.tag || 'THE NEW YEAR ISSUE';
  const sectionDict = dict.section || {};
  const sectionName = (post) => sectionDict[post.section]
    || String(post.section || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const pick = (section) => posts.find((post) => post.section === section) || posts[0];
  const coverCopy = {
    en: {
      wonder_column: 'Who decided you were bad at languages?',
      founder_interview: 'The founder on bad trips and fresh starts',
      if_you_were: 'A gentler first lesson',
      mind_matters: 'Questions worth a research paper'
    },
    fr: {
      wonder_column: 'Qui a décidé que vous étiez mauvais en langues\u00A0?',
      founder_interview: 'Le fondateur\u00A0: bad trips et nouveaux départs',
      if_you_were: 'Une première leçon plus douce',
      mind_matters: 'Des questions qui méritent une étude'
    },
    ru: {
      wonder_column: 'Кто решил, что языки — не для вас?',
      founder_interview: 'Основатель о bad trip и новых началах',
      if_you_were: 'Более мягкий первый урок',
      mind_matters: 'Вопросы, достойные исследования'
    }
  }[lang] || {};
  const teasers = ['wonder_column', 'founder_interview', 'if_you_were', 'mind_matters']
    .map((section) => ({ post: pick(section), kicker: sectionName(pick(section)), line: coverCopy[section] }))
    .filter((teaser) => teaser.post);
  const months = {
    en: 'JANUARY–FEBRUARY 2027', fr: 'JANVIER–FÉVRIER 2027', ru: 'ЯНВАРЬ–ФЕВРАЛЬ 2027'
  }[lang] || 'JANUARY–FEBRUARY 2027';
  const issueWord = { en: 'ISSUE', fr: 'NUMÉRO', ru: 'НОМЕР' }[lang] || 'ISSUE';
  const footLabel = editionLabel(volume, lang);

  return `<!doctype html>
<html lang="${escapeHtml(lang)}"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>${proofFontFaceCss()}</style>
<style>
@page { size: 216mm 303mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #1F2333; }
.cover {
  position: relative; width: 216mm; height: 303mm; overflow: hidden;
  background: #1F2333; color: #F9F6F2; font-family: ${PROOF_SERIF_STACK};
}
.cover-top {
  position: absolute; top: 22mm; left: 19mm; right: 19mm;
  font-family: ${PROOF_SANS_STACK}; font-size: 6.6pt; font-weight: 500;
  letter-spacing: .18em; text-transform: uppercase; color: #C9A227;
  line-height: 1.7;
}
.cover-mast {
  position: absolute; top: 33mm; left: 0; right: 0; margin: 0;
  font-family: ${PROOF_DISPLAY_STACK}; font-weight: 900;
  font-size: 24.6mm; line-height: .88; letter-spacing: -.06em;
  text-align: center; white-space: nowrap; color: #F9F6F2;
}
.cover-tag {
  position: absolute; top: 63mm; left: 0; right: 0; margin: 0;
  text-align: center; font-family: ${PROOF_SANS_STACK}; font-size: 6.6pt;
  font-weight: 500; letter-spacing: .32em; text-transform: uppercase; color: #C9A227;
}
.cover-lines {
  position: absolute; top: 137mm; left: 19mm; right: 19mm;
  display: grid; grid-template-columns: 1fr 1fr; gap: 22mm 12mm;
}
.cover-line { max-width: 82mm; }
.cover-line:nth-child(2), .cover-line:nth-child(4) { text-align: right; justify-self: end; }
.cover-kicker {
  display: block; font-family: ${PROOF_SANS_STACK}; font-size: 6.2pt;
  font-weight: 500; letter-spacing: .2em; text-transform: uppercase;
  color: #C9A227; margin-bottom: 2.4mm;
}
.cover-kicker .kicker-club {
  display: inline-block; padding: 0 .3mm 1.1mm; text-transform: none;
  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 8' preserveAspectRatio='none'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='0'%3E%3Cstop offset='0' stop-color='%23C9A227' stop-opacity='.1'/%3E%3Cstop offset='.1' stop-color='%23C9A227' stop-opacity='.75'/%3E%3Cstop offset='.62' stop-color='%23C9A227' stop-opacity='.8'/%3E%3Cstop offset='.93' stop-color='%23C9A227' stop-opacity='.55'/%3E%3Cstop offset='1' stop-color='%23C9A227' stop-opacity='.12'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath d='M1.2 5.4C13 3.9 24 5.9 37 4.8 50 3.7 61 5.7 74 4.6 87 3.5 101 5.5 118.6 4.3' fill='none' stroke='url(%23g)' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: 0 calc(100% - .1mm);
  background-size: 100% .8mm;
}
.cover-line p {
  margin: 0; font-family: ${PROOF_SERIF_STACK}; font-style: italic;
  font-size: 16.2pt; line-height: 1.18; color: #F9F6F2;
}
.cover-rule {
  position: absolute; left: 50%; bottom: 83mm; width: 29mm; height: 0;
  border-top: .9pt solid #C9A227; transform: translateX(-50%);
}
.cover-title {
  position: absolute; left: 19mm; right: 19mm; bottom: 30mm;
  text-align: center; font-family: ${PROOF_DISPLAY_STACK};
  font-size: 47pt; line-height: .98; letter-spacing: -.025em;
  color: #F9F6F2;
}
.cover-title .cover-title-word { display: block; }
.cover-title .italic { font-style: italic; }
.cover-foot {
  position: absolute; left: 19mm; right: 19mm; bottom: 12mm;
  display: flex; justify-content: space-between; align-items: baseline;
  font-family: ${PROOF_SANS_STACK}; font-size: 5.8pt; font-weight: 500;
  letter-spacing: .17em; text-transform: uppercase; color: #BFE6DF;
}
</style></head><body>
<div class="cover">
  <div class="cover-top"><span>${escapeHtml(issueWord)} 01<br>${escapeHtml(months)}</span></div>
  <div class="cover-mast">COSYMAGAZINE</div>
  <div class="cover-tag">${escapeHtml(issueTag)}</div>
  <div class="cover-lines">
    ${teasers.map((teaser) => `<div class="cover-line">
      <span class="cover-kicker">${kickerHtml(teaser.kicker)}</span>
      <p>${escapeHtml(teaser.line || shortCoverLine(teaser.post.dek || teaser.post.title))}</p>
    </div>`).join('')}
  </div>
  <div class="cover-rule"></div>
  <div class="cover-title">${splitCoverTitle(title)}</div>
  <div class="cover-foot"><span>COSYmagazine</span><span>${escapeHtml(footLabel)}</span></div>
</div>
</body></html>`;
}

async function buildHtml(volume, lang) {
  const posts = loadEdition(volume, lang);
  if (!posts.length) throw new Error(`No published ${lang} posts for ${volume}`);
  const studyEntries = collectStudyEntries(volume, posts, lang);

  const dict = i18nDict(lang);
  const catalog = dict.catalog || {};
  const meta = issueMetaFor(issueVolume(volume)) || {};
  const title = localizedIssueTitle(volume, lang) || `${meta.month || ''} ${volume}`.trim();
  const label = editionLabel(volume, lang);

  const pages = [];

  // Group the body into the three acts. The contents page is printed with word counts
  // and the real page numbers are measured from the laid-out document at print time
  // (see `paginate`), then validated against the rendered PDF page count.
  const zones = pacing.groupByZone(posts);
  const zoneDict = catalog.zones || {};
  const zoneName = (zone) => (zoneDict[zone] || {}).name || pacing.ZONE_LABELS[zone];
  const zoneNote = (zone) => (zoneDict[zone] || {}).note || '';

  // An authored running order prints as one sequence: the departments are the structure,
  // so there are no act openers to print and no act bands to group the contents under.
  // An issue can run in two movements: the fear half, then the turn. The seam prints once,
  // where the running order crosses PART_TWO_FROM, so the reader feels the turn in the
  // flow instead of reading it off a contents page.
  let seamPrinted = false;
  const sequenced = posts.some((post) => Number.isFinite(post.printOrder));
  const sequenceArticles = posts.map((post) => Object.assign({ post }, pacing.classify(post)));
  const plan = sequenced
    ? [{
      zone: 'sequence',
      label: '',
      articles: sequenceArticles,
      words: sequenceArticles.reduce((sum, item) => sum + item.words, 0)
    }]
    : zones.filter((group) => group.articles.length > 0);
  const countWord = (n, forms) => {
    if (n === 1 && forms.one) return forms.one;
    if (lang === 'ru' || lang === 'el') {
      const mod10 = n % 10;
      const mod100 = n % 100;
      if (mod10 === 1 && mod100 !== 11 && forms.one) return forms.one;
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) && forms.few) return forms.few;
      if (forms.many) return forms.many;
    }
    return forms.other || forms.one || '';
  };
  const wordsUnit = catalog.words_unit || 'words';
  const wordsForms = {
    en: { one: 'word', other: 'words' },
    fr: { one: 'mot', other: 'mots' },
    ru: { one: 'слово', few: 'слова', many: 'слов' },
    it: { one: 'parola', other: 'parole' },
    el: { one: 'λέξη', other: 'λέξεις' }
  }[lang] || null;
  const formatNumber = (n) => (lang === 'ru' || lang === 'fr' || lang === 'el')
    ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
    : n.toLocaleString('en-US');
  const countArticles = catalog.count_article || {};
  const contentsLabel = catalog.contents || 'Contents';
  const sectionDict = dict.section || {};
  const sectionName = (post) => sectionDict[post.section]
    || String(post.section || '').replace(/_/g, ' ');
  const articleCount = posts.length;
  const totalWords = plan.reduce((sum, group) => sum + group.words, 0);

  const issueVibe = ((((catalog.issue_meta || {})[volume.replace('.', '_')]) || {}).vibe) || '';
  const credits = ({
    en: { title: 'Colophon', editorial: 'Editorial', images: 'Image credits', rights: 'Rights', editor: 'Editor-in-Chief', translation: 'Translation', review: 'Review', publisher: 'Published by', typefaces: 'Typefaces' },
    fr: { title: 'Colophon', editorial: 'Éditorial', images: 'Crédits images', rights: 'Droits', editor: 'Rédacteur en chef', translation: 'Traduction', review: 'Révision', publisher: 'Publié par', typefaces: 'Caractères' },
    ru: { title: 'Колофон', editorial: 'Редакция', images: 'Иллюстрации', rights: 'Права', editor: 'Главный редактор', translation: 'Перевод', review: 'Редактура', publisher: 'Издатель', typefaces: 'Шрифты' }
  })[lang] || { title: 'Colophon', editorial: 'Editorial', images: 'Image credits', rights: 'Rights', editor: 'Editor-in-Chief', translation: 'Translation', review: 'Review', publisher: 'Published by', typefaces: 'Typefaces' };

  const colophonCopy = {
    en: {
      editorial: 'COSYMAGAZINE · Published by COSYlanguages Group · Editor-in-Chief & Founder: James (JY DM) · Art direction & layout: Atelier COSY · Issue 01: January–February 2027 · Conversations: Alfinur M. with James (JY DM). All rights reserved.',
      images: 'This proof contains no photographs. Doodles: Open Doodles by Pablo Stanley (CC0), opendoodles.com. Icons: Lucide (ISC), lucide.dev. Each image added later is listed here with its source, licence and author.',
      rights: 'All rights reserved.'
    },
    fr: {
      editorial: 'COSYMAGAZINE · Publié par COSYlanguages Group · Rédacteur en chef et fondateur\u00a0: James (JY DM) · Direction artistique et mise en page\u00a0: Atelier COSY · Numéro 01\u00a0: janvier–février 2027 · Entretiens\u00a0: Alfinur M. avec James (JY DM). Tous droits réservés.',
      images: 'Cette épreuve ne contient aucune photographie. Dessins\u00a0: Open Doodles de Pablo Stanley (CC0), opendoodles.com. Icônes\u00a0: Lucide (ISC), lucide.dev. Chaque image ajoutée ensuite est répertoriée ici avec sa source, sa licence et son auteur.',
      rights: 'Tous droits réservés.'
    },
    ru: {
      editorial: 'COSYMAGAZINE · Издатель: COSYlanguages Group · Главный редактор и основатель: Джеймс (JY DM) · Арт-дирекция и вёрстка: Atelier COSY · Номер 01: январь–февраль 2027 · Беседы: Алфинур М. с Джеймсом (JY DM). Все права защищены.',
      images: 'В этом оттиске нет фотографий. Рисунки: Open Doodles Пабло Стэнли (CC0), opendoodles.com. Иконки: Lucide (ISC), lucide.dev. Каждое добавленное позже изображение указано здесь с источником, лицензией и автором.',
      rights: 'Все права защищены.'
    }
  }[lang] || null;
  const contentsHeading = { en: 'In this issue', fr: 'Dans ce numéro', ru: 'В этом номере' }[lang] || 'In this issue';
  const issueMonths = {
    en: 'JANUARY–FEBRUARY 2027', fr: 'JANVIER–FÉVRIER 2027', ru: 'ЯНВАРЬ–ФЕВРАЛЬ 2027'
  }[lang] || 'JANUARY–FEBRUARY 2027';
  const issueWord = { en: 'ISSUE', fr: 'NUMÉRO', ru: 'НОМЕР' }[lang] || 'ISSUE';
  const contentsLangs = {
    en: 'This issue is published in three languages: English, Russian and French.',
    fr: 'Ce numéro paraît en trois langues\u00a0: français, russe et anglais.',
    ru: 'Номер выходит на трёх языках: русском, английском и французском.'
  }[lang] || 'This issue is published in three languages: English, Russian and French.';
  const tocItems = plan.flatMap((group) => group.articles);
  const legend = LEGEND_LABELS[lang] || LEGEND_LABELS.en;
  const wordIndexLabel = (STUDY_LABELS[lang] || STUDY_LABELS.en).indexTitle;

  pages.push(`<section class="page contents-page">
  <div class="mast"><span>${escapeHtml(contentsLabel)}</span><span>${escapeHtml(label)}</span></div>
  <h2 class="contents-title">${escapeHtml(contentsHeading)}</h2>
  <p class="contents-issue">${escapeHtml(issueWord)} 01 · ${escapeHtml(issueMonths)} · ${escapeHtml(title)}</p>
  <p class="contents-langs">${escapeHtml(contentsLangs)}</p>
  ${issueVibe ? `<p class="contents-intro">${escapeHtml(issueVibe)}</p>` : ''}
  <div class="toc-grid">
    ${tocItems.map((item) => `<div class="toc-item">
      <span data-toc-page="${escapeHtml(item.post.slug)}" data-toc-pad="2" class="toc-pages">—</span>
      <div>
        <span class="toc-sec"><span class="kicker-club">${escapeHtml(titleCase(sectionName(item.post)))}</span></span>
        <span class="toc-title">${escapeHtml(item.post.title)}</span>
      </div>
    </div>`).join('')}
    ${studyEntries.length ? `<div class="toc-item toc-backmatter">
      <span data-toc-page="__wordindex__" data-toc-pad="2" class="toc-pages">—</span>
      <div>
        <span class="toc-sec">${escapeHtml(wordIndexLabel)}</span>
        <span class="toc-title">${escapeHtml(wordIndexLabel)}</span>
      </div>
    </div>` : ''}
  </div>
  <div class="toc-legend">
    <p class="toc-legend-title">${escapeHtml(legend.title)}</p>
    <div class="toc-legend-items">
      <span class="toc-legend-item icon-head icon-microphone">${escapeHtml(legend.say)}</span>
      <span class="toc-legend-item icon-head icon-headphones">${escapeHtml(legend.listen)}</span>
      <span class="toc-legend-item icon-head icon-pencil">${escapeHtml(legend.write)}</span>
      <span class="toc-legend-item icon-head icon-lightbulb">${escapeHtml(legend.words)}</span>
    </div>
    <div class="toc-legend-items toc-legend-kinds">
      <span class="toc-legend-item icon-head icon-flask legend-kind research-question">${escapeHtml(legend.research)}</span>
      <span class="toc-legend-item icon-head icon-eye legend-kind did-you-know">${escapeHtml(legend.didYouKnow)}</span>
      <span class="toc-legend-item icon-head icon-book-open legend-kind working-definition">${escapeHtml(legend.definition)}</span>
    </div>
    <p class="toc-legend-note">${escapeHtml(legend.note)}</p>
  </div>
</section>`);

  const darkSections = new Set(['wonder_column', 'culinary_salon']);
  const seenDark = new Set();
  const founderQuote = {
    en: 'Language learning is, above all, a fascinating journey.',
    fr: 'Apprendre une langue est, avant tout, un voyage fascinant.',
    ru: 'Изучение языка — это прежде всего увлекательное путешествие.'
  }[lang] || 'Language learning is, above all, a fascinating journey.';
  const culinaryQuote = {
    en: 'One dish for each kitchen the magazine speaks, tied to a January date.',
    fr: 'Un plat pour chaque cuisine dont parle le magazine, lié à une date de janvier.',
    ru: 'Одно блюдо для каждой кухни, о которой говорит журнал, — и своя январская дата.'
  }[lang] || '';
  const darkOpener = (post) => `<section class="page dark-opener">
  <div class="dark-inner">
    <p class="dark-kicker">${kickerHtml(sectionName(post))}</p>
    <h2 class="dark-quote">${escapeHtml(post.section === 'culinary_salon'
      ? culinaryQuote
      : post.section === 'founder_interview'
        ? founderQuote
        : openingSentence(post.dek || post.title, 150))}</h2>
    <div class="dark-rule"></div>
    <p class="dark-src">COSYmagazine · ${escapeHtml(issueWord)} 01</p>
  </div>
</section>`;

  plan.forEach((group) => {
    if (group.zone !== 'sequence') pages.push(`<section class="page zone-opener">
  <div class="mast"><span>${escapeHtml(zoneName(group.zone))}</span><span>${escapeHtml(label)}</span></div>
  <div class="zone-open-body">
    <h2 class="zone-open-name">${escapeHtml(zoneName(group.zone))}</h2>
    <p class="zone-open-note">${escapeHtml(zoneNote(group.zone))}</p>
    <p class="zone-open-count">${group.articles.length} ${escapeHtml(countWord(group.articles.length, countArticles))} · ${formatNumber(group.words)} ${escapeHtml(wordsForms ? countWord(group.words, wordsForms) : wordsUnit)}</p>
  </div>
</section>`);

    group.articles.forEach((item) => {
      const post = item.post;
      // The seam rides on the article head so the page it opens is not a sheet of its own:
      // the band, then the first piece of the second movement, on the same page.
      let seamHtml = '';
      if (!seamPrinted && Number.isFinite(post.printOrder) && post.printOrder >= PART_TWO_FROM) {
        seamPrinted = true;
        seamHtml = partSeamHtml(lang);
      }
      if (darkSections.has(post.section) && !seenDark.has(post.section)) {
        seenDark.add(post.section);
        pages.push(darkOpener(post));
      }
      const articleHead = `${seamHtml}<header class="article-head">
    <div class="mast"><span>${escapeHtml(sectionName(post))}</span><span>${escapeHtml(label)}</span></div>
    <p class="kicker">${kickerHtml(post.kicker || sectionName(post))}</p>
    <h1>${escapeHtml(post.title)}</h1>
    ${post.dek ? `<p class="dek">${escapeHtml(post.dek)}</p>` : ''}
    ${levelBadgeHtml(post, lang)}
  </header>`;
      const articleClasses = `page article${item.longRead ? ' long-read' : ''}${post.printPageBreak ? ' print-new-page' : ''}${/^top-10-verbs/.test(post.slug) ? ' verb-guide' : ''}${post.presentation === 'handwritten-letter' ? ' handwritten-letter' : ''}${post.presentation === 'handwritten-facsimile' ? ' handwritten-facsimile' : ''}`;

      // A recipe book prints one recipe per sheet: the masthead and the menu open the
      // piece, then every recipe gets its own page with the origin language on the left
      // and the edition's language on the right.
      if (post.presentation === 'recipe-book') {
        const intro = [];
        const recipes = [];
        const tail = [];
        let inRecipes = false;
        for (const block of post.blocks || []) {
          if (block && block.type === 'recipe') { inRecipes = true; recipes.push(block); }
          else (inRecipes ? tail : intro).push(block);
        }
        pages.push(`<section class="${articleClasses}">
  ${articleHead}
  ${studyBoxHtml(studyFor(volume, post.slug, lang), lang)}
  <div class="article-body">${renderBlocks(post, volume, intro)}</div>
</section>`);
        for (const recipe of recipes) {
          pages.push(`<section class="page article recipe-page" data-recipe="${escapeHtml(recipe.title || '')}">
  <div class="article-body">${renderBlocks(post, volume, [recipe])}</div>
</section>`);
        }
        if (tail.length) {
          pages.push(`<section class="page article recipe-page">
  <div class="article-body">${renderBlocks(post, volume, tail)}</div>
</section>`);
        }
        return;
      }

      // The crossword is a page, not a block in the flow: the grid, the two clue columns
      // and the word bank sit together on one sheet, and the how-to copy keeps the page
      // before it. A grid that flowed on from the prose pushed the clues to a second
      // page and left the reader holding a puzzle with nothing to solve it by.
      const puzzleAt = (post.blocks || []).findIndex((block) => block && block.type === 'crossword');
      if (puzzleAt >= 0) {
        const before = (post.blocks || []).slice(0, puzzleAt);
        const puzzle = (post.blocks || [])[puzzleAt];
        const after = (post.blocks || []).slice(puzzleAt + 1);
        if (before.length) {
          pages.push(`<section class="${articleClasses}">
  ${articleHead}
  ${studyBoxHtml(studyFor(volume, post.slug, lang), lang)}
  <div class="article-body">${renderBlocks(post, volume, before)}</div>
</section>`);
        }
        // No mast here: the page already carries the stamped running head, and a printed
        // mast under it printed the section name twice.
        pages.push(`<section class="page article crossword-page">
  <p class="kicker">${kickerHtml(post.kicker || sectionName(post))}</p>
  <h1 class="cw-page-title">${escapeHtml(post.title)}</h1>
  <div class="article-body cw-page-body">${renderBlocks(post, volume, [{ ...puzzle, title: '' }, ...after])}</div>
</section>`);
        return;
      }

      pages.push(`<section class="${articleClasses}">
  ${articleHead}
  ${studyBoxHtml(studyFor(volume, post.slug, lang), lang)}
  <div class="article-body">${articleBodyHtml(post, volume)}</div>
</section>`);
    });
  });

  if (studyEntries.length) pages.push(wordIndexHtml(studyEntries, lang, label));

  const notesLabel = { en: 'Your notes', fr: 'Vos notes', ru: 'Ваши заметки' }[lang] || 'Your notes';
  const notesTitle = {
    en: 'Words I want to say out loud',
    fr: 'Les mots que je veux dire à voix haute',
    ru: 'Слова, которые я хочу сказать вслух'
  }[lang] || 'Words I want to say out loud';
  pages.push(`<section class="page notes-page">
  <div class="mast"><span>${escapeHtml(notesLabel)}</span><span>${escapeHtml(label)}</span></div>
  <h2 class="wi-title">${escapeHtml(notesTitle)}</h2>
  <div class="note-lines">${Array.from({ length: 21 }, () => '<div class="note-line"></div>').join('')}</div>
</section>`);

  pages.push(`<section class="page colophon-page">
  <div class="mast"><span>${escapeHtml(credits.title)}</span><span>${escapeHtml(label)}</span></div>
  <h2 class="colophon-title">${escapeHtml(credits.title)}</h2>
  <p class="colophon-lede">${escapeHtml(title)} · COSYmagazine · ${escapeHtml(label)}</p>
  <div class="colophon-section">
    <h3>${escapeHtml(credits.editorial)}</h3>
    <p class="colophon-copy">${escapeHtml(colophonCopy.editorial)}</p>
  </div>
  <div class="colophon-section">
    <h3>${escapeHtml(credits.typefaces)}</h3>
    <p class="colophon-copy"><strong>Bodoni Moda</strong> · Fraunces · EB Garamond · JOST · <em>Caveat</em></p>
  </div>
  <div class="colophon-section">
    <h3>${escapeHtml(credits.images)}</h3>
    <p class="colophon-copy">${escapeHtml(colophonCopy.images)}</p>
  </div>
  <div class="colophon-section">
    <h3>${escapeHtml(credits.rights)}</h3>
    <p class="colophon-copy">© 2020–${escapeHtml(volume.slice(0, 4))} COSYlanguages. ${escapeHtml(colophonCopy.rights)}</p>
  </div>
  <img class="colophon-logo" src="${iconUri('cosy-languages')}" alt="COSYlanguages">
  <p class="colophon-foot">${articleCount} ${escapeHtml(countWord(articleCount, countArticles))} · ${formatNumber(totalWords)} ${escapeHtml(wordsForms ? countWord(totalWords, wordsForms) : wordsUnit)} · © ${escapeHtml(volume.slice(0, 4))} COSYlanguages</p>
</section>`);

  pages.push(`<section class="page back-cover">
  <img class="back-logo" src="${iconUri('cosy-languages')}" alt="COSYlanguages">
  <div class="back-brand">COSYMAGAZINE</div>
  <p class="back-issue">${escapeHtml(issueWord)} 01 · ${escapeHtml(issueMonths)}</p>
  <p class="back-url">cosylanguages.github.io/COSYmagazine</p>
</section>`);

  // Body copy carries its own volume strings ("Vol. 2026 — ..."), and a bare year would
  // print a different volume on every edition. Normalise them the way the web build does.
  const volumeMonth = volume.split('.')[1] || '';
  const bodyHtml = pages.join('\n').replace(/\bVol\.\s*(\d{4})(?!\.\d)/g,
    (m, year) => `Vol. ${year}.${volumeMonth}`);

  return `<!doctype html>
<html lang="${escapeHtml(lang)}"><head><meta charset="utf-8">
<title>${escapeHtml(`${title} — ${label}`)}</title>
<meta name="author" content="COSYmagazine · COSYlanguages">
<meta name="description" content="${escapeHtml(`${title}. ${label}. ${articleCount} ${countWord(articleCount, countArticles)}, ${totalWords} ${wordsUnit}.`)}">
<meta name="keywords" content="${escapeHtml(`COSYmagazine, language learning, ${title}, ${label}`)}">
<meta name="generator" content="COSYmagazine print edition">
<style>${proofFontFaceCss()}</style>
<style>${caveatFontFaceCss()}</style>
<style>${printCss(lang)}</style>
</head><body>
${bodyHtml}
</body></html>`;
}

// A4 content box: 210 - 2*18 mm wide, 297 - 16 - 18 mm tall.
const PAGE_CONTENT_MM = { width: 174, height: 263 };
const MM_TO_PX = 96 / 25.4;

function countPdfPages(buffer) {
  return (buffer.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
}

/**
 * Removes the parts of the article markup that only work on the website. Doing this in
 * the live DOM keeps the printed edition from depending on a regex over nested HTML,
 * and it runs before pagination so removed chrome does not skew the page numbers.
 */
function cleanPrintDom() {
  const drop = [
    '.print-running-header', '.page-break-hint', '.verb-map-container', '.sr-only',
    '.fulllist-btn', '.quiz-mark', '.podcast-box', '.podcast-embed',
    '.flip-nav', '.dog-ear', 'audio', '.read-more-link'
  ];
  document.querySelectorAll(drop.join(',')).forEach((el) => el.remove());
  // Source blocks are wrapped in unclassed layout divs. `column-span: all` only works on
  // a direct child of the two-column body, so unwrap those structural wrappers: a table
  // or figure then sits at the top level and can span the gutter. Boxes that paint a
  // background or a grid keep their box.
  document.querySelectorAll('.article-body').forEach((body) => {
    // Flipbook "page" sections and unclassed layout divs are web groupings; on paper they
    // only stand between a table and the column context that lets it span the gutter.
    for (const el of [...body.querySelectorAll('.gazette-page-spread, div:not([class])')]) {
      const style = el.getAttribute('style') || '';
      if (/background|border|display\s*:\s*grid/.test(style)) continue;
      el.replaceWith(...el.childNodes);
    }
  });
  // Source tables and cells carry web paint: `border="1"`, tinted backgrounds, fixed
  // widths. On paper that reads as a Word document, and a fixed width overflows the
  // measure. Keep the structure, drop the paint; the print sheet supplies the rules.
  const PAINT = /^(border|border-(top|right|bottom|left|radius|collapse|spacing)|background|background-color|width|min-width|max-width|box-shadow|float|display|padding)\s*:/i;
  document.querySelectorAll('.article-body table, .article-body thead, .article-body tbody, .article-body tr, .article-body th, .article-body td, .article-body colgroup, .article-body col').forEach((el) => {
    const style = el.getAttribute('style');
    if (style) {
      const kept = style.split(';').filter((d) => d.trim() && !PAINT.test(d.trim())).join(';');
      if (kept) el.setAttribute('style', kept); else el.removeAttribute('style');
    }
    ['border', 'cellpadding', 'cellspacing', 'width', 'height', 'bgcolor', 'valign'].forEach((a) => el.removeAttribute(a));
  });
  // `break-inside: avoid` on a block taller than the space left on the page moves the
  // whole block and leaves the page half empty. Tall blocks may break; short ones still
  // stay whole, which is what the rule is for.
  const PAGE_CONTENT_PX = 1000;
  document.querySelectorAll('.article-body > *, .article-body .mc, .article-body table, .article-body .gazette-marginalia').forEach((el) => {
    if (el.offsetHeight > PAGE_CONTENT_PX * 0.52) {
      el.style.breakInside = 'auto';
      el.style.pageBreakInside = 'auto';
    }
  });
  document.querySelectorAll('.article-body').forEach((body) => {
    [...body.children].forEach((child) => {
      if (child.querySelector && child.querySelector('table')) child.classList.add('print-wide');
    });
  });
  // The edition banner is the article's opener, but the source embeds it after the first
  // block. Move it to the top so it prints as a full-width strip above the columns.
  document.querySelectorAll('.article-body').forEach((body) => {
    const banner = body.querySelector(':scope > .august-issue-banner');
    if (banner && body.firstElementChild !== banner) body.prepend(banner);
  });
  // Reader-only buttons ("Print this page", "Show all") do nothing on paper. Quiz
  // options are buttons too, and they are study content, so they stay.
  document.querySelectorAll('button:not(.quiz-option-btn)').forEach((button) => button.remove());
  // Cross-sell banners ("View the master guide") end in a call-to-action button that
  // does nothing on paper. Drop the whole banner rather than leave a dead button.
  document.querySelectorAll('.article-body a.button').forEach((link) => {
    const body = link.closest('.article-body');
    let box = link;
    while (box.parentElement && box.parentElement !== body) box = box.parentElement;
    if (box.parentElement === body) box.remove();
  });
  // Link grids ("open the guide in another language", "read more") are navigation for a
  // browser. A block that is almost nothing but links has no reading value on paper.
  document.querySelectorAll('.article-body section, .article-body div, .article-body nav').forEach((el) => {
    const links = el.querySelectorAll('a[href$=".html"], a[href^="http"]');
    if (links.length >= 4 && el.querySelectorAll('p').length <= 1) el.remove();
  });
  // Internal anchors (#page-2 and friends) are flipbook navigation. Keep the words,
  // drop the link so the printed page has no dead affordance.
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    const parent = a.parentNode;
    while (a.firstChild) parent.insertBefore(a.firstChild, a);
    parent.removeChild(a);
  });
}

/** Everything a title search must ignore: spacing is inserted by letter-spacing. */
function normaliseForSearch(text) {
  return String(text)
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/(\p{L})-\s+(?=\p{L})/gu, '$1')
    .replace(/\s+/g, '');
}

/**
 * Finds the printed page of every article by reading the rendered PDF. Chromium cannot
 * report where a section broke, and measuring the DOM guesses wrong as soon as a
 * `break-inside` rule or a spanning block pushes content to another page. Reading the
 * actual text layer is exact: each article opens with its own headline.
 *
 * Returns `{ [slug]: page }` in physical page numbers (the cover is page 1), or null
 * when any headline cannot be found.
 */
async function locateArticles(bodyBytes, articles, contentsLabel) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(bodyBytes),
    useSystemFonts: true,
    isEvalSupported: false
  });
  const doc = await loadingTask.promise;
  try {
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(normaliseForSearch(content.items.map((item) => item.str).join('')));
    }
    const located = {};
    const titleNeedles = articles.map((article) => normaliseForSearch(article.title));
    const contentsNeedle = normaliseForSearch(contentsLabel || '');
    // The contents page repeats every headline, so searching from it would map every
    // article to page 3. Skip the contents pages before looking for article pages.
    let cursor = 0;
    while (cursor < pages.length) {
      const text = pages[cursor];
      const headlineHits = titleNeedles.filter((needle) => text.includes(needle)).length;
      if (text.includes(contentsNeedle) || headlineHits >= 5) cursor += 1;
      else break;
    }
    for (const article of articles) {
      const needle = normaliseForSearch(article.title);
      let found = -1;
      for (let i = cursor; i < pages.length; i += 1) {
        if (pages[i].includes(needle)) { found = i; break; }
      }
      if (found === -1) return null;
      located[article.slug] = found + 2; // body index -> physical page (cover is 1)
      cursor = found;
    }
    // Zone openers are near-empty pages, and they name their own zone, so the running
    // foot must not repeat the previous article's desk over them.
    const sparse = pages.map((text) => text.length < 400);
    return { located, sparse, pages, cursor };
  } finally {
    await loadingTask.destroy();
  }
}

function applyContentsPages(map) {
  document.querySelectorAll('[data-toc-page]').forEach((el) => {
    const target = map[el.dataset.tocPage];
    if (el.dataset.tocFallback == null) el.dataset.tocFallback = el.textContent;
    if (target) el.textContent = String(target).padStart(Number(el.dataset.tocPad || 0), '0');
  });
}

function restoreContentsFallback() {
  document.querySelectorAll('[data-toc-page]').forEach((el) => {
    if (el.dataset.tocFallback != null) el.textContent = el.dataset.tocFallback;
  });
}

function applyWordIndexPages({ map, prefix }) {
  document.querySelectorAll('[data-wi-term]').forEach((el) => {
    if (el.dataset.wiFallback == null) el.dataset.wiFallback = el.textContent;
    const page = map[el.dataset.wiTerm];
    el.textContent = page ? `${prefix} ${page}` : '—';
  });
}

function restoreWordIndexFallback() {
  document.querySelectorAll('[data-wi-term]').forEach((el) => {
    if (el.dataset.wiFallback != null) el.textContent = el.dataset.wiFallback;
  });
}

function findWordIndexPage(inspection, indexTitle) {
  if (!inspection) return 0;
  const needle = normaliseForSearch(indexTitle);
  for (let i = inspection.pages.length - 1; i >= inspection.cursor; i -= 1) {
    if (inspection.pages[i].includes(needle)) return i + 2;
  }
  return 0;
}

/** Physical page of the first printed occurrence of each glossary term. */
function wordIndexPageMap(inspection, entries, indexTitle) {
  const map = {};
  if (!inspection) return map;
  const indexPage = findWordIndexPage(inspection, indexTitle);
  const stop = indexPage ? indexPage - 2 : inspection.pages.length;
  for (const entry of entries) {
    const termNeedle = normaliseForSearch(entry.match || entry.term);
    let page = 0;
    for (let i = inspection.cursor; i < stop; i += 1) {
      if (inspection.pages[i].includes(termNeedle)) { page = i + 2; break; }
    }
    map[entry.term] = page || inspection.located[entry.slug] || 0;
  }
  return map;
}

/** A Unicode face for the desk names: the editions print in Cyrillic as well as Latin. */
const RUNNING_FONT_CANDIDATES = [
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/TTF/DejaVuSans.ttf',
  '/Library/Fonts/Arial Unicode.ttf'
];

async function embedRunningFont(pdfDoc) {
  for (const file of RUNNING_FONT_CANDIDATES) {
    if (!fs.existsSync(file)) continue;
    try {
      const fontkit = require('@pdf-lib/fontkit');
      pdfDoc.registerFontkit(fontkit.default || fontkit);
      return await pdfDoc.embedFont(fs.readFileSync(file), { subset: true });
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Folios live in the bottom margin, drawn after the merge so the cover stays clean.
 * The desk name rides with them: Chromium cannot print a per-page running head, and a
 * continuation page of a long article would otherwise carry nothing but a number.
 */
async function drawFolios(pdfDoc, font, color, running) {
  const { rgb } = require('pdf-lib');
  const deskFont = running && running.font ? running.font : font;
  const darkPages = (running && running.darkPages) || new Set();
  const startPages = (running && running.startPages) || new Set();
  const backmatterPage = running && running.backmatterPage;
  const darkColor = (running && running.darkColor) || color;
  const tracking = 0.55;
  const size = 6.5;
  const pages = pdfDoc.getPages();
  pages.forEach((page, index) => {
    if (index === 0) return; // the cover carries no folio
    if (index === pages.length - 1) return; // the back cover carries its own URL
    const { width, height } = page.getSize();
    const baseline = 10 * (72 / 25.4);
    const inset = 19 * (72 / 25.4);
    const number = String(index + 1);
    const dark = darkPages.has(index + 1);
    const ink = dark ? darkColor : color;
    page.drawLine({
      start: { x: inset, y: baseline + 4 * (72 / 25.4) },
      end: { x: width - inset, y: baseline + 4 * (72 / 25.4) },
      thickness: 0.4,
      color: ink,
      opacity: dark ? 0.55 : 0.35
    });
    page.drawText('COSYmagazine', { x: inset, y: baseline, size, font, color: ink });
    page.drawText(number, {
      x: width - inset - font.widthOfTextAtSize(number, size),
      y: baseline,
      size,
      font,
      color: ink
    });

    const desk = running && running.desks.get(index + 1);
    if (desk) {
      const text = desk.toLocaleUpperCase();
      const deskWidth = deskFont.widthOfTextAtSize(text, size) + tracking * (text.length - 1);
      page.drawText(text, {
        x: (width - deskWidth) / 2,
        y: baseline,
        size,
        font: deskFont,
        color: ink,
        characterSpacing: tracking
      });
    }

    if (!dark && !startPages.has(index + 1)
      && !(backmatterPage && index + 1 >= backmatterPage)) {
      const top = height - 9 * (72 / 25.4);
      const topText = desk ? desk.toLocaleUpperCase() : 'COSYmagazine';
      page.drawLine({
        start: { x: inset, y: height - 11.5 * (72 / 25.4) },
        end: { x: width - inset, y: height - 11.5 * (72 / 25.4) },
        thickness: 0.4,
        color: ink,
        opacity: dark ? 0.55 : 0.22
      });
      page.drawText(topText, {
        x: inset,
        y: top,
        size: 5.9,
        font: deskFont,
        color: rgb(0.06, 0.43, 0.34),
        characterSpacing: tracking
      });
      const issue = (running && running.label) || '';
      if (issue) {
        const issueWidth = deskFont.widthOfTextAtSize(issue.toLocaleUpperCase(), 5.9)
          + tracking * (issue.length - 1);
        page.drawText(issue.toLocaleUpperCase(), {
          x: width - inset - issueWidth,
          y: top,
          size: 5.9,
          font: deskFont,
          color: rgb(0.42, 0.42, 0.40),
          characterSpacing: tracking
        });
      }
    }
  });
}

/**
 * Maps every printed page to the desk it belongs to, so the running foot can name it.
 * Pages between an article's headline and the next headline are that article's; the
 * appendix owns everything to the end. Near-empty opener pages are left unlabelled.
 */
function runningDesks(volume, lang, posts, located, sparse, pageCount) {
  const desks = new Map();
  if (!located) return desks;
  const dict = i18nDict(lang);
  const catalog = dict.catalog || {};
  const sectionDict = dict.section || {};
  const starts = [];
  for (const post of posts) {
    const page = located[post.slug];
    if (!page) continue;
    starts.push({
      page,
      desk: sectionDict[post.section] || String(post.section || '').replace(/_/g, ' ')
    });
  }
  if (located.__wordindex__) {
    starts.push({ page: located.__wordindex__, desk: (STUDY_LABELS[lang] || STUDY_LABELS.en).indexTitle });
  }
  starts.sort((a, b) => a.page - b.page);
  starts.forEach((start, index) => {
    const end = index + 1 < starts.length ? starts[index + 1].page - 1 : pageCount;
    for (let page = start.page; page <= end; page += 1) {
      if (page > pageCount) break;
      if (sparse && sparse[page - 2]) continue;
      desks.set(page, start.desk);
    }
  });
  return desks;
}

async function buildPdf(volume, lang, outPath, keepHtml) {
  const title = localizedIssueTitle(volume, lang) || volume;
  const label = editionLabel(volume, lang);
  const { chromium } = require('playwright');
  const html = await buildHtml(volume, lang);
  const coverHtml = await buildCoverHtml(volume, lang, title);
  const htmlPath = outPath.replace(/\.pdf$/i, '.html');
  const coverPath = outPath.replace(/\.pdf$/i, '.cover.html');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(htmlPath, html);
  fs.writeFileSync(coverPath, coverHtml);

  const posts = loadEdition(volume, lang);
  const studyEntries = collectStudyEntries(volume, posts, lang);
  const studyLabels = STUDY_LABELS[lang] || STUDY_LABELS.en;
  const contentsLabel = (i18nDict(lang).catalog || {}).contents || 'Contents';
  let locatedPages = null;
  let sparsePages = null;

  const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
  const browser = await chromium.launch({ headless: true });
  let coverBytes;
  let bodyBytes;
  try {
    const printOptions = { printBackground: true, preferCSSPageSize: true };

    const coverPage = await browser.newPage();
    await coverPage.goto(pathToFileURL(coverPath).href, { waitUntil: 'load' });
    await coverPage.evaluate(() => document.fonts.ready);
    coverBytes = await coverPage.pdf(printOptions);
    await coverPage.close();

    const page = await browser.newPage();
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
    await page.evaluate(cleanPrintDom);
    await page.evaluate(() => document.fonts.ready);
    bodyBytes = await page.pdf(printOptions);

    // The contents page is printed once with word counts, then the real page numbers are
    // read back from that PDF and written in. The second print keeps the same pagination
    // because the numbers occupy a fixed-width column, and the page count is checked to
    // prove it; if anything moved, the word counts stay rather than print wrong numbers.
    const inspection = await locateArticles(bodyBytes, posts, contentsLabel);
    if (inspection) {
      const { located } = inspection;
      const before = countPdfPages(bodyBytes);
      const wiMap = wordIndexPageMap(inspection, studyEntries, studyLabels.indexTitle);
      const wiPage = findWordIndexPage(inspection, studyLabels.indexTitle);
      if (wiPage) located.__wordindex__ = wiPage;
      await page.evaluate(applyContentsPages, located);
      await page.evaluate(applyWordIndexPages, { map: wiMap, prefix: studyLabels.pagePrefix });
      const numbered = await page.pdf(printOptions);
      if (countPdfPages(numbered) === before) {
        bodyBytes = numbered;
      } else {
        await page.evaluate(restoreContentsFallback);
        await page.evaluate(restoreWordIndexFallback);
      }
      locatedPages = located;
      sparsePages = inspection.sparse;
    }
  } finally {
    await browser.close();
  }

  const merged = await PDFDocument.create();
  const coverDoc = await PDFDocument.load(coverBytes);
  const bodyDoc = await PDFDocument.load(bodyBytes);
  const [cover] = await merged.copyPages(coverDoc, [0]);
  merged.addPage(cover);
  for (const bodyPage of await merged.copyPages(bodyDoc, bodyDoc.getPageIndices())) {
    merged.addPage(bodyPage);
  }
  const folioFont = await merged.embedFont(StandardFonts.Helvetica);
  const runningFont = await embedRunningFont(merged);
  const darkPages = new Set();
  if (locatedPages) {
    for (const post of posts) {
      if ((post.section === 'wonder_column' || post.section === 'culinary_salon')
        && locatedPages[post.slug]) darkPages.add(locatedPages[post.slug] - 1);
    }
  }
  darkPages.add(merged.getPageCount()); // back cover
  const startPages = new Set([2, ...(locatedPages ? Object.values(locatedPages) : [])]);
  await drawFolios(merged, folioFont, rgb(0.42, 0.42, 0.40), {
    font: runningFont,
    desks: runningDesks(volume, lang, posts, locatedPages, sparsePages, merged.getPageCount()),
    darkPages,
    startPages,
    backmatterPage: locatedPages && locatedPages.__wordindex__,
    darkColor: rgb(0.75, 0.90, 0.87),
    label
  });

  merged.setTitle(`${title} — ${label}`);
  merged.setAuthor('COSYmagazine · COSYlanguages');
  merged.setSubject(`${title}. ${label}.`);
  merged.setKeywords(['COSYmagazine', 'language learning', title, label]);
  merged.setCreator('COSYmagazine print edition');
  merged.setProducer('COSYmagazine print edition');

  const pdf = Buffer.from(await merged.save());
  fs.writeFileSync(outPath, pdf);

  if (!keepHtml) {
    fs.unlinkSync(htmlPath);
    fs.unlinkSync(coverPath);
  }

  if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Error('Output is not a valid PDF.');
  return { bytes: pdf.length, pages: merged.getPageCount() };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const langs = options.allLangs ? editionLanguages(options.volume) : [options.lang];

  for (const lang of langs) {
    const out = options.out && langs.length === 1
      ? path.resolve(options.out)
      : path.join(ROOT, 'private-issues', `cosymagazine-${options.volume}-${lang}.pdf`);
    const { bytes, pages } = await buildPdf(options.volume, lang, out, options.keepHtml);
    console.log(`✅ ${path.relative(ROOT, out)} — ${pages} pages, ${(bytes / 1024).toFixed(0)} KB`);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`❌ ${error.message}`);
    process.exit(1);
  });
}

module.exports = { buildHtml, buildPdf, loadEdition, editionLanguages, runningDesks, STUDY_LABELS };
