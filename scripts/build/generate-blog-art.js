#!/usr/bin/env node
/**
 * scripts/build/generate-blog-art.js
 * 1. Assigns sensible default artDirection metadata across posts.json and posts/*.json.
 * 2. Generates static SVG cover files in og/{slug}.svg for Open Graph and social media usage.
 *
 * Usage: node scripts/build/generate-blog-art.js
 */

const fs = require('fs');
const path = require('path');

const { listPostFiles } = require('./lib/content-paths.js');
const { normalizeArtDirection } = require('./lib/fonts.js');
const { isLive } = require('./post-visibility.js');

const BLOG_DIR = path.join(__dirname, '..', '..');
const POSTS_JSON = path.join(BLOG_DIR, 'posts.json');
const OG_DIR = path.join(BLOG_DIR, 'og');

function writeIfChanged(file, content) {
  try {
    if (fs.readFileSync(file, 'utf8') === content) return false;
  } catch {}
  fs.writeFileSync(file, content, 'utf8');
  return true;
}

const DESK_MOTIF_MAP = {
  'Front Page': 'paper-cut',
  'Words': 'riso-print',
  'Grammar Made COSY': 'window-light',
  'Say It': 'gingham-knit',
  'Culture & Quotes': 'ticket-stub',
  'Long Reads': 'doodle-border',
  'COSYevents': 'vintage-stamp',
  'The Podcast': 'tea-stain',
  'Back Issues': 'paper-cut'
};

const DEFAULT_PALETTES = {
  'Front Page': ['#1e293b', '#0d9488', '#f59e0b', '#faf7f2'],
  'Words': ['#2d3748', '#319795', '#d69e2e', '#f7fafc'],
  'Grammar Made COSY': ['#1a365d', '#3182ce', '#dd6b20', '#ebf8ff'],
  'Say It': ['#742a2a', '#e53e3e', '#d69e2e', '#fff5f5'],
  'Culture & Quotes': ['#44337a', '#805ad5', '#b794f4', '#faf5ff'],
  'Long Reads': ['#22543d', '#38a169', '#d69e2e', '#f0fff4'],
  'COSYevents': ['#702459', '#b83280', '#ed64a6', '#fff5f7'],
  'The Podcast': ['#1a202c', '#4a5568', '#a0aec0', '#f7fafc'],
  'Back Issues': ['#2c5282', '#4299e1', '#90cdf4', '#ebf8ff']
};

function determineDesk(category, tags, type) {
  if (type === 'guide') return 'Long Reads';
  if (!tags) return 'Words';
  const tagStr = tags.join(' ').toLowerCase();
  if (tagStr.includes('grammar')) return 'Grammar Made COSY';
  if (tagStr.includes('phrases') || tagStr.includes('verbs') || tagStr.includes('adjectives') || tagStr.includes('vocabulary')) return 'Words';
  if (tagStr.includes('sentenceframes') || tagStr.includes('speaking')) return 'Say It';
  if (tagStr.includes('welcome') || tagStr.includes('ecosystem')) return 'Front Page';
  return 'Words';
}

async function generateBlogArt() {
  console.log('🎨 Generating article artwork and updating post artDirection metadata...');

  if (!fs.existsSync(OG_DIR)) {
    fs.mkdirSync(OG_DIR, { recursive: true });
  }

  // Dynamic import for ES modules
  const generatorModule = await import('../../js/art/generator.js');
  const { renderCover } = generatorModule;
  const generatedOgSlugs = new Set();

  // Canonical artDirection lives in posts/*.json. Normalise it there first, then let
  // posts.json / index.json read the same values, so the feed metadata, the source and
  // the rendered OG artwork can never disagree.
  const sourceArt = new Map();
  {
    const jsonFiles = listPostFiles();
    jsonFiles.forEach(filePath => {
      const file = path.relative(BLOG_DIR, filePath);
      try {
        const postData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        const desk = postData.desk || 'Front Page';
        const motif = postData.artDirection?.motif || DESK_MOTIF_MAP[desk] || 'paper-cut';
        const palette = postData.artDirection?.palette || DEFAULT_PALETTES[desk] || DEFAULT_PALETTES['Front Page'];

        postData.artDirection = normalizeArtDirection({
          palette,
          fonts: postData.artDirection?.fonts || { display: 'Fraunces', text: 'Commissioner', accent: 'Fraunces' },
          layout: postData.artDirection?.layout || 'magazine-spread',
          motif,
          seed: postData.artDirection?.seed || postData.slug,
          coverOverride: postData.artDirection?.coverOverride || null
        });

        fs.writeFileSync(filePath, JSON.stringify(postData, null, 2), 'utf-8');
        sourceArt.set(postData.slug, postData.artDirection);

        // Only live posts get public OG art; future/draft titles stay unpublished.
        if (isLive(postData)) {
          const svgContent = renderCover(postData, { width: 1200, height: 630 });
          writeIfChanged(path.join(OG_DIR, `${postData.slug}.svg`), svgContent);
          generatedOgSlugs.add(postData.slug);
        }
      } catch (e) {
        console.error(`❌ Failed processing ${file}:`, e.message);
      }
    });
  }

  // Guides have no post source file; derive a stable artDirection from their metadata.
  function artFor(post) {
    if (sourceArt.get(post.slug)) return sourceArt.get(post.slug);
    const desk = post.type === 'guide' ? 'Long Reads' : determineDesk(post.category, post.tags, post.type);
    return {
      palette: DEFAULT_PALETTES[desk] || DEFAULT_PALETTES['Front Page'],
      fonts: { display: 'Fraunces', text: 'Commissioner', accent: 'Fraunces' },
      layout: 'standard-feed',
      motif: DESK_MOTIF_MAP[desk] || 'paper-cut',
      seed: post.slug,
      coverOverride: post.cover_image || null
    };
  }

  // 1. Update posts.json
  if (fs.existsSync(POSTS_JSON)) {
    const posts = JSON.parse(fs.readFileSync(POSTS_JSON, 'utf-8'));
    let updatedCount = 0;

    posts.forEach(post => {
      post.artDirection = artFor(post);

      // Source posts already got their OG cover rendered from the canonical post
      // object above; only guides (no source file) are rendered here.
      if (!sourceArt.has(post.slug)) {
        const svgContent = renderCover(
          {
            title: post.title,
            kicker: post.category ? post.category.toUpperCase() : 'EDITORIAL',
            desk: post.type === 'guide' ? 'Long Reads' : (post.category || 'Words'),
            slug: post.slug,
            artDirection: post.artDirection,
            issue: { number: post.issue_volume || '', title: post.issue_title || '' }
          },
          { width: 1200, height: 630 }
        );
        writeIfChanged(path.join(OG_DIR, `${post.slug}.svg`), svgContent);
        generatedOgSlugs.add(post.slug);
      }
      updatedCount++;
    });

    fs.writeFileSync(POSTS_JSON, JSON.stringify(posts, null, 2), 'utf-8');

    const INDEX_JSON = path.join(BLOG_DIR, 'index.json');
    if (fs.existsSync(INDEX_JSON)) {
      const indexObj = JSON.parse(fs.readFileSync(INDEX_JSON, 'utf-8'));
      if (indexObj && Array.isArray(indexObj.posts)) {
        const postsMap = new Map(posts.map(p => [p.slug, p.artDirection]));
        indexObj.posts.forEach(p => {
          if (postsMap.has(p.slug)) {
            p.artDirection = postsMap.get(p.slug);
          }
        });
        fs.writeFileSync(INDEX_JSON, JSON.stringify(indexObj, null, 2), 'utf-8');
      }
    }

    console.log(`✅ Updated artDirection for ${updatedCount} posts in posts.json and index.json and generated Open Graph SVG covers for live posts in og/`);
  }

  // Remove art for posts that are no longer live so future/draft titles cannot leak.
  let removed = 0;
  for (const name of fs.readdirSync(OG_DIR)) {
    if (!name.endsWith('.svg')) continue;
    const slug = name.slice(0, -4);
    if (!generatedOgSlugs.has(slug)) {
      fs.rmSync(path.join(OG_DIR, name));
      removed++;
    }
  }
  if (removed) console.log(`🧹 Removed ${removed} stale OG cover(s)`);
}

if (require.main === module) {
  generateBlogArt().catch(err => {
    console.error('Fatal error in generateBlogArt:', err);
    process.exit(1);
  });
}

module.exports = { generateBlogArt };
