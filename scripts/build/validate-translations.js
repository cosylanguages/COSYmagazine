#!/usr/bin/env node
/**
 * Translation-family audit.
 *
 * `translationOf` links every language variant to one hub. This script checks
 * that the links form a valid family and flags variants that are too short to
 * be a real translation rather than a stub. A short hub is allowed: several
 * Top 10 / Top 100 hubs are deliberately multilingual indexes.
 */
'use strict';

const fs = require('fs');
const { listPostFiles } = require('./lib/content-paths.js');
const { countWords, visibleText } = require('./lib/reading-time.js');

const MIN_VARIANT_WORDS = 120;
const THIN_VARIANT_WORDS = 500;
const THIN_VARIANT_RATIO = 0.35;
const LARGE_SPREAD_RATIO = 3;
const SHORT_HUB_RATIO = 0.4;

function auditTranslations(posts) {
  const errors = [];
  const warnings = [];
  const notes = [];
  const bySlug = new Map();
  const families = new Map();

  for (const post of posts) {
    if (bySlug.has(post.slug)) errors.push(`duplicate slug: ${post.slug}`);
    bySlug.set(post.slug, post);
    const family = post.translationOf || post.slug;
    if (!families.has(family)) families.set(family, []);
    families.get(family).push(post);
  }

  for (const post of posts) {
    if (post.translationOf && !bySlug.has(post.translationOf)) {
      errors.push(`${post.slug}: translationOf target "${post.translationOf}" does not exist`);
    }
  }

  const report = [];
  for (const [family, members] of families) {
    const hubs = members.filter((post) => !post.translationOf);
    if (hubs.length === 0) {
      errors.push(`${family}: no hub (every member has translationOf)`);
      continue;
    }
    if (hubs.length > 1) {
      errors.push(`${family}: multiple hubs (${hubs.map((post) => post.slug).join(', ')})`);
      continue;
    }

    const hub = hubs[0];
    const variants = members.filter((post) => post !== hub);
    const words = new Map(members.map((post) => [post.slug, countWords(visibleText(post.blocks))]));
    const byLanguage = new Map();

    for (const post of members) {
      if (post.translationOf && post.translationOf !== hub.slug) {
        errors.push(`${post.slug}: translationOf must point to hub "${hub.slug}"`);
      }
      if (post.translationOf === post.slug) {
        errors.push(`${post.slug}: translationOf cannot point to itself`);
      }
      if (!byLanguage.has(post.language)) byLanguage.set(post.language, []);
      byLanguage.get(post.language).push(post);
    }

    for (const [language, group] of byLanguage) {
      if (group.length < 2) continue;
      const twin = group.length === 2 && group.includes(hub) && group.some((post) => post !== hub);
      if (!twin) {
        errors.push(`${family}: duplicate ${language} members (${group.map((post) => post.slug).join(', ')})`);
      }
    }

    const variantWords = variants.map((post) => words.get(post.slug));
    const maxVariant = variantWords.length ? Math.max(...variantWords) : 0;
    const minVariant = variantWords.length ? Math.min(...variantWords) : 0;

    for (const post of variants) {
      const count = words.get(post.slug);
      if (count < MIN_VARIANT_WORDS) {
        errors.push(`${post.slug}: ${count} visible words; likely a stub`);
      } else if (count < THIN_VARIANT_WORDS && maxVariant > 0 && count / maxVariant < THIN_VARIANT_RATIO) {
        warnings.push(`${post.slug}: ${count} words, only ${Math.round((count / maxVariant) * 100)}% of the longest sibling`);
      }
    }

    const hubWords = words.get(hub.slug);
    if (maxVariant > 0 && hubWords < maxVariant * SHORT_HUB_RATIO) {
      notes.push(`${hub.slug}: short hub (${hubWords} words vs ${maxVariant} in the longest variant)`);
    }
    if (minVariant > 0 && maxVariant / minVariant > LARGE_SPREAD_RATIO) {
      notes.push(`${family}: length spread ${maxVariant}/${minVariant} words`);
    }

    report.push({ family, hub: hub.slug, members: members.length, minVariant, maxVariant });
  }

  return { errors, warnings, notes, families: report };
}

function main() {
  const posts = listPostFiles().map((file) => ({
    ...JSON.parse(fs.readFileSync(file, 'utf8')),
    file
  }));
  const { errors, warnings, notes, families } = auditTranslations(posts);

  console.log(`🔎 Translation parity: ${families.length} families, ${posts.length} posts`);
  notes.forEach((note) => console.log(`ℹ️  ${note}`));
  warnings.forEach((warning) => console.warn(`⚠️  ${warning}`));
  errors.forEach((error) => console.error(`❌ ${error}`));

  if (errors.length) {
    console.error(`❌ ${errors.length} translation error(s)`);
    process.exitCode = 1;
  } else {
    console.log(`✅ Translation families are structurally valid (${warnings.length} warning(s))`);
  }
}

if (require.main === module) main();

module.exports = { auditTranslations };
