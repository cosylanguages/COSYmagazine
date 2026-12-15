# Drafts awaiting native-speaker review

Expanded versions of the Top 10 verbs articles (and later the sentence frames) for Bashkir (ba), Breton (br),
Chuvash (cv), Armenian (hy), Georgian (ka) and Tatar (tt). They follow the structure of the fully expanded
French/Italian/Spanish articles but were written by an AI in languages where it is less reliable.

- These files are **not** built or published; the shorter articles in `content/issues/2027-01/posts/` stay live.
- The first-issue drafts live in `content/issues/2027-01/drafts/`; the August source drafts and
  the student/teacher/long-read material are in `content/issues/2027-01/drafts/august/`.
- Passages the writer was unsure of end with `⚠` — check those first.
- When a reviewer has approved a file, copy it over the matching file in `content/issues/2027-01/posts/`,
  remove any `⚠`, then run
  `python3 scripts/content/add_fulllists.py && python3 scripts/content/add_references.py && npm run build && node scripts/build/validate-blog-schema.js`.

## Status

| Language | Part 1 draft | Notes |
|---|---|---|
| Bashkir (ba) | ready for review | many ⚠ |
| Breton (br) | ready for review | very many ⚠ — low confidence, mutations need checking |
| Chuvash (cv) | ready for review | |
| Armenian (hy) | ready for review | |
| Georgian (ka) | ready for review | |
| Tatar (tt) | ready for review | |

Parts 2 and 3 are also drafted for **Armenian, Georgian and Tatar** (`top-10-verbs-part-2-*.json`, `top-10-verbs-part-3-*.json`;
⚠ counts: hy 46 / 56, ka 61 / 140, tt 138 / 132). Part 2 drafts stay in `content/issues/2026-12/drafts/`
because Part 2 belongs to the December issue; Part 3 drafts are in `content/issues/2027-01/drafts/`.
Not drafted: Parts 2 and 3 for Bashkir, Breton and Chuvash, and the
"Stop translating" sentence frames for all six languages.
The live Armenian, Georgian and Tatar Top 10 tables had their "go/can" rows shifted; row 8 ("go") was rewritten and marked ⚠.
