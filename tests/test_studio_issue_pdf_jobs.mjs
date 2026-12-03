import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const PdfJobs = require('../scripts/ops/studio-issue-pdf-jobs.js');

const hash = 'a'.repeat(64);

function draftJob(overrides = {}) {
  return {
    kind: 'issue_pdf_draft',
    slug: 'issue-pdf:2026.08:en',
    source_path: 'issues/cosymagazine-2026.08-en.pdf',
    payload: { volume: '2026.08', language: 'en', title: 'Get Ready for School' },
    ...overrides
  };
}

test('issue PDF jobs normalize editions and storage paths', () => {
  assert.equal(PdfJobs.normalizeVolume('Vol. 2026.08'), '2026.08');
  assert.equal(PdfJobs.normalizeVolume('2026-08'), '2026.08');
  assert.equal(PdfJobs.normalizeLanguage('FR'), 'fr');
  assert.equal(PdfJobs.editionSlug('Vol. 2026.08', 'en'), 'issue-pdf:2026.08:en');
  assert.equal(PdfJobs.finalObjectPath('2026.08', 'ru'), 'issues/cosymagazine-2026.08-ru.pdf');
  assert.equal(
    PdfJobs.draftObjectPath('2026.08', 'en', '1234abcd-0000-0000-0000-000000000000'),
    'drafts/issues/cosymagazine-2026.08-en-1234abcd0000.pdf'
  );
});

test('issue PDF draft jobs validate before the runner starts', () => {
  const job = PdfJobs.validateJob(draftJob());
  assert.equal(job.payload.volume, '2026.08');
  assert.equal(job.payload.language, 'en');

  assert.throws(() => PdfJobs.validateJob(draftJob({ kind: 'article_publish' })), /Unsupported PDF job kind/);
  assert.throws(() => PdfJobs.validateJob(draftJob({ source_path: 'content/evil.json' })), /source path/);
  assert.throws(() => PdfJobs.validateJob(draftJob({
    payload: { volume: '2026.08', language: 'de' }
  })), /en, fr or ru/);
  assert.throws(() => PdfJobs.validateJob(draftJob({
    payload: { volume: '2026.08', language: 'en', title: 'x' }, slug: 'wrong'
  })), /Job slug/);
});

test('issue PDF publish jobs require the exact approved draft', () => {
  const job = PdfJobs.validateJob({
    ...draftJob(),
    kind: 'issue_pdf_publish',
    payload: {
      volume: '2026.08',
      language: 'en',
      title: 'Get Ready for School',
      draft_path: 'drafts/issues/cosymagazine-2026.08-en-1234abcd0000.pdf',
      sha256: hash,
      pages: 42,
      bytes: 120000
    }
  });
  assert.equal(job.kind, 'issue_pdf_publish');

  assert.throws(() => PdfJobs.validateJob({
    ...draftJob(),
    kind: 'issue_pdf_publish',
    payload: {
      volume: '2026.08',
      language: 'en',
      draft_path: '../issues/cosymagazine-2026.08-en.pdf',
      sha256: hash
    }
  }), /Unsafe draft path/);
  assert.throws(() => PdfJobs.validateJob({
    ...draftJob(),
    kind: 'issue_pdf_publish',
    payload: {
      volume: '2026.08',
      language: 'en',
      draft_path: 'drafts/issues/cosymagazine-2026.08-fr-1234abcd0000.pdf',
      sha256: hash
    }
  }), /Unsafe draft path/);
  assert.throws(() => PdfJobs.validateJob({
    ...draftJob(),
    kind: 'issue_pdf_publish',
    payload: {
      volume: '2026.08',
      language: 'en',
      draft_path: 'drafts/issues/cosymagazine-2026.08-en-1234abcd0000.pdf'
    }
  }), /SHA-256/);
});

test('issue PDF hashing is stable', () => {
  const expected = crypto.createHash('sha256').update(Buffer.from('%PDF-1.4 test')).digest('hex');
  assert.equal(PdfJobs.sha256(Buffer.from('%PDF-1.4 test')), expected);
});

test('the issue PDF workflow is read-only and serialized', () => {
  const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/studio-issue-pdf.yml'), 'utf8');
  assert.match(workflow, /cron: '\*\/5 \* \* \* \*'/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /contents: read/);
  assert.match(workflow, /group: studio-issue-pdf/);
  assert.match(workflow, /studio-issue-pdf-jobs\.js claim/);
  assert.match(workflow, /studio-issue-pdf-jobs\.js run/);
  assert.match(workflow, /studio-issue-pdf-jobs\.js fail/);
  assert.doesNotMatch(workflow, /git push/);
});

test('Studio has a draft-first issue PDF surface', () => {
  const html = fs.readFileSync(path.join(ROOT, 'editor.html'), 'utf8');
  const editor = fs.readFileSync(path.join(ROOT, 'js/editor.js'), 'utf8');
  assert.match(html, /id="studio-pdf-build-btn"/);
  assert.match(html, /id="studio-pdf-draft-panel"/);
  assert.match(html, /id="studio-pdf-download-link"/);
  assert.match(html, /id="studio-pdf-publish-btn"/);
  assert.match(html, /Build the sold edition/);
  assert.match(editor, /queuePdfJob\('issue_pdf_draft'/);
  assert.match(editor, /queuePdfJob\('issue_pdf_publish'/);
  assert.match(editor, /createSignedUrl\(draft\.path/);
});
