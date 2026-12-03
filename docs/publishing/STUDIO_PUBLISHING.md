# Studio publishing: article queue

This is the current article-publishing path. It replaces the old "download the JSON
and commit it" step for normal Studio publication.

The sold issue PDF is **not** built by this queue yet. It remains a separate
print workflow.

## What the buttons mean

- **Save draft** writes the current article to `magazine_article_overrides`. It is
  private and does **not** change the website.
- **Publish article** writes a self-contained snapshot to
  `studio_publish_jobs` and queues a build. The snapshot is what gets published,
  even if the draft is edited again while the job waits.

## The path to the live site

1. The founder clicks **Publish article** in the Review step.
2. Studio saves the draft and inserts a `studio_publish_jobs` row.
3. `.github/workflows/studio-publish.yml` runs on its five-minute schedule, or
   manually through **Actions → Publish Studio article → Run workflow**.
4. The worker claims the oldest queued job and writes its snapshot to the
   article's source path under `content/`.
5. The workflow runs `npm run validate`, `npm run build`, and
   `npm run build:og:jpg`.
6. It commits the source and generated output and pushes to `main`.
7. GitHub Pages deploys the new page.
8. The worker marks the job succeeded and the Studio shows the live URL.

The article appears in the normal generated mirrors: the page, `posts.json`,
`index.json`, the sitemap, the issue catalog, and the OG image.

## One-time setup

1. Apply `supabase/schema.sql` (or the matching
   `docs/reference/SUPABASE_SCHEMA.sql`) to the Supabase project. This creates
   `studio_publish_jobs` and its founder-only RLS policy.
2. Add repository secrets:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
3. Confirm **Settings → Actions → General → Workflow permissions** allows
   **Read and write permissions** for workflows, or that the repository policy
   lets `studio-publish.yml` request `contents: write`.
4. Confirm GitHub Pages is still deployed from `main`.

The scheduled release workflow and the Studio workflow share the
`cosy-content-write` concurrency group, so they cannot push at the same time.

## Status model

```text
queued -> running -> succeeded
                  -> failed
```

Only one active job per slug may exist at a time. A failed job leaves the source
tree untouched; the draft remains in Supabase and the founder can retry.

## Deliberate limits in this slice

- Publishing is not instant. The scheduled runner checks every five minutes, and
  GitHub Actions can be delayed. The immediate-dispatch Edge Function can be added
  later without changing the Studio button or the job table.
- Changing the slug of an existing article is blocked. Open the article and keep
  its slug, or create a new slug deliberately.
- A slug already used by a published article cannot be reused by a new draft.
- A brand-new issue still needs its `ISSUE_META` / catalog setup. The queue can
  write a new issue folder, but it cannot invent the issue's editorial identity.
- Unpublish/rollback is not exposed in this slice. A founder can still do it with
  a normal reviewed content commit.
- The issue PDF draft/promote flow is the next publishing slice, not part of this
  queue.

## Security

The browser never receives a GitHub write token. It only writes to Supabase as an
authenticated founder; RLS allows founders and admins. The repository token is the
normal `GITHUB_TOKEN` used inside Actions, and the Supabase service role exists
only in the workflow secrets.

## Failure handling

- Validation or build failure: the workflow marks the job failed and links the
  Actions run. Nothing is committed.
- Push conflict: the workflow rebases on `main` before pushing. If that fails, the
  job fails safely.
- A queued job that is never picked up stays queued; it does not half-publish.
- A succeeded job only means the commit is on `main`. Pages can take another
  minute or two to serve the page.
