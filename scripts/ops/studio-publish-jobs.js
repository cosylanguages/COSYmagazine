#!/usr/bin/env node
/**
 * Claims a Studio publication job and writes its article snapshot into the
 * repository. The workflow then runs the normal validate/build/OG steps before
 * committing, and calls `complete` or `fail` to report the result.
 *
 * Usage:
 *   node scripts/ops/studio-publish-jobs.js claim
 *   node scripts/ops/studio-publish-jobs.js complete --job <uuid> --commit <sha>
 *   node scripts/ops/studio-publish-jobs.js fail --job <uuid> --error "reason"
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const RESERVED_SLUGS = new Set(['index', 'posts', 'guides']);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SOURCE_RE = /^content\/(?:issues\/\d{4}-\d{2}|website\/[a-z0-9-]+)\/posts\/([a-z0-9-]+)\.json$/;

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value.replace(/\/+$/, '');
}

function apiConfig() {
  return {
    url: env('SUPABASE_URL'),
    key: env('SUPABASE_SERVICE_ROLE_KEY')
  };
}

async function request(pathname, options = {}) {
  const config = apiConfig();
  const response = await fetch(`${config.url}/rest/v1/${pathname}`, {
    ...options,
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (!response.ok) {
    const detail = typeof data === 'string' ? data : JSON.stringify(data);
    throw new Error(`Supabase ${response.status}: ${detail.slice(0, 500)}`);
  }
  return data;
}

function readArg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1 || !process.argv[index + 1]) throw new Error(`${name} is required`);
  return process.argv[index + 1];
}

function writeOutput(name, value) {
  if (!process.env.GITHUB_OUTPUT) return;
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'content-manifest.json'), 'utf8'));
  } catch {
    return { posts: {} };
  }
}

/** Validate a job before touching the working tree. Exported for tests. */
function validateJob(job, manifest = readManifest()) {
  if (!job || typeof job !== 'object') throw new Error('Job is missing');
  if (job.kind !== 'article_publish') throw new Error(`Unsupported job kind: ${job.kind}`);
  if (typeof job.slug !== 'string' || !SLUG_RE.test(job.slug)) {
    throw new Error('Job slug must be lowercase letters, numbers and single hyphens');
  }
  if (RESERVED_SLUGS.has(job.slug)) throw new Error(`Slug "${job.slug}" is reserved`);

  const sourcePath = String(job.source_path || '').replace(/\\/g, '/');
  const match = SOURCE_RE.exec(sourcePath);
  if (!match) throw new Error(`Unsafe source path: ${sourcePath}`);
  if (match[1] !== job.slug) throw new Error('Source filename must match the article slug');
  if (!job.payload || typeof job.payload !== 'object' || Array.isArray(job.payload)) {
    throw new Error('Job payload must be an article object');
  }
  if (job.payload.slug !== job.slug) throw new Error('Payload slug does not match the job slug');

  const expectedPath = manifest && manifest.posts ? manifest.posts[job.slug] : null;
  if (expectedPath && expectedPath.replace(/\\/g, '/') !== sourcePath) {
    throw new Error(`Published source for "${job.slug}" is ${expectedPath}, not ${sourcePath}`);
  }

  const absolute = path.resolve(ROOT, sourcePath);
  const contentRoot = path.join(ROOT, 'content') + path.sep;
  if (!absolute.startsWith(contentRoot)) throw new Error('Source path escapes content/');

  if (fs.existsSync(absolute)) {
    let existing;
    try { existing = JSON.parse(fs.readFileSync(absolute, 'utf8')); } catch (error) {
      throw new Error(`Existing source is not valid JSON: ${error.message}`);
    }
    if (existing.slug !== job.slug) {
      throw new Error(`Existing source belongs to "${existing.slug}", not "${job.slug}"`);
    }
  }

  return { absolute, relative: sourcePath };
}

async function claim() {
  const queued = await request('studio_publish_jobs?select=*&status=eq.queued&order=requested_at.asc&limit=1');
  if (!Array.isArray(queued) || queued.length === 0) {
    console.log('No queued publishing jobs.');
    writeOutput('job_id', '');
    return null;
  }

  const candidate = queued[0];
  const claimed = await request(`studio_publish_jobs?id=eq.${encodeURIComponent(candidate.id)}&status=eq.queued`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status: 'running', started_at: new Date().toISOString() })
  });
  if (!Array.isArray(claimed) || claimed.length === 0) {
    console.log('Another runner claimed the job first.');
    writeOutput('job_id', '');
    return null;
  }

  const job = claimed[0];
  try {
    const { absolute, relative } = validateJob(job);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, `${JSON.stringify(job.payload, null, 2)}\n`);
    console.log(`Prepared ${relative} for job ${job.id}.`);
    writeOutput('job_id', job.id);
    writeOutput('slug', job.slug);
    writeOutput('source_path', relative);
    return job;
  } catch (error) {
    await fail(job.id, error.message);
    throw error;
  }
}

async function complete() {
  const id = readArg('--job');
  const commit = readArg('--commit');
  const rows = await request(`studio_publish_jobs?id=eq.${encodeURIComponent(id)}&select=*`);
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Job not found');
  const job = rows[0];
  const today = new Date().toISOString().slice(0, 10);
  const scheduledFor = job.payload && job.payload.publishAt && job.payload.publishAt > today
    ? job.payload.publishAt
    : null;
  const result = { url: `/${job.slug}.html`, commit, scheduled: scheduledFor };

  await request(`studio_publish_jobs?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status: 'succeeded',
      finished_at: new Date().toISOString(),
      commit_sha: commit,
      error: null,
      result
    })
  });

  try {
    if (job.payload && job.payload.slug === job.slug) {
      const current = await request(`magazine_article_overrides?slug=eq.${encodeURIComponent(job.slug)}&select=updated_at`);
      const newer = Array.isArray(current) && current[0] &&
        new Date(current[0].updated_at) > new Date(job.requested_at);
      if (!newer) {
        await request('magazine_article_overrides?on_conflict=slug', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([{
            slug: job.slug,
            post_data: job.payload,
            updated_at: new Date().toISOString()
          }])
        });
      }
    }
  } catch (error) {
    // The page is already committed; failing to mirror the DB draft must not
    // mark a successful publication as failed.
    console.warn(`Could not sync the saved draft after publishing: ${error.message}`);
  }

  console.log(`Completed job ${id} at ${commit}.`);
}

async function fail(id, message) {
  if (!id) return;
  await request(`studio_publish_jobs?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status: 'failed',
      finished_at: new Date().toISOString(),
      error: String(message || 'Publishing failed').slice(0, 4000)
    })
  });
  console.log(`Marked job ${id} as failed.`);
}

async function main() {
  const command = process.argv[2];
  if (command === 'claim') return claim();
  if (command === 'complete') return complete();
  if (command === 'fail') return fail(readArg('--job'), readArg('--error'));
  throw new Error('Usage: claim | complete --job <id> --commit <sha> | fail --job <id> --error <message>');
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Studio publish job error: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { validateJob, RESERVED_SLUGS, SLUG_RE, SOURCE_RE };
