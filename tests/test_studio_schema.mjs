import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const editor = fs.readFileSync(path.join(ROOT, 'js/editor.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'editor.html'), 'utf8');
const sql = fs.readFileSync(path.join(ROOT, 'supabase/schema.sql'), 'utf8');

test('Studio save and publish targets exist in the schema', () => {
  for (const table of ['magazine_article_overrides', 'cms_page_overrides', 'studio_publish_jobs']) {
    assert.ok(editor.includes(`.from('${table}')`), `editor must use ${table}`);
    assert.ok(sql.includes(`create table if not exists public.${table}`), `schema must create ${table}`);
    assert.ok(sql.includes(`on public.${table}`), `schema must enable RLS/policies for ${table}`);
  }
});

test('Studio separates saving a draft from queueing website publication', () => {
  assert.ok(html.includes('Review and publish'), 'modal must name the real action');
  assert.ok(html.includes('Publishing queues a build'), 'modal must explain the queued build');
  assert.ok(html.includes('id="studio-publish-save-draft-btn"'), 'modal must keep a draft-only action');
  assert.ok(html.includes('id="studio-publish-confirm-btn"'), 'modal must have a publish action');
  assert.ok(editor.includes("from('studio_publish_jobs')"), 'editor must queue a publish job');
  assert.ok(editor.includes('function queuePublish'), 'editor must expose the publish queue');
  assert.ok(editor.includes('function resolvePublishSourcePath'), 'editor must resolve content paths');
});
