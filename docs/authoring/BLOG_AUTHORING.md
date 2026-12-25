# COSYmagazine Post Authoring Guide

This document is the definitive authoring specification and schema reference for creating, editing, and publishing articles in COSYmagazine.

---

## 1. Overview & Architecture

Article publishing in COSYmagazine follows a **zero-code, single-source-of-truth JSON pipeline**:

- **Source Location**: `content/**/posts/*.json` (issue articles under `content/issues/<YYYY-MM>/posts/`, site-only series under `content/website/<desk>/posts/`)
- **Canonical Format**: Every article is written as a structured JSON object adhering to `docs/reference/SCHEMA.md`.
- **Zero-Code Publishing**: Adding a new post requires **zero code changes** to index files, CSS, or JS templates. Add a JSON file under the right folder in `content/` and run the build script.
- **Build Pipeline**: Executing `node scripts/build/build-blog.js` automatically:
  1. Validates post schema and field constraints.
  2. Renders standalone static HTML post pages at the repository root (`{slug}.html`).
  3. Compiles the newsstand data at `posts.json` and `index.json`.
  4. Generates Open Graph cover art in `og/{slug}.svg`.
  5. Updates the podcast RSS feed at `podcast.xml`.

---

## 2. Top-Level Metadata Fields

Each post JSON file MUST contain the following top-level fields:

| Field | Type | Required | Description | Allowed / Example Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `string` | Yes | Unique string identifier. | `"post-2026-top100-en"` |
| `slug` | `string` | Yes | URL-friendly slug used for HTML page and SVG cover. | `"top-100-a1-english"` |
| `language` | `string` | Yes | ISO 639-1 code of the article content. | `"en"`, `"fr"`, `"it"`, `"ru"`, `"el"`, `"es"`, `"de"`, `"pt"`, `"hy"`, `"ka"`, `"tt"`, `"ba"`, `"br"` |
| `translationOf` | `string` | No | Base post slug if this is a language variant. | `"top-100-a1"` |
| `draft` | `boolean` | No | When `true`, post is excluded from production builds. | `false` |
| `desk` | `string` | Yes | Editorial desk classification. | `"Front Page"`, `"Words"`, `"Grammar Made COSY"`, `"Say It"`, `"Culture & Quotes"`, `"Long Reads"`, `"COSYevents"`, `"The Podcast"`, `"Back Issues"`, `"Reflections"` |
| `format` | `string` | Yes | Vogue/Gazette layout format. | `"list"`, `"essay"`, `"qa"`, `"ranking"`, `"photo-essay"`, `"quiz"`, `"quote-wall"` |
| `section` | `string` | No | 14-section anatomy classification (see `docs/issues/MAGAZINE_ISSUE_STRUCTURE.md`). | `"founder_interview"`, `"learner_spotlight"`, `"words_core"`, `"grammar_cosy"`, `"saturday_mistakes"`, `"debatable_relatable"`, `"science_expander"`, `"greatest_quotes"`, `"wonder_column"`, `"mind_matters"`, `"life_with_without"`, `"if_you_were"`, `"cultural_salon"` |
| `level` | `string` | Yes | CEFR target level. | `"A1"`, `"A1"`, `"A2"`, `"B1"`, `"B2"`, `"C1"`, `"C2"`, `"A1–B2"` |
| `issue` | `object` | Yes | Magazine volume and issue title object. | `{ "number": "Vol. 2026.08", "title": "Get ready for school" }` |
| `date` | `string` | Yes | Publication date (`YYYY-MM-DD`). | `"2026-08-15"` |
| `title` | `string` | Yes | Primary headline title. | `"Top 100 Essential Words for Beginners"` |
| `kicker` | `string` | Yes | Uppercase editorial category kicker. | `"FOUNDATIONAL VOCABULARY"` |
| `dek` | `string` | Yes | Article subheadline / summary deck. | `"Master the core 100 words every learner needs for everyday conversation."` |
| `tags` | `string[]` | Yes | Topic tags for filtering. | `["Vocabulary", "Top 10 / Top 100", "A1"]` |
| `readingTime` | `number` | Yes | Fallback value. The build recomputes it from visible prose at 200 wpm. | `5` |
| `podcast` | `object` | No | Optional podcast metadata. If present, `episode` must be a number. | `{ "episode": 1, "audioUrl": "audio/top100-en.mp3" }` |
| `artDirection` | `object` | Yes | Design system palette, typography, and motif. | See Art Direction Object below |
| `blocks` | `block[]` | Yes | Sequential array of content blocks. | See Content Block Types below |

### Art Direction Object (`artDirection`)
```json
"artDirection": {
  "palette": ["#0d9488", "#faf7f2", "#1e293b"],
  "fonts": {
    "display": "Fraunces",
    "text": "Commissioner",
    "accent": "Fraunces"
  },
  "layout": "magazine-spread",
  "motif": "paper-cut",
  "seed": "top-100-en-2026",
  "coverOverride": null
}
```

---

## 3. Content Block Types & Stage Directions

Articles are composed of an ordered array of block objects.

### Stage Directions (`say` & `beat`)
Every block MAY include optional stage direction properties for automated audio narration and Stage Mode presentation decks:
- `say` (`string`): Spoken text script for teleprompter mode (`?script=1`) and audio narration.
- `beat` (`object`): Visual camera and animation directions for Stage Mode (`?stage=1`):
  ```json
  "beat": {
    "duration": 1500,
    "camera": "pan-zoom",
    "reveal": "fade-in",
    "target": "#block-3"
  }
  ```

### Valid Block Types

1. **`heading`**: Section headers.
   - `level` (1–6), `text` (string).
2. **`paragraph`**: Body paragraphs.
   - `text` (string, supports semantic HTML elements like `<strong>` or `<em>`).
3. **`list-item`**: Bulleted or numbered lists.
   - `ordered` (boolean), `items` (array of strings).
4. **`table`**: Data or comparison tables.
   - `headers` (string[]), `rows` (string[][]), `caption` (optional string).
5. **`example`**: Target language usage examples.
   - `targetText` (string), `gloss` (string), `context` (optional string).
6. **`pronunciation`**: Phonetic transcriptions and audio triggers.
   - `word` (string), `ipa` (string), `audioUrl` (optional string).
7. **`pullquote`**: Editorial quote blocks.
   - `quote` (string), `attribution` (optional string).
8. **`image`**: Visual assets with captions and accessibility tags.
   - `url` (string), `alt` (string), `caption` (optional string).
9. **`quiz`**: Embedded Concept Checking Questions (CCQs) and practice items.
   - `question` (string), `options` (string[]), `correctIndex` (number), `explanation` (string).
10. **`culture-bite`**: Cultural background or regional notes.
10b. **`mistake-card`**: A complete "Saturday Mistakes" unit (wrong / right / why / rule / examples / interactive quiz). See SCHEMA.md.
    - `title` (string), `content` (string).
11. **`quote-wall`**: Multi-quote editorial grids.
    - `quotes` (array of `{ "quote": string, "author": string }`).
12. **`links`**: Ecosystem navigation callouts.
    - `destination` ("cosydictionary" | "cosytools" | "events" | "practice"), `url` (string), `label` (string).
13. **`verb-fan`**: A verb at the top right with one curved wire per everyday job (Words Desk verb guides).
    - `verb` (string), `translations` (array of `{ code, word }`), `items` (array of `{ label, example }`).
14. **`word-chain`**: One sequence of words in parallel languages, one row per language.
    - `languages` (array of `{ code, label, words }`; every row has the same number of words), `relations` (optional array of `→`, `↔`, `≠` or `➔`), `title` / `caption` (optional strings), `inline` (optional boolean; flow inside the article body instead of spanning the gutter).

The schema also accepts the print-only `crossword`, `recipe` and `page-break` blocks; see `docs/reference/SCHEMA.md` for their payloads.

---

## 4. Step-by-Step Publishing & Validation Workflow

1. **Create the JSON file**:
  Save a new JSON file in `content/issues/<YYYY-MM>/posts/{slug}.json` (or `content/website/<desk>/posts/` for a site-only series).

2. **Validate Schema**:
   Run the schema validator to verify syntax, required fields, and block structures:
   ```bash
   node scripts/build/validate-blog-schema.js
   ```

3. **Build Article HTML & Assets**:
  Run the complete static-site build:
   ```bash
  npm run build
   ```
  This generates the HTML page in `{slug}.html`, updates `posts.json` and `index.json`, creates cover art in `og/{slug}.svg`, and updates `podcast.xml` and `sitemap.xml`.

4. **Verify Tests**:
   Run the automated magazine test suite:
   ```bash
   node --test tests/test_blog_schema.mjs tests/test_blog_index.mjs tests/test_blog_magazine.mjs
   ```

---

## 5. Worked Example Post

Below is a complete, minimal, valid example of a post JSON file (`content/issues/2026-08/posts/sample-authoring-guide.json`):

```json
{
  "id": "post-sample-authoring-001",
  "slug": "sample-authoring-guide",
  "language": "en",
  "draft": false,
  "desk": "Front Page",
  "format": "essay",
  "level": "A1",
  "issue": {
    "number": "Vol. 2026.08",
    "title": "Get ready for school"
  },
  "date": "2026-08-01",
  "title": "Welcome to COSYmagazine Publishing",
  "kicker": "EDITORIAL GUIDE",
  "dek": "A practical walkthrough of creating content with the COSYlanguages single-source JSON pipeline.",
  "tags": ["Guide", "Top 10 / Top 100", "EcosystemUpdate"],
  "readingTime": 2,
  "podcast": {
    "episode": 1,
    "audioUrl": "audio/sample-authoring-guide.mp3"
  },
  "artDirection": {
    "palette": ["#0d9488", "#faf7f2", "#1e293b"],
    "fonts": {
      "display": "Fraunces",
      "text": "Commissioner",
      "accent": "Fraunces"
    },
    "layout": "magazine-spread",
    "motif": "paper-cut",
    "seed": "sample-guide-2026",
    "coverOverride": null
  },
  "blocks": [
    {
      "type": "heading",
      "level": 2,
      "text": "1. Simple, Single-Source Publishing",
      "say": "Section one: Simple, Single-Source Publishing.",
      "beat": {
        "duration": 1000,
        "camera": "pan-zoom",
        "reveal": "fade-in"
      }
    },
    {
      "type": "paragraph",
      "text": "Publishing on COSYmagazine requires no HTML coding. Authors create a structured JSON post under <code>content/</code> and run the build script.",
      "say": "Publishing on COSYmagazine requires no HTML coding. Authors create a structured JSON post and run the build script."
    },
    {
      "type": "example",
      "targetText": "Bonjour, comment ça va ?",
      "gloss": "Hello, how are you?",
      "context": "Informal greeting among peers.",
      "say": "Example: Bonjour, comment ça va?"
    },
    {
      "type": "quiz",
      "question": "Which folder holds the canonical source JSON files for articles?",
      "options": ["/content/", "/html/", "/src/"],
      "correctIndex": 0,
      "explanation": "All canonical post JSON files are located under content/.",
      "say": "Quick check: Which folder holds canonical post files?"
    }
  ]
}
```

## Rich blocks: diagrams, cards and page breaks

Any block may carry optional fields that only affect the **web page**. Stage mode and the Teleprompter always use the plain `text` / `items`, so these blocks stay readable everywhere.

| Field | Where | What it does |
| --- | --- | --- |
| `html` | any block | Rich web rendering (verb cards, figures, scales). `text` / `items` remain the plain fallback for Stage & Script. |
| `webOnly: true` | any block | Shown on the page only; removed from Stage / Script data (use for page-break hints). |
| `stageOnly: true` | any block | Used by Stage / Script only; not rendered on the page (use for headings already inside an `html` card). |

Ready-made component classes live in `css/article-visuals.css`: `vcard` (verb card), `cosy-fig` (figure frame), `flow3`, `dtree`, `collo`, `scale`, `ba` (before/after), `plan7`.
To force a page turn in the flipbook, add a block `{ "type": "paragraph", "webOnly": true, "html": "<div class=\"page-break-hint\"></div>", "text": "" }`.

Quiz blocks are interactive: the answer is revealed only after the reader taps an option.

## Podcast audio and RSS

Podcast metadata is optional. The RSS generator includes a post only when its `podcast.audioUrl` points to an existing local audio file or an absolute HTTP(S) URL. Local audio assets are expected under `audio/`; posts without available audio remain regular articles and are omitted from the feed.

## Newsstand languages

The home page shows cards in **English, French, Italian, Russian and Greek**, following the language selected in the site navigation. Articles with no version in that language show the original, tagged "Only in English".

## Studio workflow: standalone articles, status and the paper edition

- **Standalone articles** (articles that are not part of an issue) have no `issue`
  and `contentType: "evergreen"`. In the Studio, untick "Part of a magazine".
- **Status** (Review step): idea, assigned, drafting, in-review, fact-checked,
  approved, published. Only `published` is live; every earlier status keeps
  `draft: true`.
- **Fact-check ledger** is saved in `workflow.ledger`. An article that names a real
  person (`workflow.featuresRealPerson`) cannot be published until
  `consentOnFile` is `done`.
- **Digital and paper**: each block can be digital only or paper only (`medium`).
  Paper-only blocks are left out of the website.
- **Paper planning**: use Story, "Plan issue". Details and what is not
  automated are in `docs/reference/PRINT_SPEC.md`. Fields are in `docs/reference/SCHEMA.md`.
- **Scheduling**: set a publish date in the Review step and publish. The site holds
  the article back and releases it on that day with the daily run. To cancel, clear
  the date or set the status back to a draft state. The release runs once a day, so
  a post can go live up to a day after midnight UTC.
- **Publishing from Studio**: **Save draft** stores the article in Supabase only.
  **Publish article** queues a job; the Studio publishing workflow writes the
  article to `content/`, runs the build and commits the generated site. The runner
  checks every five minutes, so the page appears after that delay plus the GitHub
  Pages deployment. See `docs/publishing/STUDIO_PUBLISHING.md`.
- **Issue PDF**: open **Issue PDF** in the Studio, choose the volume and edition
  language, and **Build draft**. The runner uploads a draft to private storage;
  download and check it, then **Publish this PDF**. Promotion copies the exact
  approved file to `issues/` and marks the matching `magazine_issues` row. The
  PDF workflow does not commit site files and is separate from the article queue.
