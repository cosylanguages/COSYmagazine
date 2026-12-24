/**
 * scripts/build/lib/blocks.js
 * Renders article content blocks (headings, paragraphs, lists, quotes, quiz cards)
 * to the HTML that appears inside the reading spread.
 *
 * Callers pass `{ isFirstParagraph, slug, lang }` so the same renderer can be used
 * for any post without shared mutable state.
 */

const { escapeHtml, parseFormattedText } = require('./text.js');
const { blockAudioUrl } = require('./audio.js');

// Labels for the Top 10 "full list" toolbar (languages without a native entry fall back to English)
const FULLLIST_LABELS = {
  en: { list: 'The full list', print: 'Print', pdf: 'Save as PDF', csv: 'Table (CSV)' },
  fr: { list: 'La liste complète', print: 'Imprimer', pdf: 'Enregistrer en PDF', csv: 'Tableau (CSV)' },
  it: { list: 'L’elenco completo', print: 'Stampa', pdf: 'Salva in PDF', csv: 'Tabella (CSV)' },
  ru: { list: 'Полный список', print: 'Печать', pdf: 'Сохранить в PDF', csv: 'Таблица (CSV)' },
  el: { list: 'Ολόκληρη η λίστα', print: 'Εκτύπωση', pdf: 'Αποθήκευση σε PDF', csv: 'Πίνακας (CSV)' },
  es: { list: 'La lista completa', print: 'Imprimir', pdf: 'Guardar como PDF', csv: 'Tabla (CSV)' },
  de: { list: 'Die vollständige Liste', print: 'Drucken', pdf: 'Als PDF speichern', csv: 'Tabelle (CSV)' },
  pt: { list: 'A lista completa', print: 'Imprimir', pdf: 'Guardar como PDF', csv: 'Tabela (CSV)' }
};

// Default mistake-card labels. Posts may still override any label through
// block.labels; this map is only the fallback when a translation omits them.
const QUIZ_LABELS = {
  en: { wrong: 'Not quite', right: 'Say this', why: 'Why it happens', rule: 'The COSY rule', examples: 'More examples', turn: 'Your turn' },
  fr: { wrong: 'Pas tout à fait', right: 'Dites plutôt', why: 'Pourquoi cette erreur', rule: 'La règle COSYlanguages', examples: 'Plus d’exemples', turn: 'À vous de jouer' },
  it: { wrong: 'Non proprio', right: 'Meglio dire', why: 'Perché si sbaglia', rule: 'La regola COSYlanguages', examples: 'Altri esempi', turn: 'Tocca a te' },
  ru: { wrong: 'Не совсем так', right: 'Лучше сказать', why: 'Почему возникает ошибка', rule: 'Правило COSYlanguages', examples: 'Ещё примеры', turn: 'Ваш ход' },
  el: { wrong: 'Όχι ακριβώς', right: 'Πείτε το έτσι', why: 'Γιατί συμβαίνει', rule: 'Ο κανόνας COSYlanguages', examples: 'Περισσότερα παραδείγματα', turn: 'Η σειρά σας' },
  es: { wrong: 'No del todo', right: 'Mejor decir', why: 'Por qué ocurre', rule: 'La regla COSYlanguages', examples: 'Más ejemplos', turn: 'Te toca' },
  de: { wrong: 'Nicht ganz', right: 'Besser so', why: 'Warum der Fehler passiert', rule: 'Die COSYlanguages-Regel', examples: 'Weitere Beispiele', turn: 'Du bist dran' },
  pt: { wrong: 'Ainda não', right: 'Melhor dizer', why: 'Porque acontece', rule: 'A regra COSYlanguages', examples: 'Mais exemplos', turn: 'A sua vez' },
  hy: { wrong: 'Այնքան էլ չէ', right: 'Ասա՛ այսպես', why: 'Ինչու է այդպես լինում', rule: 'COSYlanguages-ի կանոնը', examples: 'Ավելի օրինակներ', turn: 'Ձեր հերթն է' },
  ka: { wrong: 'მთლად ასე არ არის', right: 'ასე თქვი', why: 'რატომ ხდება ასე', rule: 'COSYlanguages-ის წესი', examples: 'მეტი მაგალითი', turn: 'თქვენი ჯერია' },
  tt: { wrong: 'Төгәл түгел', right: 'Менә шулай әйтегез', why: 'Ни өчен була', rule: 'COSYlanguages кагыйдәсе', examples: 'Күбрәк мисаллар', turn: 'Сезнең чират' },
  ba: { wrong: 'Төгәл түгел', right: 'Ошолай әйтегеҙ', why: 'Ни өсөн була', rule: 'COSYlanguages ҡағиҙәһе', examples: 'Күберәк миҫалдар', turn: 'Һеҙҙең сират' },
  br: { wrong: 'Ket penn-da-benn', right: 'Lavaret evel-hen', why: 'Perak e c’hoarvez', rule: 'Reolenn COSYlanguages', examples: 'Muioc’h a skouerioù', turn: 'Ho tro' },
  cv: { wrong: 'Тӗрӗс мар', right: 'Ҫапла кала', why: 'Мӗншӗн пулать', rule: 'COSYlanguages правили', examples: 'Ытларах тӗслӗхсем', turn: 'Сирӗн черет' }
};

// Level-up boxes are optional B1–C1 enrichment on the full editions. The labels are
// chrome; the boxes themselves are authored in the edition language.
const LEVEL_UP_LABELS = {
  en: { kicker: 'Level up', exam: 'Exam note' },
  fr: { kicker: 'Niveau supérieur', exam: 'Note d’examen' },
  ru: { kicker: 'Выше уровня', exam: 'На экзамене' }
};

// Crossword chrome. The puzzle itself is authored in the post; only these three words
// are interface copy, so they follow the edition language like the rest of the page.
const CROSSWORD_LABELS = {
  en: { across: 'Across', down: 'Down', answers: 'Answers', wordBank: 'Word bank' },
  fr: { across: 'Horizontal', down: 'Vertical', answers: 'Solutions', wordBank: 'Banque de mots' },
  it: { across: 'Orizzontali', down: 'Verticali', answers: 'Soluzioni', wordBank: 'Banca delle parole' },
  ru: { across: 'По горизонтали', down: 'По вертикали', answers: 'Ответы', wordBank: 'Слова-ответы' },
  el: { across: 'Οριζόντια', down: 'Κάθετα', answers: 'Λύσεις', wordBank: 'Τράπεζα λέξεων' },
  es: { across: 'Horizontales', down: 'Verticales', answers: 'Soluciones', wordBank: 'Banco de palabras' },
  de: { across: 'Waagerecht', down: 'Senkrecht', answers: 'Lösungen', wordBank: 'Wörterliste' },
  pt: { across: 'Horizontais', down: 'Verticais', answers: 'Soluções', wordBank: 'Banco de palavras' }
};

/**
 * Standard crossword numbering: a cell takes the next number when it starts an
 * across or a down entry. Derived from the grid so the author never renumbers.
 */
function crosswordNumbering(grid) {
  const numbers = grid.map((row) => row.split('').map(() => 0));
  const isLetter = (r, c) => {
    if (r < 0 || c < 0 || r >= grid.length || c >= grid[0].length) return false;
    return grid[r][c] !== '#' && grid[r][c] !== '.';
  };
  let next = 1;
  for (let r = 0; r < grid.length; r += 1) {
    for (let c = 0; c < grid[0].length; c += 1) {
      if (!isLetter(r, c)) continue;
      const startsAcross = !isLetter(r, c - 1) && isLetter(r, c + 1);
      const startsDown = !isLetter(r - 1, c) && isLetter(r + 1, c);
      if (startsAcross || startsDown) numbers[r][c] = next++;
    }
  }
  return numbers;
}

function bankKey(word) {
  let h = 7;
  for (let i = 0; i < word.length; i += 1) h = (h * 31 + word.charCodeAt(i)) % 100003;
  return h;
}

function renderCrosswordHtml(block, lang) {
  const t = CROSSWORD_LABELS[lang] || CROSSWORD_LABELS.en;
  const grid = Array.isArray(block.grid) ? block.grid : [];
  if (!grid.length) return '';
  const cols = Math.max(...grid.map((row) => row.length));
  const numbers = crosswordNumbering(grid);

  // The grid is the puzzle, not the solution: the authored letters only feed the word
  // bank, so every open cell prints empty and carries nothing but its clue number.
  const cells = grid.map((row, r) => row.split('').map((ch, c) => {
    if (ch === '#') return '<span class="cw-cell cw-block" aria-hidden="true"></span>';
    if (ch === '.') return '<span class="cw-cell cw-blank" aria-hidden="true"></span>';
    const num = numbers[r][c] ? `<span class="cw-num">${numbers[r][c]}</span>` : '';
    return `<span class="cw-cell">${num}<span class="cw-letter"></span></span>`;
  }).join('')).join('');

  // Authored entries may arrive in any order; readers expect clue numbers to climb.
  const byNumber = (entries) => [...(entries || [])].sort((a, b) => a.number - b.number);

  const clueList = (entries) => byNumber(entries).map((entry) => `
      <li><span class="cw-clue-num">${entry.number}</span> ${parseFormattedText(entry.clue)}</li>`).join('');

  // A word bank gives the answers without their positions, which is what makes the
  // puzzle solvable at A2. Order by a stable hash so it never follows the clue order.
  const bankWords = [...new Set([...(block.across || []), ...(block.down || [])]
    .map((entry) => String(entry.answer || '').trim().toUpperCase())
    .filter(Boolean))]
    .sort((a, b) => (bankKey(a) - bankKey(b)) || a.localeCompare(b));
  const wordBank = bankWords.length && block.wordBank !== false
    ? `<div class="crossword-wordbank">
    <span class="crossword-wordbank-label">${escapeHtml(t.wordBank)}</span>
    <span class="crossword-wordbank-body">${bankWords.map((w) => escapeHtml(w)).join(' · ')}</span>
  </div>`
    : '';

  const answers = block.showAnswers
    ? `<div class="crossword-answers">
    <h5 class="crossword-answers-title">${t.answers}</h5>
    <p class="crossword-answers-body">${byNumber(block.across).map((e) => `${e.number}. ${escapeHtml(e.answer || '')}`).join(' · ')}<br>${byNumber(block.down).map((e) => `${e.number}. ${escapeHtml(e.answer || '')}`).join(' · ')}</p>
  </div>`
    : '';

  return `
<figure class="crossword" style="--cw-cols:${cols};--cw-rows:${grid.length}">
  <div class="crossword-board">
  ${block.title ? `<figcaption class="crossword-title">${parseFormattedText(block.title)}</figcaption>` : ''}
  <div class="crossword-grid">${cells}</div>
  </div>
  <div class="crossword-clues">
    <div class="crossword-clue-col">
      <h5 class="crossword-clue-head">${t.across}</h5>
      <ul class="crossword-clue-list">${clueList(block.across)}</ul>
    </div>
    <div class="crossword-clue-col">
      <h5 class="crossword-clue-head">${t.down}</h5>
      <ul class="crossword-clue-list">${clueList(block.down)}</ul>
    </div>
  </div>
  ${wordBank}
  ${answers}
</figure>`;
}

function renderQuizCardHtml(q) {
  const optionsHtml = (q.options || []).map((opt, i) => `
        <button type="button" class="quiz-option-btn" data-correct="${i === q.correctIndex ? 'true' : 'false'}">
          <span class="quiz-mark" aria-hidden="true">○</span> <span>${parseFormattedText(opt)}</span>
        </button>
      `).join('');
  return `
<div class="gazette-quiz-card" data-quiz>
  <h4 class="quiz-question">${parseFormattedText(q.question)}</h4>
  <div class="quiz-options-list" role="group">${optionsHtml}</div>
  ${q.explanation ? `<p class="quiz-explanation" hidden aria-live="polite">${parseFormattedText(q.explanation)}</p>` : ''}
</div>`;
}

// A marginal note is labelled, and the label says what kind of note it is. Each kind
// carries its own colour so a reader can tell a research prompt from a did-you-know
// without reading the label. Titles are authored in the post's language, so the match
// is a stem per language; `kind` on the block wins when an author wants it explicit.
const MARGINALIA_KINDS = [
  ['research-question', /research question|research spark|question de recherche|étincelle de recherche|вопрос для исследования|исследовательск|pregunta de investigaci|pergunta de investiga|domanda di ricerca|forschungsfrage|araşdırma/i],
  ['did-you-know', /did you know|le saviez-vous|а вы знали|знали ли вы|sapevi che|lo sapevi|¿sabías|você sabia|wussten sie|wist je|ξέρατε/i],
  ['working-definition', /working definition|définition de travail|рабочее определение|definición de trabajo|definição de trabalho|definizione di lavoro|arbeitsdefinition|iş tərifi/i],
  ['issue-answer', /issue answer|answer of the issue|réponse du numéro|ответ номера|respuesta del número|risposta del numero|antwort des heftes/i]
];

// The verb fan is the hand-drawn mind map from the printed guide: the verb sits at
// the top right, and one curved wire fans out to each of its everyday jobs. The wires
// are drawn in SVG, but the labels and examples stay real HTML list items so they can
// be read, selected and searched like the rest of the article. Geometry is fixed in
// pixels so the SVG viewBox and the row heights map one-to-one; examples are kept
// short enough for two lines.
const VERB_FAN_ROW = 46;
const VERB_FAN_WIDTH = 1000;
const VERB_FAN_TEXT_WIDTH = 760;

function verbTranslationList(block) {
  return (Array.isArray(block.translations) ? block.translations : [])
    .filter((entry) => entry && entry.word);
}

function renderVerbLabelHtml(block, className) {
  const verb = String(block.verb || '').trim();
  if (!verb) return '';

  const translationList = verbTranslationList(block);
  const translations = translationList
    .map((entry) => `<span class="vf-word" lang="${escapeHtml((entry.code || '').toLowerCase())}">${parseFormattedText(entry.word)}</span>`)
    .join('<span class="vf-comma">, </span>');
  const words = translationList.map((entry) => entry.word).join(', ');
  const aria = `${verb}${words ? `: ${words}` : ''}`;

  return `<header class="${escapeHtml(className)}" role="group" aria-label="${escapeHtml(aria)}">
    <span class="verb-fan-verb">${parseFormattedText(verb)}</span>${translations ? `<span class="verb-fan-sep">:</span><span class="verb-fan-translations">${translations}</span>` : ''}
  </header>`;
}

function renderVerbHeadHtml(block) {
  return renderVerbLabelHtml(block, 'verb-fan-head verb-head');
}

function renderVerbFanHtml(block) {
  const verb = String(block.verb || '').trim();
  const items = Array.isArray(block.items) ? block.items : [];
  if (!verb || !items.length) return '';

  const translationList = verbTranslationList(block);
  const head = block.head === false ? '' : renderVerbLabelHtml(block, 'verb-fan-head');

  const height = items.length * VERB_FAN_ROW;
  const wires = items.map((item, index) => {
    const y = index * VERB_FAN_ROW + VERB_FAN_ROW / 2;
    // Origins spread along the foot of the verb so the wires fan instead of knotting
    // at one point; the top job leaves from the right, the bottom job from the left.
    const ox = VERB_FAN_WIDTH - 8 - index * 12;
    const drop = y - 4;
    const d = `M${ox} 4 C${ox - 34} ${4 + drop * 0.28}, ${VERB_FAN_TEXT_WIDTH + 130} ${y - drop * 0.16}, ${VERB_FAN_TEXT_WIDTH} ${y}`;
    return `<path fill="none" d="${d}"/><path fill="none" class="vf-wire-ghost" d="${d}"/>`;
  }).join('');

  const list = items.map((item) => `
    <li class="vf-item">
      <span class="vf-label">${parseFormattedText(item.label || '')}</span>
      <span class="vf-example">${parseFormattedText(item.example || '')}</span>
    </li>`).join('');

  const trWords = translationList.map((entry) => entry.word).join(', ');
  const aria = `${verb}${trWords ? `: ${trWords}` : ''}. ${items.map((item) => `${item.label} — ${item.example}`).join('; ')}`;

  return `
<figure class="verb-fan${block.head === false ? ' verb-fan--no-head' : ''}" role="group" aria-label="${escapeHtml(aria)}">
  ${head}
  <div class="verb-fan-body" style="--vf-row:${VERB_FAN_ROW}px">
    <span class="verb-fan-anchor" aria-hidden="true">${parseFormattedText(verb)}</span>
    <svg class="verb-fan-wires" viewBox="0 0 ${VERB_FAN_WIDTH} ${height}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${wires}</svg>
    <ul class="verb-fan-items">${list}
    </ul>
  </div>
</figure>`;
}

function renderLevelUpHtml(block, lang) {
  const rows = (Array.isArray(block.moves) ? block.moves : [])
    .filter((row) => row && typeof row.source === 'string' && row.source.trim()
      && typeof row.move === 'string' && row.move.trim());
  if (!rows.length) return '';

  const t = LEVEL_UP_LABELS[lang] || LEVEL_UP_LABELS.en;
  const kicker = block.kicker || t.kicker;
  const level = block.level || 'B1–C1';
  const title = parseFormattedText(block.title || '');
  const intro = block.intro ? `<p class="level-up-intro">${parseFormattedText(block.intro)}</p>` : '';
  const rowsHtml = rows.map((row) => {
    const tag = row.level ? `<span class="lu-level">${escapeHtml(row.level)}</span>` : '';
    return `<div class="lu-row">
  <div class="lu-swap">
    <span class="lu-source">${parseFormattedText(row.source)}</span>
    <span class="lu-arrow" aria-hidden="true">→</span>
    <span class="lu-move">${parseFormattedText(row.move)} ${tag}</span>
  </div>
  <div class="lu-detail">
    <span class="lu-note">${parseFormattedText(row.note || '')}</span>
    <span class="lu-example">${parseFormattedText(row.example || '')}</span>
  </div>
</div>`;
  }).join('');
  const exam = block.exam
    ? `<p class="lu-exam"><span class="lu-exam-label">${escapeHtml(block.examLabel || t.exam)}</span> ${parseFormattedText(block.exam)}</p>`
    : '';

  return `<aside class="level-up" aria-label="${escapeHtml(title)} — ${escapeHtml(level)}">
  <header class="level-up-head">
    <span class="level-up-kicker">${escapeHtml(kicker)} · ${escapeHtml(level)}</span>
    <h3 class="level-up-title">${title}</h3>
  </header>
${intro ? `  ${intro}\n` : ''}  <div class="level-up-rows">${rowsHtml}</div>
  ${exam}
</aside>`;
}

function renderWordChainHtml(block) {
  const rows = (Array.isArray(block.languages) ? block.languages : [])
    .filter((row) => row && Array.isArray(row.words) && row.words.length);
  if (!rows.length) return '';

  const width = rows[0].words.length;
  if (rows.some((row) => row.words.length !== width)) return '';

  const relations = Array.isArray(block.relations) && block.relations.length === width - 1
    ? block.relations
    : Array(Math.max(0, width - 1)).fill('→');

  const rowsHtml = rows.map((row, rowIndex) => {
    const cells = row.words.map((word, wordIndex) => {
      const arrow = wordIndex < width - 1
        ? `<span class="wc-arrow" aria-hidden="true">${escapeHtml(relations[wordIndex])}</span>`
        : '';
      return `<span class="wc-word">${parseFormattedText(word)}</span>${arrow}`;
    }).join('');
    const head = rowIndex === 0 ? ' wc-row--head' : '';
    const label = row.label || row.code || '';
    const code = row.code || label;
    return `
    <div class="wc-row${head}">
      <span class="wc-lang"><span class="wc-lang-full">${escapeHtml(label)}</span><span class="wc-lang-code" aria-hidden="true">${escapeHtml(code)}</span></span>
      <span class="wc-line">${cells}</span>
    </div>`;
  }).join('');

  const title = block.title
    ? `<figcaption class="word-chain-title">${parseFormattedText(block.title)}</figcaption>`
    : '';
  const caption = block.caption
    ? `<p class="word-chain-caption">${parseFormattedText(block.caption)}</p>`
    : '';
  const aria = rows.map((row) => `${row.label || row.code || ''}: ${row.words.join(' ')}`).join('; ');

  const inline = block.inline ? ' word-chain--inline' : '';

  return `
<figure class="word-chain${inline}" role="group" aria-label="${escapeHtml(aria)}">${title ? `
  ${title}` : ''}
  <div class="word-chain-rows">${rowsHtml}
  </div>${caption ? `
  ${caption}` : ''}
</figure>`;
}

function marginaliaKind(block) {
  if (block.kind) return String(block.kind);
  const title = String(block.title || '');
  const hit = MARGINALIA_KINDS.find(([, pattern]) => pattern.test(title));
  return hit ? hit[0] : '';
}

function renderBlockToHtml(block, state = { isFirstParagraph: true, slug: '', lang: 'en' }) {
  if (!block || typeof block !== 'object') return '';

  // Stage-only blocks (e.g. plain headings that the rich web card already contains) are skipped on the page.
  if (block.stageOnly) return '';
  // Web-only rich rendering (diagrams, cards). `text`/`items` stay as the plain fallback for Stage & Script modes.
  if (typeof block.html === 'string' && block.html.trim()) return block.html;

  switch (block.type) {
    case 'heading': {
      const lvl = Math.min(6, Math.max(1, block.level || 2));
      const cls = block.className ? ` ${escapeHtml(block.className)}` : '';
      return `<h${lvl} class="editorial-heading${cls}">${parseFormattedText(block.text)}</h${lvl}>`;
    }
    case 'paragraph': {
      const parsedText = parseFormattedText(block.text);
      const isBlockElement = /^\s*<(div|section|aside|blockquote|table|ul|ol|figure)/i.test(parsedText);
      if (isBlockElement) {
        return parsedText;
      }
      if (state.isFirstParagraph) {
        state.isFirstParagraph = false;
        const cls = block.className ? ` ${escapeHtml(block.className)}` : '';
        return `<p class="gazette-drop-cap${cls}">${parsedText}</p>`;
      }
      const cls = block.className ? ` class="${escapeHtml(block.className)}"` : '';
      return `<p${cls}>${parsedText}</p>`;
    }
    case 'list-item': {
      const tag = block.ordered ? 'ol' : 'ul';
      const items = block.items || [];

      // Detect if items are phrase pairs / overused phrase upgrades
      const isUpgradeList = items.some(item =>
        item.includes('Overused') ||
        item.includes('Natural Upgrades') ||
        item.includes('Замены') ||
        item.includes('Согласие') ||
        item.includes('→') ||
        item.includes('↔')
      );

      if (isUpgradeList) {
        const upgradeItemsHtml = items.map(item => {
          const parsed = parseFormattedText(item);
          return `<div class="phrase-upgrade-card">${parsed}</div>`;
        }).join('\n');
        return `<div class="phrase-upgrade-grid">${upgradeItemsHtml}</div>`;
      }

      const itemsHtml = items.map(item => `<li>${parseFormattedText(item)}</li>`).join('\n');
      return `<${tag} class="editorial-list">\n${itemsHtml}\n</${tag}>`;
    }
    case 'table': {
      const headers = block.headers || [];
      const rows = block.rows || [];

      // Printable "full list": a toolbar plus a table that the book may split over pages (they share data-list)
      if (block.printable) {
        const L = FULLLIST_LABELS[state.lang] || FULLLIST_LABELS.en;
        const listId = `${state.slug}-${escapeHtml(block.listId || 'list')}`;
        const title = escapeHtml(block.listTitle || L.list);
        const fileBase = escapeHtml(block.csvName || state.slug);
        const th = headers.map(h => `<th>${parseFormattedText(h)}</th>`).join('');
        const tr = rows.map(row => `<tr>${row.map(cell => `<td>${parseFormattedText(cell)}</td>`).join('')}</tr>`).join('\n');
        return `
<div class="fulllist-bar" data-list="${listId}" data-file="${fileBase}">
  <span class="fulllist-title">${title}</span>
  <button type="button" class="fulllist-btn" data-act="print">${L.print}</button>
  <button type="button" class="fulllist-btn" data-act="pdf">${L.pdf}</button>
  <button type="button" class="fulllist-btn" data-act="csv">${L.csv}</button>
</div>
<div class="table-responsive-container fulllist-table" data-list="${listId}">
  <table class="gazette-editorial-table">
    <thead><tr>${th}</tr></thead>
    <tbody>
${tr}
    </tbody>
  </table>
</div>`;
      }

      const headersHtml = headers.map(h => `<th>${parseFormattedText(h)}</th>`).join('');
      const rowsHtml = rows.map(row => {
        const cellsHtml = row.map(cell => `<td>${parseFormattedText(cell)}</td>`).join('');
        return `<tr>${cellsHtml}</tr>`;
      }).join('\n');

      const tableClass = block.className ? `gazette-editorial-table ${escapeHtml(block.className)}` : 'gazette-editorial-table';
      return `
<div class="table-responsive-container">
  <table class="${tableClass}">
    ${headers.length > 0 ? `<thead><tr>${headersHtml}</tr></thead>` : ''}
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</div>`;
    }
    case 'example': {
      return `
<div class="gazette-example-box">
  <span class="example-target">${parseFormattedText(block.targetText)}</span>
  <p class="example-gloss">${parseFormattedText(block.gloss)}</p>
  ${block.context ? `<p class="example-context">Context: ${parseFormattedText(block.context)}</p>` : ''}
</div>`;
    }
    case 'pronunciation': {
      return `
<div class="gazette-pronunciation-card">
  <span class="pronunciation-word">${parseFormattedText(block.word)}</span>
  <span class="pronunciation-ipa">[${escapeHtml(block.ipa)}]</span>
  ${blockAudioUrl(block.audioUrl) ? `<audio controls src="${escapeHtml(blockAudioUrl(block.audioUrl))}"></audio>` : ''}
</div>`;
    }
    case 'pullquote': {
      const cite = block.attribution ? `\n  <cite>— ${escapeHtml(block.attribution)}</cite>` : '';
      return `
<blockquote class="gazette-pullquote">
  <p>“${parseFormattedText(block.quote)}”</p>${cite}
</blockquote>`;
    }
    case 'image': {
      const thumb = block.layout === 'thumb' ? ' gazette-figure--thumb' : '';
      return `
<figure class="gazette-figure${thumb}">
  <img src="${escapeHtml(block.url)}" alt="${escapeHtml(block.alt)}" class="gazette-figure-img">
  ${block.caption ? `<figcaption class="gazette-figure-caption">${parseFormattedText(block.caption)}</figcaption>` : ''}
</figure>`;
    }
    case 'quiz': {
      return renderQuizCardHtml(block);
    }
    case 'mistake-card': {
      // Reusable "Saturday Mistakes" card: wrong / right / why / rule / examples / interactive quiz
      const L = Object.assign({}, QUIZ_LABELS.en, QUIZ_LABELS[state.lang] || {}, block.labels || {});
      const num = block.number !== undefined && block.number !== null && block.number !== '' ? String(block.number).padStart(2, '0') : '';
      const examplesHtml = Array.isArray(block.examples) && block.examples.length
        ? `<div class="mc-more"><span class="mc-more-label">${escapeHtml(L.examples)}</span><ul>${block.examples.map((e) => `<li>${parseFormattedText(e)}</li>`).join('')}</ul></div>`
        : '';
      const quizHtml = block.quiz
        ? `<div class="mc-turn"><span class="mc-turn-label">${escapeHtml(L.turn)}</span>${renderQuizCardHtml(block.quiz)}</div>`
        : '';
      return `
<article class="mc">
  <header class="mc-head">${num ? `<span class="mc-num" aria-hidden="true">${escapeHtml(num)}</span>` : ''}<h3 class="mc-title">${parseFormattedText(block.title)}</h3></header>
  <div class="mc-compare">
    <div class="mc-side mc-wrong"><span class="mc-label"><span aria-hidden="true">✗</span> ${escapeHtml(L.wrong)}</span><p class="mc-sentence">${parseFormattedText(block.wrong)}</p></div>
    <div class="mc-side mc-right"><span class="mc-label"><span aria-hidden="true">✓</span> ${escapeHtml(L.right)}</span><p class="mc-sentence">${parseFormattedText(block.right)}</p></div>
  </div>
  ${block.why ? `<p class="mc-why"><strong>${escapeHtml(L.why)}.</strong> ${parseFormattedText(block.why)}</p>` : ''}
  <p class="mc-rule"><strong>${escapeHtml(L.rule)}.</strong> ${parseFormattedText(block.rule)}</p>
  ${examplesHtml}
  ${quizHtml}
</article>`;
    }
    case 'culture-bite': {
      const kind = marginaliaKind(block);
      return `
<aside class="gazette-marginalia${kind ? ` ${kind}` : ''}">
        <div class="gazette-marginalia-title">${parseFormattedText(block.title)}</div>
  <p class="marginalia-body">${parseFormattedText(block.content)}</p>
</aside>`;
    }
    case 'quote-wall': {
      const quotesHtml = (block.quotes || []).map(q => `
        <div class="quote-tile">
          <p class="quote-tile-text">“${parseFormattedText(q.quote)}”</p>
          <div class="quote-tile-author">— ${escapeHtml(q.author)}</div>
        </div>
      `).join('');
      return `<div class="format-quote-wall">${quotesHtml}</div>`;
    }
    case 'crossword': {
      return renderCrosswordHtml(block, state.lang || 'en');
    }
    case 'verb-fan': {
      return renderVerbFanHtml(block);
    }
    case 'verb-head': {
      return renderVerbHeadHtml(block);
    }
    case 'level-up': {
      return renderLevelUpHtml(block, state.lang || 'en');
    }
    case 'word-chain': {
      return renderWordChainHtml(block);
    }
    case 'recipe': {
      // A recipe is one page with two sides: the language it came from on the left, the
      // edition's language on the right. `footer` carries the study extras (the phrase
      // table and the speaking prompt) across the full width under both sides.
      const originLang = block.originLang || '';
      const issueLang = state.lang || '';
      const sameLang = !!originLang && originLang === issueLang;
      const renderSide = (list, lang) => (Array.isArray(list) ? list : [])
        .map(inner => renderBlockToHtml(inner, { isFirstParagraph: false, slug: state.slug, lang }))
        .join('\n');
      const originLabel = escapeHtml(block.originLabel || originLang.toUpperCase());
      const issueLabel = escapeHtml(block.issueLabel || issueLang.toUpperCase());
      const langs = sameLang
        ? `<span class="recipe-lang">${originLabel}</span>`
        : `<span class="recipe-lang recipe-lang--origin">${originLabel}</span><span class="recipe-arrow" aria-hidden="true">→</span><span class="recipe-lang recipe-lang--issue">${issueLabel}</span>`;
      const head = `<header class="recipe-head">
  <p class="recipe-langs">${langs}</p>
  <h3 class="recipe-title">${parseFormattedText(block.title || '')}</h3>
</header>`;
      const sides = sameLang
        ? `<div class="recipe-cols recipe-cols--single">
  <div class="recipe-col recipe-col--origin" lang="${escapeHtml(originLang)}">${renderSide(block.original, originLang)}</div>
</div>`
        : `<div class="recipe-cols">
  <div class="recipe-col recipe-col--origin" lang="${escapeHtml(originLang)}">${renderSide(block.original, originLang)}</div>
  <div class="recipe-col recipe-col--issue" lang="${escapeHtml(issueLang)}">${renderSide(block.issue, issueLang)}</div>
</div>`;
      const footer = Array.isArray(block.footer) && block.footer.length
        ? `<div class="recipe-footer">${renderSide(block.footer, issueLang)}</div>`
        : '';
      const intro = Array.isArray(block.intro) && block.intro.length
        ? `<div class="recipe-intro">${renderSide(block.intro, issueLang)}</div>`
        : '';
      return `<hr class="page-break-hint">
<section class="recipe${sameLang ? ' recipe--single' : ''}" data-origin="${escapeHtml(originLang)}">
${head}
${intro}
${sides}
${footer}
</section>`;
    }
    case 'page-break':
      return '<hr class="page-break-hint">';
    case 'links': {
      return `
<div class="gazette-link-block">
  <a href="${escapeHtml(block.url)}" class="read-more-link">${parseFormattedText(block.label)} ↗</a>
</div>`;
    }
    default:
      return '';
  }
}
module.exports = { renderBlockToHtml, renderQuizCardHtml, renderVerbFanHtml, renderWordChainHtml, FULLLIST_LABELS, CROSSWORD_LABELS, crosswordNumbering };
