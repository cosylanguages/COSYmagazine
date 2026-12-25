# AGENTS.md — COSYmagazine

Static, speaking-first language-learning magazine. GitHub Pages serves the repo
directly, so generated output is committed (see the note at the bottom of
`.gitignore`). Do not hand-edit generated files.

## Brand naming

- The brand is **COSYlanguages** — one word, lowercase `l`. Never use
  `COSY Languages` or standalone `COSY` as the company name.
- Ecosystem products keep their camel-case names: `COSYmagazine`,
  `COSYpractice`, `COSYtools`, `COSYtalks`, `COSYstudio`, `COSYevents`,
  `COSYgames`, `COSYdictionary` and `COSYscience`.
- `COSY` remains only in established editorial and method terms such as
  `COSY rule`, `COSY journey`, `COSY Manner`, the desk `Grammar Made COSY`,
  and the artwork monogram. Do not mechanically expand those; they are not
  company references. Lowercase `cosy` stays available as an ordinary English
  adjective in prose.
- `tests/test_brand_naming.mjs` guards the legacy spellings and page titles.
  It deliberately excludes the vendored `js/studio-core.js`, whose comment is
  pinned to the upstream `COSYstudio` copy.

## Build & test

```bash
npm install
npm run build        # content/**/posts/*.json -> <slug>.html, index.json, posts.json, og/, podcast.xml, sitemap.xml, content-manifest.json
npm run build:og:jpg # after cover/post changes: 1200x630 social cards in og/
npm run validate     # schema + i18n dictionaries + translation-family audit
npm run validate:translations  # translationOf families only; short hubs are notes, stubs are errors
npm test             # node --test tests/*.mjs  (CommonJS scripts; .mjs tests are ESM)
npx playwright install chromium  # one-time browser install
npx playwright test  # E2E specs in tests/*.spec.ts
```

`npm run build` must be idempotent: re-running it on the same day should change
nothing except `generatedAt` in `index.json`. Verify with a diff before committing
generated output.

`npm run build:og:jpg` requires Playwright Chromium and rewrites `og/<slug>.jpg`
from the generated SVGs. Run it after `npm run build` when a post or its cover
changes; the JPEGs are committed and used by `og:image`.

## Source of truth

- `content/` holds every post source, grouped by role. `content/issues/<YYYY-MM>/posts/`
  for articles belonging to a magazine issue, `content/website/<desk>/posts/` for site-only
  series (Saturday Mistakes, the welcome page). See `content/README.md`.
- A post's `issue.number` decides its folder; pages are written to `<slug>.html` at the
  repository root, so moving a source file never changes a URL.
- `content/issues/<YYYY-MM>/drafts/` holds staged, unpublished variants. The build skips
  any directory named `drafts`, so drafts cannot leak into the site. `content/DRAFTS.md`
  documents the review workflow.
- `posts.json` (catalog) and `index.json` (newsstand feed) are generated mirrors.
  A regression test asserts their metadata mirrors the `content/**/posts/*.json` sources.
- `content-manifest.json` (generated) maps slug -> source path so `editor.html` can load
  posts. Regenerate it with the build; do not hand-edit.
- Discovery lives in one place: `scripts/build/lib/content-paths.js` (`listPostFiles()`).
  Add new content roots there rather than re-globbing the tree.
- `readingTime` is recomputed at build from visible prose at 200 wpm. The value in a
  post source is only a fallback; do not trust it on long list articles.
- `content/issues/<YYYY-MM>/study.js` is the printed edition's glossary. The PDF builder
  highlights the first occurrence of each `term`, prints the Words to take away box and
  builds the closing word index. Keep terms in citation form: English verbs as bare
  infinitives and English nouns unmarked; French verbs with their group ending or `(!)`,
  French nouns with `(m.)`/`(f.)`; Russian verbs as infinitives and Russian nouns with
  `(м.)`/`(ж.)`/`(ср.)`. Set `match` to the printed spelling so the highlight survives the
  lemma change. Keep it CommonJS, not `.json`: the content validator walks every JSON file
  under `content/` as an article source.
- `artDirection.fonts` are normalized to faces the site actually loads
  (`Fraunces`, `Commissioner`, `Caveat`, `Literata`) by `scripts/build/lib/fonts.js`.
  Legacy names (`DM Sans`, `Fraunces Italic`) are aliases, not separate faces.
- `selectEditionPosts()` prefers the longer same-language member of a `translationOf`
  family. A short multilingual hub must not replace the full deep dive in a sold PDF.

## Architecture

- `scripts/` is grouped by role: `build/` (the `npm run build` pipeline and validators),
  `ops/` (PDF, Supabase upload, stage video export), `content/` (Python scripts that rewrite
  `content/**/posts/*.json` in bulk), `archive/` (one-off content builders and print-proof scripts,
  kept for reference but not wired into a package script). Nothing in `archive/` is wired into a package script.
- `scripts/build/build-blog.js` is the entry point: it loads `content/**/posts/*.json`, decides what is
  live, and writes the pages and mirrors. The rendering work lives in `scripts/build/lib/`:

  | Module | Responsibility |
  |---|---|
  | `text.js` | `escapeHtml`, inline Markdown, `<title>` truncation |
  | `i18n.js` | dictionary loading and `tStrict` (no English fallback) |
  | `issues.js` | `ISSUE_META`, volume normalisation, notebook look |
  | `blocks.js` | article blocks → HTML (headings, lists, tables, quiz, pronunciation, crossword, `page-break`) |
  | `post-page.js` | the full `<slug>.html` document template |
  | `catalog.js` | `posts.json` and `index.json` |
  | `audio.js` | podcast embed resolution, `hasPlayer`, player box |
  | `fonts.js` | resolves legacy font names to the faces `css/fonts.css` loads |
  | `reading-time.js` | visible-prose word count and build-time reading time |
  | `content-paths.js` | where post sources live: `listPostFiles()`, `walkJson()` |

  `blocks.js` and `post-page.js` are pure: callers pass `{ isFirstParagraph, slug, lang }`
  or a full `ctx` object rather than relying on module-level state. Keep it that way —
  the previous version used mutable globals (`CURRENT_SLUG`, `CURRENT_LANG`) that made
  rendering order matter.

- `js/art/generator.js` (ESM) draws covers/motifs and is imported by the build,
  `index.html`, `dev/art-contact-sheet.html`, and tests. `js/art/` has its own
  `package.json` with `"type": "module"` so Node does not warn about the ESM/CJS mix there.
- `js/languages.js` is the UMD map of language names, flags, teaching ranges and
  edition status. The newsstand loads it as `window.COSY_LANGUAGES`; the catalog build
  `require`s it. Add a language there, not in per-page copies.
- `js/` intentionally mixes ES modules (art, stage, flipbook, podcast-box, podcast-embed)
  with CommonJS files loaded by node tests (editor, studio-core, print-spec, …). The repo
  root must stay CommonJS because the `scripts/` files use `require`, and `js/` cannot be flipped
  to `"type": "module"` wholesale without breaking those files. Node therefore prints a
  benign `MODULE_TYPELESS_PACKAGE_JSON` warning for the ESM files under `js/`; it does not
  affect the built site or the tests. Do not "fix" it by editing the root `package.json`.
- `js/flipbook.js` powers post-page reading: desktop uses spreads ("PAGE 1–2 OF N"),
  mobile uses single pages. The turn affordance is `.dog-ear-next` / `.dog-ear-prev`
  (not every `.magazine-dog-ear` is visible — `prev` is disabled on page 1).
- The ecosystem map is the shared COSYlanguages strip (`js/ecosystem-strip.js` +
  `css/ecosystem-strip.css`, loaded cross-origin). Every page mounts
  `<div data-ecosystem-strip data-self="magazine">`. Listing pages put one
  `[data-ecosystem-links]` trigger in the top bar; article pages hide the app nav
  (`gazette-body`) and put the trigger in the gazette masthead. Either way the fixed
  dock is hidden. The trigger stays folded away until the reader hovers or focuses
  the `COSYmagazine` brand (`js/shell.js` adds `.eco-open`); touch devices show it
  directly because they have no hover. Do not put the ecosystem links (Courses,
  Practice, Tools, Games, Events) back in the magazine nav — they live in the panel
  and the footer.
- `index.html` is the **story feed** (`ns-*` classes) and does NOT load `flipbook.js`.
  It shows the free articles first: one featured story with a must-read rail, a
  print-style `#ns-contents` numbered edit (`renderContents()` takes the next six
  stories), then a searchable/filterable `#ns-grid`. The contents module is also the
  reading order for the feed; `#ns-grid` starts after it. Issues are a separate product,
  so the homepage only carries one cover-sized `#ns-magazine` promotion linking to
  `issues-catalog.html`; do not bring the per-issue shelf or PDF buttons back onto the
  homepage.
- `issues-catalog.html` is generated by `scripts/build/generate-issues-catalog.js`: a
  cover wall (`.cat-wall`) over one section per issue, one card per base article with a
  language pill per translation. It is the browse-everything page and the only issue hub.
  The shared navigation labels it **Magazine** (`nav.magazine`) and the homepage
  **Stories** (`nav.stories`), matching the split between free articles and sold issues.
  Each issue section is an accordion (`.cat-edition-details`): the latest issue's English
  edition opens by default, every other edition is folded so the page reads as a
  newsstand rather than a stack of every card. Each edition header carries a per-language
  PDF download button (`data-action="download-issue-pdf"`); the file is sold separately
  per language and resolved by `(volume_number, language)`.
- Article pages close with a **More from this issue** block (`.gazette-related`, three
  same-issue cards). `relatedPostsFor()` in `scripts/build/build-blog.js` picks the
  cards; `scripts/build/lib/post-page.js` renders them below the article. It is part of
  the reading flow, not chrome, so it stays visible in print and flipbook views.
- Department ("club") names are set in **title case, underlined by hand**. Kickers are
  authored in caps; `titleCase()` in `scripts/build/lib/text.js` lowercases them and
  capitalises each word, keeping the brand tokens `COSY` / `COSYlanguages` intact.
  Prepositions, articles and conjunctions (`о`, `и`, `но`, `de`, `du`, `of`, `the`) stay
  small after the first word — `SMALL_WORDS` — so a name reads `Слова о Любви`, not
  `Слова О Любви`.
  `.kicker-club` draws the pencil stroke as an SVG data URI and `.kicker-tail` holds the
  level and descriptor in small caps. `post-page.js` and `kickerHtml()` in
  `build-issue-pdf.js` split the same string, so the web page, the printed kicker, the
  contents, the dark opener and the cover teaser agree. Running heads and the footer desk
  stamp stay caps: they are page furniture, not the club name. Never reach for
  `text-decoration` on `.kicker-club`, and keep `text-transform: none` there: the parents
  (`.editorial-kicker`, `.toc-sec`, `.cover-kicker`) are uppercase, and a `capitalize`
  would re-capitalise the small words the build just lowercased.
  `tests/test_kicker_treatment.mjs` guards the split, the casing and the stroke.
- A post may set `presentation: "handwritten-letter"` to render as a clean handwritten
  page: Caveat, one column, cream paper and a signature/credit line. It is a presentation
  flag, not a block type. `post-page.js` adds the class and `build-issue-pdf.js` embeds
  Caveat for the printed edition.
- `presentation: "handwritten-facsimile"` renders the author's own scan instead of typeset
  prose. The scan lives in `facsimile.url`/`alt`/`caption`; `build-blog.js` renders it as
  the article body and puts the authored blocks in a collapsed `.facsimile-transcript`
  below the spread, so the letter stays searchable and selectable. The PDF path renders
  the image only and inlines it as a data URI. Used by the EN, FR and RU editor's letters;
  each scan is cropped and given line/paragraph breathing room before it is committed.
- Issue identity (tag, anchor, vibe) lives in `ISSUE_META` in `scripts/build/build-blog.js`,
  keyed by `YYYY.MM`, and is emitted into `index.json`. The newsstand, the catalog and
  `issues-catalog.html` all read that one map — do not reintroduce per-page copies.
- `sitemap.xml` is generated by `scripts/build/generate-sitemap.js` from a small static
  list (`index`, `podcast.html`, `issues-catalog.html`) plus every
  published post. When a new top-level landing page is added, add it to that static
  list; a test in `tests/test_build_integrity.mjs` guards the landing pages.
- `robots.txt` allows all and points at the sitemap; it is hand-maintained.

## Studio

- `editor.html` is the writing Studio (not the public site). One app bar and one
  four-step workbench: Story → Copy → Layout → Review. Do not reintroduce a second
  "newsroom rail"; `tests/test_editor.mjs` guards the single workflow.
- Advanced tools (canonical section builder, quick elements) live behind `<details>`
  so the default view stays on essentials. The live preview has a Focus toggle that
  hides the workbench; Escape returns.
- Document status belongs with the title (`#studio-doc-status`, updated by
  `renderEditorialPanel()`), and transient feedback uses the fixed
  `#studio-status-bar` toast rather than inline header text.
- **Save draft** writes `magazine_article_overrides` only. **Publish article**
  inserts a self-contained snapshot into `studio_publish_jobs`;
  `.github/workflows/studio-publish.yml` claims it, writes `content/**/posts/<slug>.json`,
  builds, commits and pushes to `main`. The scheduled runner is intentional: no
  GitHub write token ever reaches the browser. Read `docs/publishing/STUDIO_PUBLISHING.md`
  before changing the queue or the workflow.
- The sold issue PDF has its own draft/promote flow in the same job table:
  **Build draft** queues `issue_pdf_draft`, the runner uploads the exact file to
  `drafts/issues/`, the founder downloads it, and **Publish this PDF** queues
  `issue_pdf_publish` with that object path and SHA-256. Promotion copies those
  exact bytes to `issues/cosymagazine-<YYYY.MM>-<lang>.pdf` and publishes the
  `magazine_issues` row. It never rebuilds. The separate
  `.github/workflows/studio-issue-pdf.yml` handles these jobs and does not commit
  site files. See `docs/publishing/STUDIO_PUBLISHING.md`.

## Issues and editions

- Language coverage lives in one map, `js/languages.js` (UMD: browser and build).
  English, French and Russian run **A1–C2** and are the only full editions. Italian and
  Greek run **A1–B2** as article tracks. `es`, `de`, `pt`, `hy`, `ka`, `tt`, `ba`, `br`
  and `cv` are the teachers' **A1 / A2** track. Per-article `level` remains the
  authority for an individual piece; the map is the teaching range and edition policy.
- An issue is published as one **edition per edition language**. Only `en`, `fr`, `ru`
  have editions (`EDITION_LANGS` in `scripts/build/generate-issues-catalog.js`). Other languages
  publish articles that live inside the edition written in their own language — they are
  not separate issues. Do not infer edition status from article count.
- An article belongs to the edition matching its own `language`, so the English edition
  lists English articles only. The language pills on each catalog card still link every
  published variant, so nothing becomes unreachable.
- Articles in 14 languages that are one article are linked with `translationOf` to a hub
  slug (`top-10-verbs`, `top-100-a1`). Without it each variant counts as a separate
  article and inflates the catalog. `tests/test_build_integrity.mjs` guards both rules.
- `docs/issues/ISSUE_08_AUGUST_COMPLETE_BLUEPRINT.md` is the authoritative page roster for
  August. The sold PDFs are produced by `scripts/ops/build-issue-pdf.js`
  (`npm run build:issue:pdf`) and published by `scripts/ops/publish-issue-pdf.js`.
- Sold PDFs are **not** committed (`private-issues/` is gitignored) and are gated behind
  Supabase: `js/issue-download.js` calls the `get-issue-download-url` edge function with
  `{ volume_number, language }`, so each edition is bought and served per language.
- The print browser has no emoji font, so `build-issue-pdf.js` strips emoji at HTML
  assembly. Do not print raw blueprint copy: it is emoji-rich and would come out as tofu.
  Arrows (`→`, `↗`) are real editorial text and fall back to DejaVu, which is expected.
- Quiz options (`.quiz-option-btn`) are study content, not chrome. Print CSS restyles them
  as an upper-alpha list; only reader-only buttons (`.fulllist-btn`, `.flip-nav`) are hidden.
- An issue may author its own **running order** by giving every post a numeric `printOrder`.
  `loadEdition()` then sorts by it and `buildHtml()` prints the issue as one sequence: no act
  opener pages, no Front of Book / The Well bands in the contents. The number lives on the post,
  so it travels to every language edition; an issue without `printOrder` keeps the three acts.
  August 2026 uses this, and the roster is in `docs/issues/ISSUE_08_AUGUST_COMPLETE_BLUEPRINT.md`.
- The recurring speaking-club departments (`wonder_column`, `debatable_relatable`, `mind_matters`,
  `if_you_were`, `science_expander`, `life_with_without`, `greatest_quotes`) are openers and
  outros, not standalone essays: each one carries the issue's theme in its own words, hands over
  to the piece it opens (founder conversation, student conversation, the desk, teacher
  conversation, the word list, Idiom Detective and COSYlanguages Sightings), and carries one
  "This could be a good research question" marginalia block. `greatest_quotes` closes the main
  discussion. Their position varies per issue — that is what `printOrder` is for.
- A department must not print an orphan mast: the article mast lives inside `.article-head`,
  which is `break-inside: avoid`, so a head that does not fit moves to the next page whole.
- An issue names its **three questions** in the opener and answers each one where its question is
  asked, as an `issue-answer` marginalia (`culture-bite` with `kind: "issue-answer"`, teal border).
  2027.01 answers "who decided this is not for you" in the school-or-you debate — taking over the
  department's "our opinion" slot instead of sitting next to it — "how to get over a bad trip" at the
  end of the founder conversation, and "how to fall in love with a language" at the end of the quotes
  column, where it also carries the handover to the service pages. Keep an answer short enough for the
  column it lands in: an aside is `break-inside: avoid`, so a long one at the end of an article buys a
  whole extra page, and a doodle above it buys another.
- Evergreen posts (`contentType: 'evergreen'`) belong to no volume, so they are absent
  from the issue catalog and carry no `issue_volume` in `posts.json`.
- The `crossword` block is authored as `grid` (rows of letters, `#` blocked, `.` blank),
  `across`/`down` entries with `number`, `clue`, `answer`. The build derives the clue
  numbers from the grid (`crosswordNumbering`), so never hand-number entries. Print CSS
  sizes the grid from `--cw-cols`/`--cw-rows`: a taller puzzle gets smaller cells instead
  of overflowing the page. The caption and grid share `.crossword-board` with
  `break-inside: avoid`, so the board never splits across a page; the clues and key flow
  after it. A post with `printPageBreak: true` starts on a fresh page when a department
  has to open at the top of one.
  `CROSSWORD_LABELS` covers eight languages; add labels before publishing a crossword in
  one of the others, or the chrome falls back to English.
- The `verb-fan` block is the hand-drawn mind map used by the January 2027 top-10 verbs
  guides in EN, FR and RU. It is authored as `verb`, `translations` (`{ code, word }`) and
  `items` (`{ label, example }`); the build draws one curved wire per item and keeps the
  labels and examples as real list items, so the fan stays searchable and selectable.
  `verb-head` renders the same translation line on its own, before the conjugation table;
  the fan then carries it with `head: false`, so the reading order is verb + translations,
  table, diagram, usage notes, then the print-only level-up box. The header is a two-column
  grid so the verb keeps the right edge when the translations wrap. `js/flipbook.js` treats
  the fan as atomic (like a recipe) and scales it to fit; the printed fan uses
  `column-span: all` and `break-inside: avoid`. In the printed guide every `verb-head`
  starts a fresh sheet (`.page.article.verb-guide`), including the first one after the
  introduction, so one verb never begins below the tail of the previous one. When a
  language needs two lexical verbs for one head (`savoir / connaître`, `aimer / plaire`,
  `work / study / learn`), list both in the translation line rather than keeping the
  shorter one only.
- The `word-chain` block is a standalone parallel-language chain: `languages`
  (`{ code, label, words }`, every row the same length), optional `relations`
  (`→`, `↔`, `≠`, `➔`), optional `title`/`caption`, and `inline` when the chain should
  flow inside the article's two-column body instead of spanning it. Rows share one flex
  template, so a stage lines up across languages. The January 2027 Top 100 does not use
  it: each chain card owns the edition's chain and carries the other four languages as
  compact `wc-row` translations underneath, so the five-language map is not printed twice.
  The standalone chain spans the gutter, prints the full language name, and hides the code
  on mobile while a long chain wraps.
- The **Culinary Salon** is a recipe book: `presentation: "recipe-book"` plus one `recipe`
  block per dish, and every recipe prints on its own page with the language it came from on
  the left and the edition's language on the right. `build-issue-pdf.js` emits the masthead
  and the menu first, then a page per recipe, so the sheet break is structural rather than a
  `break-before` that multicol may drop. When `originLang` equals the edition language the
  page prints one full-width column instead of the same recipe twice. The block renders an
  `<hr class="page-break-hint">` so the flipbook would start a new page — but a recipe-book
  article is not paginated at all (`data-recipe-book`), because a 580px flipbook page cannot
  hold a recipe in two languages above reading size.

### Print pagination

- **Articles run on.** Only zone openers, the contents page, `printPageBreak` pieces and the
  crossword take `break-before: page`. A forced break per article left sheets three-quarters
  blank when a piece ended mid-page, which is what made the sold PDFs feel like drafts.
  `.page.article` must therefore stay `break-before: auto`; the crossword is the exception
  because a puzzle split from its how-to copy is unsolvable.
- The printed page starts its body at 16mm and the stamped running head sits at 9mm above a
  hairline rule at 11.5mm. Those three numbers are one system: a body that starts at 12mm
  collides with the head and every page reads as a Word document with a header in the text.
- Source tables arrive with web paint (`border="1"`, tinted cells, fixed widths). `cleanPrintDom()`
  strips it before pagination and the print sheet supplies the rules; `tr { break-inside: avoid }`
  keeps a row whole while `thead` repeats on the continuation page.
- The closing doodle is a `break-inside: avoid` figure inserted before the last
  paragraph. When an article already fills its page, that figure is what pushes the
  tail onto a near-empty sheet: set `printDoodle: false` on the post instead of
  trimming copy you want to keep. Audit a build by measuring fill per page — anything
  under ~45% that is not a zone opener, the letter page or back matter is a spill.
- The article body is a `column-count: 2` flow, so page furniture inside it is fragile:
  - `column-span: all` only works on a *direct* child of `.article-body`. `cleanPrintDom()`
    unwraps the source's unclassed layout divs for exactly that reason — a table inside a
    wrapper cannot span the gutter and jumps columns out of reading order.
  - `break-inside: avoid` on the *first* block of the body (a banner, a box) makes Chromium
    move the whole flow to the next page and leave the head alone on a blank sheet. Span it
    instead, or drop the rule.
- Body copy carries its own volume strings (`"Vol. 2026 — Master Editorial Hub"`). The build
  rewrites a bare `Vol. YYYY` to `Vol. YYYY.MM`; without it every edition of a year prints
  the same, wrong volume.
- The editorial blueprint is **not printed**. `content/blueprint.json` (19 elements) stays as
  planning data, but the appendix page that used to close every edition was cut: a reader
  does not buy the magazine to read its production rules, and the contents page carried a
  row for a page no one turns to. Back matter is now the word index, the notes page and the
  colophon, and the running head stops at the word index
  (`backmatterPage: locatedPages.__wordindex__`). `tests/test_issue_pdf.mjs` asserts an
  edition does not print the charter.
- A marginal note says what kind of note it is, in colour as well as in its label.
  `marginaliaKind()` in `scripts/build/lib/blocks.js` reads the authored title and emits
  `research-question` (violet, flask), `did-you-know` (gold, eye) or `working-definition`
  (olive, book); an explicit `kind` on the block wins, and anything else stays the plain
  paper note. The stems are per language because titles are written in the post's language,
  so a new label family needs its stem added there or it prints as a plain note. The
  contents legend carries the same three colours under *How to read this issue*, and the
  key is its own row: merged into the reading row it wraps raggedly in Russian, split into
  a separate block it overflows the contents page in English. Site and print share the
  palette (`css/magazine-templates.css` mirrors the print values).
- The edition closes with a dedicated **colophon page** (`colophon-page`), not a colophon
  block inside the contents flex column. A colophon in the contents flow overflows the page
  and pushes the whole TOC to a blank second sheet; keep the contents page to the TOC alone.
- Chromium cannot print a per-page running head, so the desk name is stamped into the
  footer with pdf-lib (`runningDesks()` + `drawFolios()`), in the edition language. That
  needs a Unicode face — `@pdf-lib/fontkit` plus a system DejaVu — because the Russian desks
  are Cyrillic. Without the font the foot falls back to the folio alone; nothing breaks.
- An issue can run in **two movements**. `PART_TWO_FROM` in `build-issue-pdf.js` marks the
  `printOrder` where the second one starts, and `partSeamHtml()` prints the seam band in the
  edition's language. The band rides on the article head that crosses the line, so the turn
  opens a page with the band and the first piece of the second half underneath — a seam that
  gets a sheet of its own leaves a 90%-empty page. Issue 01 uses it: the fear half ends with
  the teacher conversation, then «Часть вторая · Поворот к любви» opens on the issue's list,
  whose February section is where the issue declares the turn.
- When checking a build, look for pages under ~45% fill. Zone openers are deliberately
  sparse; anything else is a pagination bug. Measure content only: blocks ending above
  y≈795 pt, or the footer reads as full text.

## i18n

- Interface strings live in `js/i18n/*.json`. Post free-text fields (e.g. a raw
  `issue.number` like `"Vol. 2026 — December Issue"`) must be normalized/localized
  before display, or English leaks onto non-English pages. `build-blog.js` normalizes
  issue numbers to `Vol. YYYY.MM` and derives issue titles from the month.
- Nine article-track languages (`ba`, `br`, `cv`, `de`, `es`, `hy`, `ka`, `pt`, `tt`)
  have **core post-page dictionaries**: navigation, footer, byline/folio chrome, desk
  labels and issue titles. `getTranslationsForLang()` deep-merges them over `en.json`
  so listing-only keys still resolve during the build. Do not treat these files as
  complete interface dictionaries; add the remaining keys before offering the language
  in a listing-page language selector.
- `js/shell.js` applies `data-i18n` on article pages too (not only on `data-ui-lang="auto"`
  listing pages), so the generated post text and the runtime navigation agree. The
  dictionary fetch runs over HTTP; `file://` previews intentionally fall back to the
  built English markup, which is why PDF assembly does not depend on the shell.
- `js/flipbook.js` has no dictionary of its own for page wording: the toolbar, the
  contents `<select>`, the page `aria-label` and the live announcer all derive "page"
  from `pageXofY` in its inline dictionary, so a Russian page never says "Page 1:".
- Top 100 variant `title`, `dek`, `kicker`, body category labels, section headings,
  item counts, cross-link banner and tags are localized. `scripts/content/localize_top100_chains.py`
  localizes the 2027-01 RU and FR master lists (chain heads, domain goals, descriptions, milestones,
  badge) and keeps the vocabulary pairs in English as the cross-language reference.
  `scripts/content/top100_five_languages.py` owns the 100 rows in Russian, English, French,
  Italian and Greek, with the same arrows (↔ ≠ ➔). It regenerates the chain cards, splits
  the intro from the chain list so the PDF does not wrap 100 cards in a paragraph, and
  embeds the four companion-language rows inside each card. It calls the frame localizer,
  so edit the words, titles or emojis there and re-run instead of touching the three JSONs.
  `scripts/content/top10_verbs_multilingual.py` closes each verb page (RU, FR, IT, EL) with the
  same verb in the other four languages: dictionary form plus the «I» of the present. It keys off
  the ten mistake cards, so a section without one gets no strip. `scripts/content/localize_top100_body.py`
  holds the glossary and is idempotent; use it when adding a new Top 100 variant.
- `tests/blog_i18n_script_validation.spec.ts` renders every non-English page and
  asserts no untranslated English UI strings. Its brand allowlist is for legitimate
  external brand names only — never widen it to silence a real leak.
- Localized post table headers, `listTitle` values and section headings are content,
  not chrome: they must be written in the post language. English labels such as
  `Verb`, `What it is for`, `Useful phrases` and `The full list` are leaks even when
  the rest of the article is translated.
- Chuvash copy uses the Cyrillic letters `ӑ ӗ ҫ ӳ`, never the Latin `ă ĕ ç ÿ`.
  The Latin forms are an old transliteration and break search, fonts and spellcheck.
- Interface dictionaries exist only for `en`, `fr`, `it`, `ru`, `el`. For every
  other content language, `build-blog.js` now falls back to the post's own
  `issue.title` instead of the English `blog.issue_<month>_title`; keep that
  source title localized when editing those tracks.
- Italian and Greek are A1–B2 article tracks, so their post `level` values must not
  exceed B2. English, French and Russian are the only A1–C2 tracks.
- French post copy carries non-breaking spaces before `: ? ! ;` and inside guillemets.
  Without them the flipbook and the printed PDF break `« préparation »` across a line
  and start the next one with a stray `»`. `tests/test_french_typography.mjs` scans every
  French post for an ASCII space in those positions; fix content, never the test.
- Russian school vocabulary follows the school, not the English source: `класс` is the
  room/group, `парта` a pupil's desk, `кабинет` a subject room and `аудитория` an
  adult-course room; `учительская` is the staffroom/teacher section. French uses
  `la rentrée` for the start of the school year, not `le début de l'école`.

## Editorial voice

- Prose keeps the em dash for work only a dash can do: a definitional break, an elliptical
  pair (`у Смита — коридор`), a dialogue opener, a range. Where a comma, a colon or a
  semicolon carries the sentence, it wins. Interview copy is the speaker's own words in
  transcript form, so layout talk ("this line stands before the answer") never goes inside
  a quotation; the department name is explained in the speaker's voice instead.

## Issue covers

- `js/art/vogue-cover.js` draws the portrait 3:4 covers on `issues-catalog.html`.
  `ISSUE_COVERS` holds **art only** (palette, `photo`); the copy comes from
  `js/i18n/*.json` under `catalog.covers.<key>` and is passed in as `fitTexts`.
  Keep it that way — when the copy also lived in `ISSUE_COVERS`, the renderer
  measured one string and drew another, and long English lines overflowed.
- The **hero line is the issue's real name**, taken from `blog.issue_<month>_title`
  — the same key as the section heading — and passed as `heroI18nKey`. Never give
  the cover an invented headline: a cover that said "THE FIRST TERM" while the
  issue was "Get ready for school" shipped once and had to be pulled. Because the
  name is long and Greek runs to 51 characters, the hero is HTML inside a
  `foreignObject` so it wraps and re-wraps per language when shell.js swaps
  `textContent`; a stacked-`<tspan>` hero would keep its built language. It is
  sized to stay the largest type on the cover (tests assert it beats the kickers).
- Each cover is a **photograph**, not drawn line art. Earlier parametric busts
  read as uncanny (white ellipse eyes), so covers now show rooms, objects and
  place, never a face. Photos live in `images/covers/<key>.jpg` and are
  **CC0 or public domain only** — the editions are sold, so no attribution or
  share-alike licences. `images/covers/CREDITS.json` records the source page and
  licence for every file; `tests/test_cover_art.mjs` fails if a cover, its credit
  or a sellable licence is missing, and asserts the cover embeds `<image>` and
  draws no `<ellipse>`. Add a new photo by dropping the file in, adding its
  credit, and pointing `ISSUE_COVERS[key].photo` at it. Also add the `-home.jpg`
  (600x800), `-mid.jpg` (480x640) and `-mini.jpg` (108x144) variants, plus
  `-home.webp` and `-mid.webp`; the homepage issue teaser uses the mini through
  `srcset`, and the magazine hero uses a `<picture>` WebP source with the JPEG
  fallback. The podcast special uses
  the October desk photograph, not the old host portrait: the no-faces rule
  applies to the cover wall and the printed cover alike.
- The photo is full-bleed under a vertical scrim. Keep the scrim light enough in
  the middle band that the image reads (target mid-band luminance ~0.12–0.25),
  and rely on the `paint-order="stroke"` halo behind cream type for legibility
  rather than darkening the whole cover to black.
- `scripts/ops/build-issue-pdf.js` writes its HTML into `private-issues/` and
  loads it from `file://`, where a relative `images/covers/...` href would miss.
  It inlines the photo as a data URI — keep that when touching the PDF path.
- Every localized cover string must be a **single text node**. `shell.js` sets
  `textContent` on the element carrying `data-i18n`, so a string split over
  several nodes keeps its built language on the extra nodes and renders a
  mixed-language cover. `tests/test_vogue_cover.mjs` asserts one node per key.
- Cover text is sized for the **widest translation**, not the English string,
  because the swap happens at runtime. Type is set on one line (no wrapping
  across nodes) and shrinks to fit the column; keep kickers to 2–3 words.
- `estimateWidth()` is a per-character-class estimate with a 1.32 safety factor,
  calibrated against the real fonts (worst measured case 1.24x, Greek caps).
  Re-measure before lowering it.
- `tests/vogue_covers.spec.ts` renders every cover in all five interface
  languages and fails on text that leaves the canvas or crosses into the
  subject band.

## List images

- A pick in the issue's list may carry one image, but **never a film poster, a book
  jacket or an album cover**: those are all rights reserved, and the editions are sold,
  so no editorial or teaching exception covers them. What ships is a public-domain scan,
  a CC0 photograph or a **CC BY** photograph — the place, the object, the animal. CC BY
  is allowed because the caption prints the author and the licence under the plate;
  share-alike stays out, since it reaches further than the picture.
- `images/list/CREDITS.json` records file, title, artist, licence, licence URL, source
  page, holding collection and the pick it illustrates. `tests/test_list_images.mjs`
  fails when a file has no credit, a credit has no file, the licence is outside
  public domain / CC0 / CC BY, a CC BY caption omits the author, or a stray image sits
  in the folder.
- The caption carries the credit line in the post's own language and names the licence.
  The block is `type: "image"`; `layout: "thumb"` keeps it inside one column (58 mm),
  without it the figure spans the gutter. `build-issue-pdf.js` inlines both as data URIs.
- A spanning plate belongs after the **last** pick of a section, never mid-paragraph:
  it splits a sentence across the gutter. `layout: "thumb"` sits under its own pick
  instead, for a picture a rights holder has actually cleared.
- A photograph of *the place, the object or the animal* is not a picture of *the work*.
  Readers read a stand-in as the poster or the jacket and find it wrong, so a pick
  without cleared artwork is better left as text.

## Known non-issues (do not "fix")

- `content/**/posts/*.json` may reference local audio under `audio/` that is not committed; the
  build omits a player when the file is absent, so nothing renders broken.
- Some issues are future-dated on purpose (editorial calendar). Sitemap `lastmod`
  is clamped to the build date, so this is fine.
