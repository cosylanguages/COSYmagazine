'use strict';

const fs = require('fs');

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

async function claimJob(kinds) {
  if (!Array.isArray(kinds) || !kinds.length) throw new Error('claimJob needs at least one kind');
  const kindFilter = kinds.length === 1 ? `eq.${kinds[0]}` : `in.(${kinds.join(',')})`;
  const query = new URLSearchParams({
    select: '*',
    status: 'eq.queued',
    kind: kindFilter,
    order: 'requested_at.asc',
    limit: '1'
  });
  const queued = await request(`studio_publish_jobs?${query}`);
  if (!Array.isArray(queued) || queued.length === 0) return null;

  const candidate = queued[0];
  const claimed = await request(`studio_publish_jobs?id=eq.${encodeURIComponent(candidate.id)}&status=eq.queued`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status: 'running', started_at: new Date().toISOString() })
  });
  if (!Array.isArray(claimed) || claimed.length === 0) return null;
  return claimed[0];
}

async function completeJob(id, { result = null, commitSha = null } = {}) {
  await request(`studio_publish_jobs?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status: 'succeeded',
      finished_at: new Date().toISOString(),
      commit_sha: commitSha,
      error: null,
      result
    })
  });
}

async function failJob(id, message) {
  if (!id) return;
  await request(`studio_publish_jobs?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status: 'failed',
      finished_at: new Date().toISOString(),
      error: String(message || 'Job failed').slice(0, 4000)
    })
  });
}

module.exports = {
  env,
  apiConfig,
  request,
  readArg,
  writeOutput,
  claimJob,
  completeJob,
  failJob
};
