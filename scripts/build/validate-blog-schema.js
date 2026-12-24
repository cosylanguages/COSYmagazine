#!/usr/bin/env node
/**
 * scripts/build/validate-blog-schema.js
 * Validates post JSON objects against the COSYmagazine Article Schema (docs/reference/SCHEMA.md).
 *
 * Usage: node scripts/build/validate-blog-schema.js [filepath]
 */

const fs = require('fs');
const path = require('path');

// Editorial workflow (see SCHEMA.md "Editorial workflow")
const ALLOWED_CONTENT_TYPES = new Set(['issue-article', 'evergreen', 'podcast-companion']);
const STATUS_ORDER = ['idea', 'assigned', 'drafting', 'in-review', 'fact-checked', 'approved', 'published'];
const ALLOWED_STATUSES = new Set(STATUS_ORDER);
const LEDGER_KEYS = ['quotesVerified', 'claimsAttributed', 'consentOnFile', 'imageLicencesRecorded', 'noProtectedLyrics', 'proofread'];
const LEDGER_VALUES = new Set(['todo', 'done', 'na']);
const ALLOWED_MEDIA = new Set(['both', 'digital', 'print']);

// Section ids used by the editor and the issue planner (js/editor-blocks.js CANONICAL_SECTIONS).
const ALLOWED_SECTIONS = new Set([
  'front_cover', 'editor_letter', 'founder_dispatch', 'wonder_column', 'founder_interview',
  'debatable_relatable', 'student_teacher_spotlight', 'mind_matters', 'words_desk', 'if_you_were',
  'grammar_made_cosy', 'science_expander', 'wonder_contest_showcase', 'life_with_without',
  'community_challenge', 'greatest_quotes', 'culinary_salon', 'cultural_salon', 'thematic_crossword',
  'in_conversation', 'idiom_detective', 'cosy_sightings', 'test_yourself'
]);

const ALLOWED_DESKS = new Set([
  'Front Page',
  'Words',
  'Words by COSYlanguages',
  'Grammar',
  'Grammar Made COSY',
  'Grammar by COSYlanguages',
  'Saturday Mistakes',
  'Thursday Stories',
  'COSYtalks',
  'Say It',
  'Culture & Quotes',
  'Long Reads',
  'COSYevents',
  'The Podcast',
  'Back Issues',
  'Reflections'
]);

const ALLOWED_FORMATS = new Set([
  'list',
  'essay',
  'qa',
  'ranking',
  'photo-essay',
  'quiz',
  'quote-wall'
]);

const ALLOWED_BLOCK_TYPES = new Set([
  'heading',
  'paragraph',
  'list-item',
  'table',
  'example',
  'pronunciation',
  'pullquote',
  'image',
  'quiz',
  'culture-bite',
  'mistake-card',
  'quote-wall',
  'crossword',
  'recipe',
  'verb-fan',
  'verb-head',
  'level-up',
  'word-chain',
  'links',
  'page-break'
]);

const ALLOWED_LANGUAGES = new Set([
  'en', 'fr', 'it', 'ru', 'el', 'tt', 'ba', 'br', 'pt', 'es', 'de', 'hy', 'ka', 'cv'
]);

function validatePostSchema(postObj, sourceName = 'object') {
  const errors = [];

  if (!postObj || typeof postObj !== 'object') {
    return [`[${sourceName}] Post data must be a non-null object.`];
  }

  // 1. Required Top-Level String Fields
  const stringFields = ['id', 'slug', 'language', 'desk', 'format', 'level', 'date', 'title', 'kicker', 'dek'];
  stringFields.forEach(field => {
    if (typeof postObj[field] !== 'string' || postObj[field].trim() === '') {
      errors.push(`[${sourceName}] Missing or invalid required string field "${field}".`);
    }
  });

  // Optional translationOf check
  if (postObj.translationOf !== undefined) {
    if (typeof postObj.translationOf !== 'string' || postObj.translationOf.trim() === '') {
      errors.push(`[${sourceName}] Optional field "translationOf" must be a non-empty string.`);
    }
  }

  // Optional draft check
  if (postObj.draft !== undefined && typeof postObj.draft !== 'boolean') {
    errors.push(`[${sourceName}] Optional field "draft" must be a boolean.`);
  }

  const ALLOWED_PRESENTATIONS = new Set(['handwritten-letter', 'handwritten-facsimile', 'recipe-book']);
  if (postObj.presentation !== undefined && !ALLOWED_PRESENTATIONS.has(postObj.presentation)) {
    errors.push(`[${sourceName}] Invalid presentation "${postObj.presentation}". Must be one of: ${Array.from(ALLOWED_PRESENTATIONS).join(', ')}.`);
  }
  if (postObj.presentation === 'handwritten-facsimile') {
    const facsimile = postObj.facsimile;
    if (!facsimile || typeof facsimile !== 'object') {
      errors.push(`[${sourceName}] "handwritten-facsimile" requires a "facsimile" object with url, alt and caption.`);
    } else {
      for (const field of ['url', 'alt', 'caption']) {
        if (typeof facsimile[field] !== 'string' || facsimile[field].trim() === '') {
          errors.push(`[${sourceName}] Facsimile is missing required string field "${field}".`);
        }
      }
    }
  }

  // Language check
  if (postObj.language && !ALLOWED_LANGUAGES.has(postObj.language)) {
    errors.push(`[${sourceName}] Invalid language "${postObj.language}". Must be one of: ${Array.from(ALLOWED_LANGUAGES).join(', ')}.`);
  }

  // Desk check
  if (postObj.desk && !ALLOWED_DESKS.has(postObj.desk)) {
    errors.push(`[${sourceName}] Invalid desk "${postObj.desk}". Must be one of: ${Array.from(ALLOWED_DESKS).join(', ')}.`);
  }

  // Section check (optional field)
  if (postObj.section !== undefined && !ALLOWED_SECTIONS.has(postObj.section)) {
    errors.push(`[${sourceName}] Invalid section "${postObj.section}". Must be one of: ${Array.from(ALLOWED_SECTIONS).join(', ')}.`);
  }

  // Format check
  if (postObj.format && !ALLOWED_FORMATS.has(postObj.format)) {
    errors.push(`[${sourceName}] Invalid format "${postObj.format}". Must be one of: ${Array.from(ALLOWED_FORMATS).join(', ')}.`);
  }

  // Date format YYYY-MM-DD
  if (postObj.publishAt !== undefined) {
    if (typeof postObj.publishAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(postObj.publishAt) || isNaN(Date.parse(postObj.publishAt))) {
      errors.push(`[${sourceName}] Invalid publishAt "${postObj.publishAt}". Must be YYYY-MM-DD.`);
    }
  }
  if (postObj.date && (!/^\d{4}-\d{2}-\d{2}$/.test(postObj.date) || isNaN(Date.parse(postObj.date)))) {
    errors.push(`[${sourceName}] Invalid date format "${postObj.date}". Must be YYYY-MM-DD.`);
  }

  // tags
  if (!Array.isArray(postObj.tags)) {
    errors.push(`[${sourceName}] Field "tags" must be an array of strings.`);
  }

  // readingTime
  if (typeof postObj.readingTime !== 'number' || postObj.readingTime < 1) {
    errors.push(`[${sourceName}] Field "readingTime" must be a positive number.`);
  }

  // contentType (optional). Posts without it are issue articles, as before.
  if (postObj.contentType !== undefined && !ALLOWED_CONTENT_TYPES.has(postObj.contentType)) {
    errors.push(`[${sourceName}] Invalid contentType "${postObj.contentType}". Must be one of: ${Array.from(ALLOWED_CONTENT_TYPES).join(', ')}.`);
  }

  // issue: required for issue articles, optional for evergreen / podcast-companion pieces
  const issueRequired = postObj.contentType === undefined || postObj.contentType === 'issue-article';
  if (postObj.issue === undefined) {
    if (issueRequired) {
      errors.push(`[${sourceName}] Field "issue" must be an object with "number" and "title" string properties (only evergreen and podcast-companion posts may omit it).`);
    }
  } else if (!postObj.issue || typeof postObj.issue !== 'object' || typeof postObj.issue.number !== 'string' || typeof postObj.issue.title !== 'string') {
    errors.push(`[${sourceName}] Field "issue" must be an object with "number" and "title" string properties.`);
  }

  // status: an article stays a draft until it is published
  if (postObj.status !== undefined) {
    if (!ALLOWED_STATUSES.has(postObj.status)) {
      errors.push(`[${sourceName}] Invalid status "${postObj.status}". Must be one of: ${STATUS_ORDER.join(', ')}.`);
    } else if (postObj.status !== 'published' && postObj.draft !== true) {
      errors.push(`[${sourceName}] Status "${postObj.status}" requires "draft": true. Only "published" articles may go live.`);
    } else if (postObj.status === 'published' && postObj.draft === true) {
      errors.push(`[${sourceName}] Status "published" cannot also be "draft": true.`);
    }
  }

  // workflow (optional)
  if (postObj.workflow !== undefined) {
    const wf = postObj.workflow;
    if (!wf || typeof wf !== 'object' || Array.isArray(wf)) {
      errors.push(`[${sourceName}] Optional field "workflow" must be an object.`);
    } else {
      if (wf.owner !== undefined && typeof wf.owner !== 'string') {
        errors.push(`[${sourceName}] "workflow.owner" must be a string.`);
      }
      if (wf.notes !== undefined && typeof wf.notes !== 'string') {
        errors.push(`[${sourceName}] "workflow.notes" must be a string.`);
      }
      if (wf.featuresRealPerson !== undefined && typeof wf.featuresRealPerson !== 'boolean') {
        errors.push(`[${sourceName}] "workflow.featuresRealPerson" must be a boolean.`);
      }
      if (wf.ledger !== undefined) {
        if (!wf.ledger || typeof wf.ledger !== 'object' || Array.isArray(wf.ledger)) {
          errors.push(`[${sourceName}] "workflow.ledger" must be an object.`);
        } else {
          Object.keys(wf.ledger).forEach(key => {
            if (!LEDGER_KEYS.includes(key)) {
              errors.push(`[${sourceName}] Unknown "workflow.ledger.${key}". Allowed: ${LEDGER_KEYS.join(', ')}.`);
            } else if (!LEDGER_VALUES.has(wf.ledger[key])) {
              errors.push(`[${sourceName}] "workflow.ledger.${key}" must be "todo", "done" or "na".`);
            }
          });
        }
      }
      // Real people must have consented before the article goes live
      if (postObj.status === 'published' && wf.featuresRealPerson === true && (!wf.ledger || wf.ledger.consentOnFile !== 'done')) {
        errors.push(`[${sourceName}] This article features a real person, so "workflow.ledger.consentOnFile" must be "done" before it is published.`);
      }
    }
  }

  // print (optional press metadata)
  if (postObj.print !== undefined) {
    if (!postObj.print || typeof postObj.print !== 'object' || Array.isArray(postObj.print)) {
      errors.push(`[${sourceName}] Optional field "print" must be an object.`);
    } else if (postObj.print.pages !== undefined && (typeof postObj.print.pages !== 'number' || !(postObj.print.pages > 0))) {
      errors.push(`[${sourceName}] "print.pages" must be a positive number.`);
    }
  }

  // podcast
  // `podcast` is optional: posts without a published episode show no badge and no player.
  if (postObj.podcast !== undefined && (typeof postObj.podcast !== 'object' || postObj.podcast === null || typeof postObj.podcast.episode !== 'number')) {
    errors.push(`[${sourceName}] Field "podcast" must be an object containing number "episode".`);
  }

  // artDirection
  if (!postObj.artDirection || typeof postObj.artDirection !== 'object') {
    errors.push(`[${sourceName}] Field "artDirection" must be an object.`);
  } else {
    const art = postObj.artDirection;
    if (!Array.isArray(art.palette) || art.palette.length === 0) {
      errors.push(`[${sourceName}] "artDirection.palette" must be a non-empty array of color strings.`);
    }
    if (!art.fonts || typeof art.fonts.display !== 'string' || typeof art.fonts.text !== 'string') {
      errors.push(`[${sourceName}] "artDirection.fonts" must specify "display" and "text" string font names.`);
    }
  }

  // blocks
  if (!Array.isArray(postObj.blocks) || postObj.blocks.length === 0) {
    errors.push(`[${sourceName}] Field "blocks" must be a non-empty array of block objects.`);
  } else {
    postObj.blocks.forEach((block, idx) => {
      const blockRef = `${sourceName} -> blocks[${idx}]`;
      if (!block || typeof block !== 'object') {
        errors.push(`[${blockRef}] Block must be an object.`);
        return;
      }
      if (!block.type || !ALLOWED_BLOCK_TYPES.has(block.type)) {
        errors.push(`[${blockRef}] Invalid or missing block "type" "${block.type}". Allowed: ${Array.from(ALLOWED_BLOCK_TYPES).join(', ')}.`);
      }

      // Optional beat check
      if (block.beat !== undefined) {
        if (typeof block.beat !== 'object' || block.beat === null) {
          errors.push(`[${blockRef}] Optional field "beat" must be an object.`);
        }
      }

      // Optional medium check: which edition(s) carry this block
      if (block.medium !== undefined && !ALLOWED_MEDIA.has(block.medium)) {
        errors.push(`[${blockRef}] Optional field "medium" must be one of: ${Array.from(ALLOWED_MEDIA).join(', ')}.`);
      }

      // Optional say check
      if (block.say !== undefined && typeof block.say !== 'string') {
        errors.push(`[${blockRef}] Optional field "say" must be a string.`);
      }

      // Specific block type requirements
      switch (block.type) {
        case 'heading':
          if (typeof block.text !== 'string' || typeof block.level !== 'number') {
            errors.push(`[${blockRef}] Block "heading" requires string "text" and number "level".`);
          }
          break;
        case 'paragraph':
          if (typeof block.text !== 'string') {
            errors.push(`[${blockRef}] Block "paragraph" requires string "text".`);
          }
          break;
        case 'list-item':
          if (!Array.isArray(block.items) || typeof block.ordered !== 'boolean') {
            errors.push(`[${blockRef}] Block "list-item" requires boolean "ordered" and string array "items".`);
          }
          break;
        case 'table':
          if (!Array.isArray(block.headers) || !Array.isArray(block.rows)) {
            errors.push(`[${blockRef}] Block "table" requires "headers" array and "rows" 2D array.`);
          }
          break;
        case 'example':
          if (typeof block.targetText !== 'string' || typeof block.gloss !== 'string') {
            errors.push(`[${blockRef}] Block "example" requires string "targetText" and string "gloss".`);
          }
          break;
        case 'pronunciation':
          if (typeof block.word !== 'string' || typeof block.ipa !== 'string') {
            errors.push(`[${blockRef}] Block "pronunciation" requires string "word" and string "ipa".`);
          }
          break;
        case 'pullquote':
          if (typeof block.quote !== 'string') {
            errors.push(`[${blockRef}] Block "pullquote" requires string "quote".`);
          }
          break;
        case 'image':
          if (typeof block.url !== 'string' || typeof block.alt !== 'string') {
            errors.push(`[${blockRef}] Block "image" requires string "url" and string "alt".`);
          }
          break;
        case 'quiz':
          if (typeof block.question !== 'string' || !Array.isArray(block.options) || typeof block.correctIndex !== 'number') {
            errors.push(`[${blockRef}] Block "quiz" requires "question", "options" array, and "correctIndex" number.`);
          }
          break;
        case 'culture-bite':
          if (typeof block.title !== 'string' || typeof block.content !== 'string') {
            errors.push(`[${blockRef}] Block "culture-bite" requires string "title" and string "content".`);
          }
          break;
        case 'mistake-card': {
          for (const k of ['title', 'wrong', 'right', 'rule']) {
            if (typeof block[k] !== 'string' || !block[k].trim()) errors.push(`[${blockRef}] Block "mistake-card" requires non-empty string "${k}".`);
          }
          if (block.why !== undefined && typeof block.why !== 'string') errors.push(`[${blockRef}] Block "mistake-card" "why" must be a string.`);
          if (block.examples !== undefined && (!Array.isArray(block.examples) || block.examples.some((e) => typeof e !== 'string'))) errors.push(`[${blockRef}] Block "mistake-card" "examples" must be an array of strings.`);
          if (block.labels !== undefined && (typeof block.labels !== 'object' || Array.isArray(block.labels))) errors.push(`[${blockRef}] Block "mistake-card" "labels" must be an object.`);
          if (block.quiz !== undefined) {
            const q = block.quiz;
            if (!q || typeof q.question !== 'string' || !Array.isArray(q.options) || q.options.length < 2 || typeof q.correctIndex !== 'number' || q.correctIndex < 0 || q.correctIndex >= q.options.length) {
              errors.push(`[${blockRef}] Block "mistake-card" "quiz" requires "question", an "options" array (2+) and a valid "correctIndex".`);
            }
          }
          break;
        }
        case 'quote-wall':
          if (!Array.isArray(block.quotes)) {
            errors.push(`[${blockRef}] Block "quote-wall" requires "quotes" array.`);
          }
          break;
        case 'crossword': {
          if (!Array.isArray(block.grid) || block.grid.length === 0 || block.grid.some((row) => typeof row !== 'string' || !row.length)) {
            errors.push(`[${blockRef}] Block "crossword" requires a non-empty "grid" array of strings.`);
            break;
          }
          if (new Set(block.grid.map((row) => row.length)).size > 1) {
            errors.push(`[${blockRef}] Block "crossword" rows must all be the same length.`);
          }
          if (!/^[A-Za-zА-Яа-яЁё#.]+$/.test(block.grid.join(''))) {
            errors.push(`[${blockRef}] Block "crossword" grid may only hold letters, "#" for blocked cells and "." for open space.`);
          }
          for (const dir of ['across', 'down']) {
            const entries = block[dir];
            if (!Array.isArray(entries) || entries.length === 0) {
              errors.push(`[${blockRef}] Block "crossword" requires a non-empty "${dir}" clue array.`);
              continue;
            }
            entries.forEach((entry, i) => {
              if (!entry || typeof entry.number !== 'number' || typeof entry.clue !== 'string' || !entry.clue.trim()) {
                errors.push(`[${blockRef}] crossword.${dir}[${i}] requires a number "number" and a non-empty "clue".`);
              }
              if (entry && typeof entry.answer !== 'string') {
                errors.push(`[${blockRef}] crossword.${dir}[${i}] requires a string "answer" so the key can print.`);
              }
            });
          }
          break;
        }
        case 'recipe': {
          if (typeof block.title !== 'string' || !block.title.trim()) {
            errors.push(`[${blockRef}] Block "recipe" requires a "title".`);
          }
          if (typeof block.originLang !== 'string' || !block.originLang.trim()) {
            errors.push(`[${blockRef}] Block "recipe" requires "originLang" (the language the recipe is written in).`);
          } else if (!ALLOWED_LANGUAGES.has(block.originLang)) {
            errors.push(`[${blockRef}] recipe.originLang "${block.originLang}" is not one of the supported languages.`);
          }
          if (!Array.isArray(block.original) || block.original.length === 0) {
            errors.push(`[${blockRef}] Block "recipe" requires a non-empty "original" block array (the left side).`);
          }
          if (!Array.isArray(block.issue) || block.issue.length === 0) {
            errors.push(`[${blockRef}] Block "recipe" requires a non-empty "issue" block array (the right side).`);
          }
          for (const side of ['original', 'issue', 'footer']) {
            const list = block[side];
            if (list === undefined) continue;
            if (!Array.isArray(list)) {
              errors.push(`[${blockRef}] recipe.${side} must be an array of blocks.`);
              continue;
            }
            list.forEach((inner, i) => {
              if (!inner || typeof inner !== 'object') {
                errors.push(`[${blockRef}] recipe.${side}[${i}] must be a block object.`);
              } else if (!ALLOWED_BLOCK_TYPES.has(inner.type) || inner.type === 'recipe') {
                errors.push(`[${blockRef}] recipe.${side}[${i}] has unsupported nested type "${inner && inner.type}".`);
              }
            });
          }
          break;
        }
        case 'verb-head': {
          if (typeof block.verb !== 'string' || !block.verb.trim()) {
            errors.push(`[${blockRef}] Block "verb-head" requires a non-empty "verb".`);
          }
          if (!Array.isArray(block.translations) || block.translations.length === 0) {
            errors.push(`[${blockRef}] Block "verb-head" requires a non-empty "translations" array.`);
          } else {
            block.translations.forEach((entry, i) => {
              if (!entry || typeof entry.code !== 'string' || typeof entry.word !== 'string' || !entry.word.trim()) {
                errors.push(`[${blockRef}] verb-head.translations[${i}] requires string "code" and non-empty "word".`);
              }
            });
          }
          break;
        }
        case 'verb-fan': {
          if (typeof block.verb !== 'string' || !block.verb.trim()) {
            errors.push(`[${blockRef}] Block "verb-fan" requires a non-empty "verb".`);
          }
          if (!Array.isArray(block.translations) || block.translations.length === 0) {
            errors.push(`[${blockRef}] Block "verb-fan" requires a non-empty "translations" array.`);
          } else {
            block.translations.forEach((entry, i) => {
              if (!entry || typeof entry.code !== 'string' || typeof entry.word !== 'string' || !entry.word.trim()) {
                errors.push(`[${blockRef}] verb-fan.translations[${i}] requires string "code" and non-empty "word".`);
              }
            });
          }
          if (!Array.isArray(block.items) || block.items.length === 0) {
            errors.push(`[${blockRef}] Block "verb-fan" requires a non-empty "items" array.`);
          } else {
            block.items.forEach((item, i) => {
              if (!item || typeof item.label !== 'string' || !item.label.trim() || typeof item.example !== 'string' || !item.example.trim()) {
                errors.push(`[${blockRef}] verb-fan.items[${i}] requires non-empty string "label" and "example".`);
              }
            });
          }
          break;
        }
        case 'level-up': {
          if (typeof block.title !== 'string' || !block.title.trim()) {
            errors.push(`[${blockRef}] Block "level-up" requires a non-empty "title".`);
          }
          const rows = Array.isArray(block.moves) ? block.moves : [];
          if (!rows.length) {
            errors.push(`[${blockRef}] Block "level-up" requires a non-empty "moves" array.`);
          } else {
            rows.forEach((row, i) => {
              if (!row || typeof row.source !== 'string' || !row.source.trim()
                || typeof row.move !== 'string' || !row.move.trim()) {
                errors.push(`[${blockRef}] level-up.moves[${i}] requires non-empty "source" and "move" strings.`);
              }
              if (row && row.level !== undefined && !['B1', 'B2', 'C1', 'C2'].includes(row.level)) {
                errors.push(`[${blockRef}] level-up.moves[${i}].level must be B1, B2, C1 or C2.`);
              }
            });
          }
          if (block.exam !== undefined && (typeof block.exam !== 'string' || !block.exam.trim())) {
            errors.push(`[${blockRef}] level-up "exam" must be a non-empty string when present.`);
          }
          break;
        }
        case 'word-chain': {
          const rows = Array.isArray(block.languages) ? block.languages : [];
          if (!rows.length) {
            errors.push(`[${blockRef}] Block "word-chain" requires a non-empty "languages" array.`);
            break;
          }
          const widths = new Set();
          rows.forEach((row, i) => {
            if (!row || typeof row.label !== 'string' || !row.label.trim()) {
              errors.push(`[${blockRef}] word-chain.languages[${i}] requires a non-empty "label".`);
            }
            if (!Array.isArray(row.words) || row.words.length === 0 || row.words.some((w) => typeof w !== 'string' || !w.trim())) {
              errors.push(`[${blockRef}] word-chain.languages[${i}] requires a non-empty "words" array of strings.`);
            } else {
              widths.add(row.words.length);
            }
          });
          if (widths.size > 1) {
            errors.push(`[${blockRef}] word-chain rows must all have the same number of words.`);
          }
          if (block.relations != null) {
            const width = rows[0] && Array.isArray(rows[0].words) ? rows[0].words.length : 0;
            if (!Array.isArray(block.relations) || block.relations.length !== Math.max(0, width - 1)) {
              errors.push(`[${blockRef}] word-chain "relations" must hold one arrow per gap (${Math.max(0, width - 1)}).`);
            } else if (block.relations.some((rel) => !['→', '↔', '≠', '➔'].includes(rel))) {
              errors.push(`[${blockRef}] word-chain "relations" may only contain →, ↔, ≠ or ➔.`);
            }
          }
          break;
        }
        case 'links':
          if (typeof block.destination !== 'string' || typeof block.url !== 'string' || typeof block.label !== 'string') {
            errors.push(`[${blockRef}] Block "links" requires "destination", "url", and "label" strings.`);
          }
          break;
      }
    });
  }

  return errors;
}

function runCLI() {
  const targetPath = process.argv[2];
  let jsonFiles = [];

  if (targetPath) {
    if (fs.existsSync(targetPath)) {
      if (fs.statSync(targetPath).isDirectory()) {
        const { walkJson } = require('./lib/content-paths.js');
        jsonFiles = walkJson(targetPath);
      } else {
        jsonFiles = [targetPath];
      }
    } else {
      console.error(`❌ Path not found: ${targetPath}`);
      process.exit(1);
    }
  } else {
    jsonFiles = require('./lib/content-paths.js').listPostFiles();
  }

  if (jsonFiles.length === 0) {
    console.log('ℹ️ No JSON post files found to validate.');
    process.exit(0);
  }

  console.log(`🔍 Validating ${jsonFiles.length} article JSON file(s)...`);
  let totalErrors = 0;

  jsonFiles.forEach(file => {
    try {
      const raw = fs.readFileSync(file, 'utf-8');
      const postData = JSON.parse(raw);
      const errors = validatePostSchema(postData, path.basename(file));
      if (errors.length > 0) {
        console.error(`❌ Validation failed for ${path.basename(file)}:`);
        errors.forEach(err => console.error('   ' + err));
        totalErrors += errors.length;
      } else {
        console.log(`  ✓ ${path.basename(file)} passed schema validation.`);
      }
    } catch (e) {
      console.error(`❌ JSON Parse Error in ${path.basename(file)}: ${e.message}`);
      totalErrors++;
    }
  });

  // Strict i18n key completeness check for magazine languages
  const REQUIRED_BLOG_LANGS = ['en', 'fr', 'it', 'ru', 'el'];
  const REQUIRED_BLOG_KEYS = [
    'blog.back_to_hub',
    'blog.script_mode',
    'blog.stage_mode',
    'blog.read_in',
    'blog.written_by',
    'blog.min_read',
    'blog.return_to_index',
    'blog.founder_deck_title',
    'blog.expand_deck',
    'blog.celta_focus_title',
    'blog.celta_focus_text',
    'blog.editorial_notes_title',
    'blog.editorial_notes_text',
    'blog.teleprompter_script_view_mode',
    'blog.stage_view_mode',
    'blog.episode',
    'blog.podcast_in_production',
    'blog.listen_while_reading',
    'blog.readalong_active',
    'blog.ready_to_start',
    'blog.clean_view',
    'blog.outro_title',
    'blog.outro_subtitle',
    'blog.exit_script_view',
    'blog.podcast_script_mode',
    'blog.est_duration',
    'blog.words_count',
    'blog.level_label',
    'blog.font_size',
    'blog.auto_scroll',
    'blog.mirror_glass',
    'blog.flip_mirror',
    'blog.export_script',
    'blog.end_of_script',
    'desk.front_page',
    'desk.words',
    'desk.words_by_cosy',
    'desk.grammar',
    'desk.grammar_by_cosy',
    'desk.saturday_mistakes',
    'desk.thursday_stories',
    'desk.cosytalks',
    'desk.grammar_made_cosy',
    'desk.say_it',
    'desk.culture_quotes',
    'desk.long_reads',
    'desk.cosy_events',
    'desk.the_podcast',
    'desk.back_issues',
    'desk.reflections',
    'nav.courses',
    'nav.calculator',
    'nav.blog',
    'nav.placement_quiz'
  ];

  function getValueByPath(obj, keyPath) {
    if (!obj) return undefined;
    const parts = keyPath.split('.');
    let cur = obj;
    for (const p of parts) {
      if (cur && typeof cur === 'object' && p in cur) {
        cur = cur[p];
      } else {
        return undefined;
      }
    }
    return typeof cur === 'string' ? cur : undefined;
  }

  console.log('\n🔍 Validating magazine i18n key completeness across supported languages...');
  let i18nErrors = 0;

  REQUIRED_BLOG_LANGS.forEach(lang => {
    const langFile = path.join(__dirname, '..', '..', 'js', 'i18n', `${lang}.json`);
    if (!fs.existsSync(langFile)) {
      console.error(`❌ Missing required i18n translation file: js/i18n/${lang}.json`);
      i18nErrors++;
      return;
    }

    try {
      const translations = JSON.parse(fs.readFileSync(langFile, 'utf-8'));
      const missing = [];
      REQUIRED_BLOG_KEYS.forEach(key => {
        const val = getValueByPath(translations, key);
        if (!val || val.trim() === '') {
          missing.push(key);
        }
      });

      if (missing.length > 0) {
        console.error(`❌ Language "${lang}" (js/i18n/${lang}.json) is missing ${missing.length} required key(s):`);
        missing.forEach(k => console.error(`   - ${k}`));
        i18nErrors += missing.length;
      } else {
        console.log(`  ✓ js/i18n/${lang}.json passed all ${REQUIRED_BLOG_KEYS.length} magazine i18n key checks.`);
      }
    } catch (e) {
      console.error(`❌ Failed to parse js/i18n/${lang}.json: ${e.message}`);
      i18nErrors++;
    }
  });

  if (totalErrors > 0 || i18nErrors > 0) {
    console.error(`\n❌ Validation failed with ${totalErrors} schema error(s) and ${i18nErrors} i18n key error(s).`);
    process.exit(1);
  } else {
    console.log('\n✅ All article JSON files and magazine i18n translation dictionaries passed validation successfully.');
    process.exit(0);
  }
}

if (require.main === module) {
  runCLI();
}

module.exports = { validatePostSchema, STATUS_ORDER, LEDGER_KEYS };
