# Vol. 2027.01 — Start Over / Recommencer / Начать заново

The first official COSYmagazine issue. This folder is the single source of truth for the
issue: the three sold editions, the 14-language word-desk articles, and the staged
drafts.

## Editions

| Edition | Language | Print order |
|---|---|---|
| English | `en` | `printOrder` on each post |
| French | `fr` | `printOrder` on each post |
| Russian | `ru` | `printOrder` on each post |

Build the sold PDFs with:

```bash
node scripts/ops/build-issue-pdf.js --volume 2027.01 --all-langs
```

## Study apparatus

`study.js` holds the per-article glossary for the printed editions: a `term` (shown in the
Words to take away box), the `match` form when the article uses an inflected spelling, and
a short `def`. Terms are citation forms: English verbs are bare infinitives and English
nouns carry no gender; French verbs print their group ending (`(-er)`, `(-ir)`, `(-re)`) or
`(!)` when irregular, and French nouns print `(m.)` or `(f.)`; Russian verbs are
infinitives and Russian nouns print `(м.)`, `(ж.)` or `(ср.)`. Keep `match` pointing at the
printed spelling so the first occurrence still gets highlighted. Keep `study.js` as a
CommonJS module, not JSON: the content validator walks every `.json` file under `content/`
and would reject this non-article file.

## Word desk: 14-language articles

Every language now has the same three word-desk pieces in this folder:

| Piece | Canonical slug pattern | Notes |
|---|---|---|
| Top 10 verbs, Part 1 | `top-10-verbs-<lang>` for the language editions; `top-10-verbs-<lang>-january-february` for French/Russian | English full guide is `top-10-verbs-en`; it prints in the English edition. |
| Top 10 verbs, Part 3 | `top-10-verbs-part-3-<lang>` | `status: in-review` until the native review is signed off. |
| Top 100 A1 | `top-100-a1-<language-name>` | English/French/Russian full guides use the `-january-february` suffix. |

The English `top-10-verbs-january-february` page is the 14-language navigation hub. Its
links point at the canonical first-issue slugs; the English PDF prints the full
`top-10-verbs-en` guide instead of the hub.

The move consolidated the missing guides that used to live in `content/issues/2026-08/`.
The five duplicated August copies (French/Russian Top 10 and English/French/Russian
Top 100) were removed; the first-issue copies are canonical.

## Drafts

`drafts/` is never read by the build.

- `drafts/top-10-verbs-{ba,br,cv,hy,ka,tt}.json` — expanded Part 1 drafts from the August
  review queue. They still contain `⚠` marks and must not be published until a native
  reviewer signs them off.
- `drafts/top-10-verbs-part-3-{hy,ka,tt}.json` — expanded Part 3 drafts.
- `drafts/august/` — the August student/teacher interviews and the long read. They are
  source material for the first issue's interviews and are kept for reference, not built.

## Credits

- Translation: **Damir Moskov**
- Review: **Edelia Faizova**, **Diana Khamzina**

The credits appear in the editor's letter and in the printed colophon of every edition.

## August material

The August issue (`content/issues/2026-08/`) was the original plan for the launch. Its
unique articles remain there as the historical August issue. Its exact duplicates
(idiom detective, life with/without, greatest quotes, if you were, science, mind matters)
were removed because the first issue carries the canonical copies. The full English
Top 10 guide and the 14-language guides were moved here because the first issue's hub
links to them.
