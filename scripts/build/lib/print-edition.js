const { estimateReadingTime } = require('./reading-time.js');

/**
 * Select the posts that belong in one printed edition.
 *
 * A hub article and its same-language twin are one piece. Usually the hub is
 * the full article and the twin is redundant. Some hubs are short multilingual
 * indexes, though, so prefer the longer of the two rather than assuming the
 * hub is always the complete read. A translation in another language is kept
 * because its hub is not in that edition.
 */
function selectEditionPosts(posts, lang) {
  const edition = posts.filter((post) => !post.draft && post.language === lang);
  const families = new Map();

  for (const post of edition) {
    const family = post.translationOf || post.slug;
    if (!families.has(family)) families.set(family, []);
    families.get(family).push(post);
  }

  const selected = new Set();
  for (const family of families.values()) {
    const hub = family.find((post) => !post.translationOf);
    if (!hub) {
      family.forEach((post) => selected.add(post.slug));
      continue;
    }

    const candidates = family.filter((post) => post === hub || post.translationOf === hub.slug);
    const chosen = candidates.reduce((best, post) =>
      estimateReadingTime(post.blocks) > estimateReadingTime(best.blocks) ? post : best
    );
    selected.add(chosen.slug);
  }

  return edition.filter((post) => selected.has(post.slug));
}

module.exports = { selectEditionPosts };
