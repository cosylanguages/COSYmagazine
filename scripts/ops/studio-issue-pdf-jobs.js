#!/usr/bin/env node
/**
 * Builds or promotes a sold issue edition for the Studio.
 *
 * Draft jobs build one language edition from the committed issue content and
 * upload it under `drafts/`. Promotion jobs copy the exact approved draft to
 * `issues/` and mark the matching magazine_issues row as published.
 *
 * Usage:
 *   node scripts/ops/studio-issue-pdf-jobs.js claim
 *   node scripts/ops/studio-issue-pdf-jobs.js run --job <uuid>
 *   node scripts/ops/studio-issue-pdf-jobs.js fail --job <uuid> --error "reason"
 */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
  request,
  readArg,
  writeOutput,
  claimJob,
  completeJob,
  failJob
} = require('./lib/studio-jobs.js');
const ROOT = path.resolve(__dirname, '..', '..');
const BUCKET = process.env.SUPABASE_BUCKET || 'magazine-editions';
const KINDS = ['issue_pdf_draft', 'issue_pdf_publish'];
const SOLD_LANGS = new Set(['en', 'fr', 'ru']);
const VOLUME_RE = /(\d{4})[.\-](\d{2})/;
const DRAFT_RE = /^drafts\/issues\/cosymagazine-\d{4}\.\d{2}-(?:en|fr|ru)-[a-z0-9-]+\.pdf$/;
const FINAL_RE = /^issues\/cosymagazine-\d{4}\.\d{2}-(?:en|fr|ru)\.pdf$/;

function normalizeVolume(value) {
  const match = VOLUME_RE.exec(String(value || ''));
  if (!match) throw new Error('Volume must look like Vol. 2026.08.');
  return `${match[1]}.${match[2]}`;
}

function normalizeLanguage(value) {
  const language = String(value || '').toLowerCase();
  if (!SOLD_LANGS.has(language)) throw new Error('Edition language must be en, fr or ru.');
  return language;
}

function editionSlug(volume, language) {
  return `issue-pdf:${normalizeVolume(volume)}:${normalizeLanguage(language)}`;
}

function finalObjectPath(volume, language) {
  return `issues/cosymagazine-${normalizeVolume(volume)}-${normalizeLanguage(language)}.pdf`;
}

function draftObjectPath(volume, language, jobId) {
  const suffix = String(jobId || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  if (!suffix) throw new Error('A job id is required for the draft object path');
  return `drafts/${finalObjectPath(volume, language)}`.replace(
    /\.pdf$/,
    `-${suffix}.pdf`
  );
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function knownIssueTitle(volume) {
  try {
    const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'index.json'), 'utf8'));
    const issue = (index.issues || []).find((entry) => entry.number === `Vol. ${volume}`);
    return issue ? String(issue.title || '') : '';
  } catch {
    return '';
  }
}

/** Validate a PDF job before any storage or database write. Exported for tests. */
function validateJob(job) {
  if (!job || typeof job !== 'object') throw new Error('Job is missing');
  if (!KINDS.includes(job.kind)) throw new Error(`Unsupported PDF job kind: ${job.kind}`);
  if (!job.payload || typeof job.payload !== 'object' || Array.isArray(job.payload)) {
    throw new Error('Job payload must be an object');
  }

  const volume = normalizeVolume(job.payload.volume);
  const language = normalizeLanguage(job.payload.language);
  const slug = editionSlug(volume, language);
  const finalPath = finalObjectPath(volume, language);
  const sourcePath = String(job.source_path || '').replace(/\\/g, '/');

  if (job.slug !== slug) throw new Error(`Job slug must be ${slug}`);
  if (sourcePath !== finalPath) throw new Error(`Job source path must be ${finalPath}`);
  if (job.payload.volume !== volume || job.payload.language !== language) {
    throw new Error('Payload volume and language must be normalized');
  }

  if (job.kind === 'issue_pdf_publish') {
    const draftPath = String(job.payload.draft_path || '').replace(/\\/g, '/');
    const draftPrefix = `drafts/issues/cosymagazine-${volume}-${language}-`;
    if (!DRAFT_RE.test(draftPath) || draftPath.includes('..') || !draftPath.startsWith(draftPrefix)) {
      throw new Error(`Unsafe draft path for ${volume}/${language}: ${draftPath}`);
    }
    if (!/^[a-f0-9]{64}$/i.test(String(job.payload.sha256 || ''))) {
      throw new Error('Publish jobs need the SHA-256 of the approved draft');
    }
  }

  return {
    ...job,
    payload: { ...job.payload, volume, language }
  };
}

function storageUrl(objectPath) {
  return objectPath.split('/').map(encodeURIComponent).join('/');
}

function supabaseHeaders() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!process.env.SUPABASE_URL || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  }
  if (key.split('.').length !== 3) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY must be the JWT service_role key, not an sb_secret API key.');
  }
  return { apikey: key, Authorization: `Bearer ${key}` };
}

function baseUrl() {
  return String(process.env.SUPABASE_URL).replace(/\/+$/, '');
}

async function ensurePrivateBucket(headers) {
  const url = `${baseUrl()}/storage/v1/bucket/${encodeURIComponent(BUCKET)}`;
  const response = await fetch(url, { headers });
  const details = await response.json().catch(() => ({}));
  if (response.ok) {
    if (details.public === true) throw new Error(`Bucket "${BUCKET}" is public; refusing paid editions.`);
    return;
  }
  const missing = response.status === 404 ||
    (response.status === 400 && (details.code === 'NoSuchBucket' || details.statusCode === '404'));
  if (!missing) {
    throw new Error(`Could not inspect bucket (${response.status}): ${JSON.stringify(details).slice(0, 300)}`);
  }
  const created = await fetch(`${baseUrl()}/storage/v1/bucket`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false })
  });
  if (!created.ok) {
    throw new Error(`Could not create private bucket (${created.status}): ${(await created.text()).slice(0, 300)}`);
  }
}

async function uploadObject(headers, objectPath, buffer) {
  const response = await fetch(`${baseUrl()}/storage/v1/object/${encodeURIComponent(BUCKET)}/${storageUrl(objectPath)}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/pdf', 'x-upsert': 'true' },
    body: buffer
  });
  if (!response.ok) {
    throw new Error(`Upload failed for ${objectPath} (${response.status}): ${(await response.text()).slice(0, 300)}`);
  }
}

async function downloadObject(headers, objectPath) {
  const response = await fetch(`${baseUrl()}/storage/v1/object/${encodeURIComponent(BUCKET)}/${storageUrl(objectPath)}`, { headers });
  if (!response.ok) {
    throw new Error(`Download failed for ${objectPath} (${response.status}): ${(await response.text()).slice(0, 300)}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

function assertPdf(buffer, label) {
  if (buffer.length < 100 || buffer.subarray(0, 5).toString() !== '%PDF-') {
    throw new Error(`${label} is not a valid PDF`);
  }
}

async function publishIssueRow({ volume, language, title, storagePath }) {
  const volumeNumber = `Vol. ${volume}`;
  const query = new URLSearchParams({
    select: 'id,title',
    volume_number: `eq.${volumeNumber}`,
    language: `eq.${language}`
  });
  const existing = await request(`magazine_issues?${query}`);
  if (Array.isArray(existing) && existing.length) {
    await request(`magazine_issues?id=eq.${encodeURIComponent(existing[0].id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        title: title || existing[0].title || volumeNumber,
        pdf_storage_path: storagePath,
        is_published: true
      })
    });
    return existing[0].id;
  }

  const id = `vol-${volume.replace('.', '-')}-${language}`;
  await request('magazine_issues?on_conflict=volume_number,language', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([{
      id,
      volume_number: volumeNumber,
      language,
      title: title || knownIssueTitle(volume) || `COSYmagazine ${volume} (${language})`,
      pdf_storage_path: storagePath,
      is_published: true
    }])
  });
  return id;
}

async function runDraft(job) {
  const { buildPdf, editionLanguages } = require('./build-issue-pdf.js');
  const { volume, language, title } = job.payload;
  if (!editionLanguages(volume).includes(language)) {
    throw new Error(`No published ${language} articles for ${volume}; publish the issue articles first.`);
  }

  const outPath = path.join(ROOT, 'private-issues', `cosymagazine-${volume}-${language}.pdf`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  let built;
  try {
    built = await buildPdf(volume, language, outPath, false);
    const buffer = fs.readFileSync(outPath);
    assertPdf(buffer, `Built PDF for ${volume}/${language}`);
    const headers = supabaseHeaders();
    await ensurePrivateBucket(headers);
    const draftPath = draftObjectPath(volume, language, job.id);
    await uploadObject(headers, draftPath, buffer);
    const result = {
      draft_path: draftPath,
      sha256: sha256(buffer),
      pages: built.pages,
      bytes: built.bytes,
      volume,
      language,
      title: title || knownIssueTitle(volume),
      built_at: new Date().toISOString()
    };
    console.log(`Built draft ${draftPath} — ${built.pages} pages, ${(built.bytes / 1024).toFixed(0)} KB.`);
    return result;
  } finally {
    if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  }
}

async function runPublish(job) {
  const { volume, language, draft_path: draftPath, sha256: expectedHash } = job.payload;
  const headers = supabaseHeaders();
  await ensurePrivateBucket(headers);
  const buffer = await downloadObject(headers, draftPath);
  assertPdf(buffer, 'Approved draft');
  const actualHash = sha256(buffer);
  if (actualHash !== String(expectedHash).toLowerCase()) {
    throw new Error('The draft no longer matches the approved file; build a new draft.');
  }

  const finalPath = finalObjectPath(volume, language);
  await uploadObject(headers, finalPath, buffer);
  const issueId = await publishIssueRow({
    volume,
    language,
    title: job.payload.title,
    storagePath: finalPath
  });
  console.log(`Published ${finalPath} for ${volume}/${language} (${(buffer.length / 1024).toFixed(0)} KB).`);
  return {
    storage_path: finalPath,
    issue_id: issueId,
    sha256: actualHash,
    bytes: buffer.length,
    volume,
    language,
    published_at: new Date().toISOString()
  };
}

async function claim() {
  const job = await claimJob(KINDS);
  if (!job) {
    console.log('No queued issue PDF jobs.');
    writeOutput('job_id', '');
    return null;
  }
  try {
    const validated = validateJob(job);
    writeOutput('job_id', validated.id);
    writeOutput('kind', validated.kind);
    writeOutput('volume', validated.payload.volume);
    writeOutput('language', validated.payload.language);
    return validated;
  } catch (error) {
    await failJob(job.id, error.message);
    throw error;
  }
}

async function run() {
  const id = readArg('--job');
  const rows = await request(`studio_publish_jobs?id=eq.${encodeURIComponent(id)}&select=*`);
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Job not found');
  const job = rows[0];
  if (job.status !== 'running') throw new Error(`Job ${id} is ${job.status}, not running`);

  try {
    const validated = validateJob(job);
    const result = validated.kind === 'issue_pdf_draft'
      ? await runDraft(validated)
      : await runPublish(validated);
    await completeJob(id, { result });
    return result;
  } catch (error) {
    await failJob(id, error.message);
    throw error;
  }
}

async function main() {
  const command = process.argv[2];
  if (command === 'claim') return claim();
  if (command === 'run') return run();
  if (command === 'fail') return failJob(readArg('--job'), readArg('--error'));
  throw new Error('Usage: claim | run --job <id> | fail --job <id> --error <message>');
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Studio issue PDF job error: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  KINDS,
  normalizeVolume,
  normalizeLanguage,
  editionSlug,
  finalObjectPath,
  draftObjectPath,
  validateJob,
  sha256
};
