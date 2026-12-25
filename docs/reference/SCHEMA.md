# COSYmagazine Post Schema

This document specifies the canonical JSON/Object schema for articles within the COSYmagazine static publishing platform.

---

## 1. Top-Level Fields

| Field | Type | Required | Description | Example / Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `string` | Yes | Unique UUID or canonical string identifier for the post. | `"post-welcome-2026-001"` |
| `slug` | `string` | Yes | URL-friendly post slug (lowercase, hyphenated). | `"sample-authoring-guide"` |
| `language` | `string` | Yes | Language code of the post content. | `"en"`, `"fr"`, `"it"`, `"ru"`, `"el"`, `"es"`, `"de"`, `"pt"`, `"hy"`, `"ka"`, `"tt"`, `"ba"`, `"br"`, `"cv"` |
| `translationOf` | `string` | No | Slug of the base post of which this post is a translation variant. | `"replace-50-overused-phrases"` |
| `draft` | `boolean` | No | Whether the post is a draft (skipped in builds if `true`). | `true`, `false` |
| `desk` | `string` | Yes | Primary editorial desk key (localisable via UI i18n). | `"Front Page"`, `"Saturday Mistakes"`, `"COSYtalks"`, `"Grammar"`, `"Words"`, `"Grammar Made COSY"`, `"Say It"`, `"Culture & Quotes"`, `"Long Reads"`, `"COSYevents"`, `"The Podcast"`, `"Back Issues"`, `"Reflections"` |
| `format` | `string` | Yes | Article presentation format type. | `"list"`, `"essay"`, `"qa"`, `"ranking"`, `"photo-essay"`, `"quiz"`, `"quote-wall"` |
| `section` | `string` | No | Specific magazine section taxonomy (see `docs/issues/MAGAZINE_ISSUE_STRUCTURE.md`). | `"front_cover"`, `"editor_letter"`, `"founder_dispatch"`, `"wonder_column"`, `"founder_interview"`, `"debatable_relatable"`, `"student_teacher_spotlight"`, `"mind_matters"`, `"words_desk"`, `"if_you_were"`, `"grammar_made_cosy"`, `"science_expander"`, `"wonder_contest_showcase"`, `"life_with_without"`, `"community_challenge"`, `"greatest_quotes"`, `"culinary_salon"`, `"cultural_salon"`, `"thematic_crossword"` (same ids as the editor and issue planner; the validator rejects others) |
| `level` | `string` | Yes | CEFR proficiency level targeted by the content. | `"A1"`, `"A2"`, `"B1"`, `"B2"`, `"C1"`, `"C2"`, `"A1"`, `"A1–A2"`, `"B1–B2"`, `"C1–C2"`, `"A1–B2"` |
| `issue` | `object` | Yes for issue articles, optional for `evergreen` and `podcast-companion` | Magazine issue volume & title metadata object. Omit it entirely for standalone blog articles (do not invent a fake issue). | `{ "number": "Vol. 2026.08", "title": "Get ready for school" }` |
| `date` | `string` | Yes | Publication date in `YYYY-MM-DD` ISO format. | `"2026-09-10"` |
| `title` | `string` | Yes | Full article headline title. | `"Welcome to the COSYlanguages Editorial & Learning Corner"` |
| `kicker` | `string` | Yes | Uppercase editorial kicker tag line above title. | `"EDITORIAL ROOM"` |
| `dek` | `string` | Yes | Subheadline / article deck / summary description. | `"Welcome to our editorial room! Explore personal journal notes..."` |
| `tags` | `string[]` | Yes | Array of topic tags for filtering. | `["Welcome", "EcosystemUpdate", "LanguageLearning"]` |
| `readingTime` | `number` | Yes | Fallback value; the build recomputes it from visible prose at 200 wpm. | `1` |
| `podcast` | `object` | No | Optional episode metadata. The validator requires a numeric `episode` when this object is present. | `{ "episode": 1, "audioUrl": "audio/welcome-podcast.mp3" }` |
| `artDirection`| `object` | Yes | Visual styling & stage direction metadata. | `{ "palette": ["#0d9488", "#faf7f2", "#1e293b"], "fonts": { "display": "Fraunces", "text": "Commissioner", "accent": "Fraunces" }, "layout": "magazine-spread", "motif": "editorial-stars", "seed": "cosy-001", "coverOverride": null }` |
| `blocks` | `block[]` | Yes | Array of structured content blocks forming the body. | See Block Types below |
| `contentType` | `string` | No | What kind of piece this is. Posts without it are treated as issue articles. | `"issue-article"`, `"evergreen"`, `"podcast-companion"` |
| `status` | `string` | No | Editorial workflow stage. Anything other than `"published"` must also have `"draft": true`. | `"idea"`, `"assigned"`, `"drafting"`, `"in-review"`, `"fact-checked"`, `"approved"`, `"published"` |
| `workflow` | `object` | No | Owner, notes and the rights / fact-check ledger. See "Editorial workflow". | `{ "owner": "JY DM", "featuresRealPerson": false, "ledger": { "quotesVerified": "done" } }` |
| `print` | `object` | No | Press metadata for the paper edition. | `{ "pages": 2 }` |

---

## 2. Block Types (`blocks[]`)

Every block object MUST contain a `type` field matching one of the 18 valid block types listed below, plus type-specific payload properties.

In addition, **every block MAY include optional stage direction fields**:
- `say` (`string`): Spoken script text for audio narration/podcast read-aloud.
- `beat` (`object`): Stage directions for camera movement and visual animations, e.g.:
  ```json
  "beat": {
    "duration": 1200,
    "camera": "pan-zoom",
    "reveal": "fade-in",
    "target": "#block-1"
  }
  ```
- `className` (`string`, optional): Extra CSS class on a `heading` or `paragraph`, used for a block that needs its own print furniture (for example a section lede that spans the gutter).

### Allowed Block Types & Payloads

1. **`heading`**
   - `level` (`number`, 1-6): Heading hierarchy level.
   - `text` (`string`): Heading text content.
2. **`paragraph`**
   - `text` (`string`): Paragraph text content (may contain inline HTML/Markdown formatting).
3. **`list-item`**
   - `ordered` (`boolean`): Whether part of an ordered or unordered list.
   - `items` (`string[]`): List item strings.
4. **`table`**
   - `headers` (`string[]`): Table header column labels.
   - `rows` (`string[][]`): Table row cells array.
   - `caption` (`string`, optional): Display caption text.
5. **`example`**
   - `targetText` (`string`): Sentence or phrase in the target language.
   - `gloss` (`string`): Monolingual explanation or structural gloss.
   - `context` (`string`, optional): Usage context or situation.
6. **`pronunciation`**
   - `word` (`string`): Target word or phrase.
   - `ipa` (`string`): International Phonetic Alphabet transcript.
   - `audioUrl` (`string`, optional): Relative URL to audio file.
7. **`pullquote`**
   - `quote` (`string`): Quote text.
   - `attribution` (`string`, optional): Speaker or author name.
8. **`image`**
   - `url` (`string`): Relative image URL.
   - `alt` (`string`): Alt text for accessibility.
   - `caption` (`string`, optional): Display caption text.
9. **`quiz`**
   - `question` (`string`): Quiz question prompt.
   - `options` (`string[]`): Answer option choices.
   - `correctIndex` (`number`): Zero-based index of correct answer.
   - `explanation` (`string`): Pedagogical explanation.
10. **`culture-bite`**
    - `title` (`string`): Title of the cultural note.
    - `content` (`string`): Cultural context description.
11. **`quote-wall`**
    - `quotes` (`object[]`): Array of `{ "quote": string, "author": string }` objects.
12. **`mistake-card`** (Saturday Mistakes pattern)
    - `title` (`string`): Name of the mistake, e.g. "Future forms".
    - `wrong` (`string`): The "not quite" sentence (include quotation marks).
    - `right` (`string`): The corrected sentence.
    - `rule` (`string`): One-sentence rule.
    - `number` (`number | string`, optional): Shown as 01, 02…
    - `why` (`string`, optional): Why learners make this mistake.
    - `examples` (`string[]`, optional): Short extra examples.
    - `quiz` (`object`, optional): `{ question, options[], correctIndex, explanation }`, rendered as an interactive "Your turn".
    - `labels` (`object`, optional): Localised UI labels `{ wrong, right, why, rule, examples, turn }` (defaults are English).
13. **`links`**
    - `destination` (`string`): Ecosystem destination (`"cosydictionary"`, `"cosytools"`, `"events"`, `"practice"`).
    - `url` (`string`): Target link URL.
    - `label` (`string`): Link anchor display label.
14. **`recipe`** (Culinary Salon)
    - One recipe on one page, printed with the language it came from on the left and the edition's language on the right.
    - `title` (`string`): The recipe's name, e.g. `"Greece: vasilopita"`.
    - `originLang` (`string`): Language code the recipe is written in (`el`, `it`, `fr`, `ru`, `en`, …). When it equals the edition language the page prints one full-width column instead of two identical ones.
    - `originLabel` / `issueLabel` (`string`, optional): What the two sides are called on the page, in their own language (`"Ελληνικά"`, `"English"`).
    - `intro` (`object[]`, optional): Blocks printed full width under the title, above the two sides.
    - `original` (`object[]`): Left side — ingredients and method in `originLang`.
    - `issue` (`object[]`): Right side — the same recipe in the edition's language.
    - `footer` (`object[]`, optional): Blocks printed full width under both sides (the "Say it in …" table, the speaking prompt).
15. **`crossword`** (Thematic Crossword)
    - `grid` (`string[]`): Rows of letters, `#` for blocked cells and `.` for open space; every row has the same length.
    - `across` / `down` (`object[]`): `{ number, clue, answer }` entries. The build derives the clue numbers from the grid, so never hand-number them.
    - `title`, `caption` (`string`, optional): Puzzle heading and the line under the board.
16. **`page-break`**
    - A marker block with no payload. The website and the printed edition start a new page at this point.
17. **`verb-fan`** (Words Desk verb guide)
    - `verb` (`string`): The verb drawn at the top right, e.g. `"Be"`.
    - `translations` (`object[]`): `{ code, word }` pairs shown above the fan, e.g. `{ "code": "FR", "word": "être" }`.
    - `items` (`object[]`): One row per everyday job, `{ label, example }`, e.g. `{ "label": "NAME", "example": "I'm Maya." }`.
    - The build draws a curved wire from the verb to each row. Labels and examples stay real HTML list items, so the fan remains searchable and selectable; print keeps the whole fan on one sheet.
18. **`word-chain`** (parallel-language chain)
    - `languages` (`object[]`): One row per language, `{ code, label, words }`, e.g. `{ "code": "FR", "label": "French", "words": ["Matin", "Après-midi", "Soir", "Nuit"] }`. Every row must hold the same number of words.
    - `relations` (`string[]`, optional): One arrow per gap, `→`, `↔`, `≠` or `➔`; defaults to `→`.
    - `title` / `caption` (`string`, optional): Heading and the line under the chain.
    - `inline` (`boolean`, optional): Let the chain flow inside the article body instead of spanning the gutter. The 100-chain master list uses this to flow two columns of compact chains through the printed page.
    - Rows share one column template, so the same stage lines up across languages. Print spans the gutter and stays on one sheet; the mobile view shows the language code and lets long chains wrap.

---

## 3. Standalone articles, editorial workflow and print

### Standalone articles

Set `"contentType": "evergreen"` (or `"podcast-companion"`) and leave `issue` out. The build never files such a post under a volume, and the website shows only the article's own title in the masthead. Issue articles keep `"contentType": "issue-article"` (or no `contentType`) and must have an `issue`.

### Editorial workflow

`status` moves an article from idea to publication: `idea → assigned → drafting → in-review → fact-checked → approved → published`. The build still uses `draft` as its only gate, so the validator enforces that every status other than `published` has `"draft": true`, and that `published` is not a draft. An article therefore cannot go live by accident while it is still in review.

`workflow` holds the rest of the editorial record:

- `owner` (`string`): who is responsible for the article.
- `notes` (`string`): free-form editorial notes.
- `featuresRealPerson` (`boolean`): set to `true` for interviews, spotlights and any story about a real learner or teacher. When `status` is `published`, the validator requires `ledger.consentOnFile` to be `"done"`.
- `ledger` (`object`): each key is `"todo"`, `"done"` or `"na"`: `quotesVerified`, `claimsAttributed`, `consentOnFile`, `imageLicencesRecorded`, `noProtectedLyrics`, `proofread`. These mirror the verification rules in `docs/issues/MAGAZINE_ISSUE_STRUCTURE.md`. Only `consentOnFile` blocks publication in the validator; the Studio warns about the rest.

### Recipe books

`presentation: "recipe-book"` prints one recipe per page. The PDF builder emits the masthead
and the menu on the opening page, then a page per `recipe` block, so a recipe never shares a
sheet with its neighbour; on the website each recipe renders as its own two-sided block. Such
an article is not re-paginated by the flipbook (`data-recipe-book`), because a 580px flipbook
page cannot hold a recipe in two languages at reading size.

### Paper edition

- `print.pages` (`number`, optional): overrides the Studio's page estimate once a layout proof exists.
- Block `medium` (`"both"` | `"digital"` | `"print"`, optional, default `both`): `print` blocks (for example a printable crossword) are left out of the website and the read-aloud script; `digital` blocks (audio, interactive quizzes) are left out of the print preview.

The full press specification is in `docs/reference/PRINT_SPEC.md`.

---

## 4. Validation Enforcement

The validator checks required fields, allowed languages/desks/formats/block types, content type, status/draft consistency, the consent rule for real people, and block-specific structure. Run it with:

```bash
node scripts/build/validate-blog-schema.js
```
The script inspects JSON post files under `content/**/posts/` (skipping `drafts/`) and required interface keys in `js/i18n/`. It exits with code `0` if validation passes, or `1` if validation fails. Some descriptive conventions in this document (for example, tag element types and optional block properties) are not currently enforced by the validator.

### Scheduled publishing

| Field | Type | Notes |
| --- | --- | --- |
| `publishAt` | `YYYY-MM-DD` | Optional. With `draft: false`, the post is held back by the build until this date (UTC) and then goes live. Ignored on drafts. |

`.github/workflows/scheduled-release.yml` rebuilds the site daily (about 05:15 UTC) and
commits only when something real changed. `date` is the display date and is not a
publishing gate. The build prints scheduled posts as `goes live on <date>`.
