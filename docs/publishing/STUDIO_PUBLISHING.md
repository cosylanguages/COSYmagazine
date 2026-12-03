# Studio publishing: articles and sold issue PDFs

Studio has two publishing lanes. They share `studio_publish_jobs` and the same
founder-only RLS, but they do not share a runner or a commit.

| Lane | Button | Runner | Result |
|---|---|---|---|
| Web article | **Publish article** | `studio-publish.yml` | Writes `content/`, rebuilds, commits `main` |
| Sold issue PDF | **Build draft** → **Publish this PDF** | `studio-issue-pdf.yml` | Uploads private PDFs and updates `magazine_issues`; no site commit |

## Web article lane

- **Save draft** writes the article to `magazine_article_overrides`. It is private
  and does **not** change the website.
- **Publish article** writes a self-contained snapshot to
  `studio_publish_jobs` and queues a build. The snapshot is what gets published,
  even if the draft is edited again while the job waits.
- `.github/workflows/studio-publish.yml` checks every five minutes, or can be run
  manually. It writes the source JSON, runs `validate`, `build`, and
  `build:og:jpg`, commits source plus generated output, and pushes to `main`.
- GitHub Pages then deploys the page. The Studio shows the live URL, or the
  scheduled release date when `publishAt` is in the future.

## Sold issue PDF lane

This is the complete edition sold per language through `magazine_issues` and the
private `magazine-editions` bucket. It is **not** an article PDF.

1. Open **Issue PDF** and choose the volume and edition language (`en`, `fr`, or
   `ru`).
2. **Build draft** queues `issue_pdf_draft`.
3. `.github/workflows/studio-issue-pdf.yml` builds the edition from the
   **committed** issue content with Playwright, uploads it to:
   `drafts/issues/cosymagazine-<YYYY.MM>-<lang>-<job>.pdf`.
4. The Studio creates a one-hour signed URL and shows **Download draft PDF**.
   Download it, check every page, and only then continue.
5. **Publish this PDF** queues `issue_pdf_publish` with the exact draft path and
   its SHA-256.
6. The runner downloads that object, verifies the hash, copies those exact bytes
   to `issues/cosymagazine-<YYYY.MM>-<lang>.pdf`, and sets the matching
   `magazine_issues` row to `is_published: true`.
7. The public download button resolves the final object through
   `get-issue-download-url`; the draft prefix is never served to buyers.

A new draft for the same edition gets a new job suffix, so publishing always
promotes the file that was reviewed, not whatever was built most recently.

**Important:** the PDF builder reads the committed content. Publish the issue's
articles first, then build the PDF draft.

## One-time setup

1. Apply `supabase/schema.sql` (or `docs/reference/SUPABASE_SCHEMA.sql`) to the
   Supabase project. This creates `studio_publish_jobs`, its founder-only RLS,
   and the widened `kind` rule for the three job types. Re-running the file is
   safe and is required on a database created before issue PDF jobs existed.
2. Add repository secrets:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
3. Confirm **Settings → Actions → General → Workflow permissions** allows
   **Read and write permissions**, or lets `studio-publish.yml` request
   `contents: write`. `studio-issue-pdf.yml` only needs read access.
4. Confirm GitHub Pages is still deployed from `main`.
5. Confirm the `magazine-editions` bucket is private. Both runners refuse to use
   a public bucket.

The article workflow and the scheduled release share the `cosy-content-write`
group. The PDF workflow has its own `studio-issue-pdf` group, so it cannot run two
edition builds at once but does not block a website publish.

## Status model

```text
queued -> running -> succeeded
                  -> failed
```

Only one active job per key may exist:

- article: `slug`
- issue PDF: `issue-pdf:<YYYY.MM>:<lang>`

A failed job leaves the source tree, the previous draft, and the previous
published PDF unchanged. A failed article job does not commit; a failed PDF job
does not publish.

## Deliberate limits

- Publishing is not instant. Both runners check every five minutes and GitHub
  Actions can be delayed.
- The immediate-dispatch Edge Function can be added later without changing the
  Studio buttons or the job table.
- Changing the slug of an existing article is blocked. Open the article and keep
  its slug, or create a new slug deliberately.
- A slug already used by a published article cannot be reused by a new draft.
- A brand-new issue still needs its `ISSUE_META` / catalog setup. The article
  queue can write a new issue folder, but it cannot invent the issue's editorial
  identity. The PDF runner can register a new `magazine_issues` row, but a card
  only exists on the static catalog when the issue has generated content.
- Draft PDFs are kept under `drafts/` for later re-download. Clean old drafts in
  Supabase Storage when they are no longer needed.
- Unpublish/rollback is not exposed in the Studio. A founder can still do it with
  a normal reviewed content commit or a Supabase record update.
- The separate manual workflows in `upload-magazine-pdf.yml` remain available for
  a PDF made outside the Studio.

## Security

The browser never receives a GitHub write token. It writes jobs to Supabase as an
authenticated founder; RLS allows founders and admins. The repository token is
the normal `GITHUB_TOKEN` inside Actions, and the Supabase service role exists
only in workflow secrets.

The PDF runner validates the volume, language, source path, draft prefix, and
draft SHA-256 before touching the final object. A draft for one edition cannot be
promoted as another edition.

## Failure handling

- Article validation or build failure: the job is marked failed and nothing is
  committed.
- PDF build failure: the job is marked failed; no draft is registered.
- PDF publish failure: the job is marked failed; the final object is only written
  after the approved draft downloads and matches its hash.
- Push conflict in the article workflow: it rebases on `main` before pushing. If
  that fails, the job fails safely.
- A queued job that is never picked up stays queued; it does not half-publish.
- A succeeded article job means the commit is on `main`. Pages can take another
  minute or two to serve the page.
- A succeeded PDF job means the database row points at the approved object. If
  the public download still fails, check `magazine_issues` and the Supabase
  storage object.
