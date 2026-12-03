import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { validateJob } = require('../scripts/ops/studio-publish-jobs.js');

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'content-manifest.json'), 'utf8'));
const slug = 'welcome-to-cosy-blog';
const sourcePath = manifest.posts[slug];
const payload = JSON.parse(fs.readFileSync(path.join(ROOT, sourcePath), 'utf8'));

function job(overrides = {}) {
  return {
    kind: 'article_publish',
    slug,
    source_path: sourcePath,
    payload,
    ...overrides
  };
}

test('Studio publish worker validates an existing article source path', () => {
  const result = validateJob(job());
  assert.equal(result.relative, sourcePath);
  assert.ok(result.absolute.endsWith(`${slug}.json`));
});

test('Studio publish worker rejects unsafe or contradictory paths', () => {
  assert.throws(() => validateJob(job({ source_path: 'content/../.env' })), /Unsafe source path/);
  assert.throws(() => validateJob(job({ source_path: `content/website/front-page/posts/other.json` })), /filename must match/i);
  assert.throws(() => validateJob(job({ payload: { ...payload, slug: 'other' } })), /Payload slug/i);
  assert.throws(() => validateJob(job({ source_path: manifest.posts['index'] || 'content/issues/2026-08/posts/index.json' })), /reserved|Unsafe|filename|Published source/i);
});

test('Studio publish worker rejects unsupported jobs and reserved slugs', () => {
  assert.throws(() => validateJob(job({ kind: 'issue_pdf_publish' })), /Unsupported job kind/);
  assert.throws(() => validateJob(job({ slug: 'posts' })), /reserved/i);
});

test('Studio publish worker refuses to move an existing slug to a different source file', () => {
  assert.throws(
    () => validateJob(job({ source_path: 'content/website/front-page/posts/not-the-source.json' })),
    /Published source|Existing source|filename/i
  );
});

test('the article worker claims only article jobs', () => {
  const worker = fs.readFileSync(path.join(ROOT, 'scripts/ops/studio-publish-jobs.js'), 'utf8');
  assert.match(worker, /claimJob\(\['article_publish'\]\)/);
});

test('Studio publishing workflow is a serialized, contents-write build', () => {
  const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/studio-publish.yml'), 'utf8');
  assert.match(workflow, /schedule:/);
  assert.match(workflow, /cron: '\*\/5 \* \* \* \*'/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /contents: write/);
  assert.match(workflow, /group: cosy-content-write/);
  assert.match(workflow, /studio-publish-jobs\.js claim/);
  assert.match(workflow, /studio-publish-jobs\.js complete/);
  assert.match(workflow, /studio-publish-jobs\.js fail/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /git push/);
});

test('Studio publishing uses the same content-write lock as scheduled releases', () => {
  const scheduled = fs.readFileSync(path.join(ROOT, '.github/workflows/scheduled-release.yml'), 'utf8');
  assert.match(scheduled, /group: cosy-content-write/);
});
