/**
 * Estimate reading time from the text a reader actually sees on the page.
 * The authored `readingTime` field is only a fallback; it drifts badly on long
 * list articles and on translations of different lengths.
 */

const WORDS_PER_MINUTE = 200;
const SKIP_KEYS = new Set([
  'audioUrl', 'class', 'className', 'color', 'cover', 'font', 'fonts', 'href',
  'id', 'iframeUrl', 'image', 'lang', 'language', 'layout', 'medium', 'motif',
  'palette', 'poster', 'seed', 'slug', 'src', 'style', 'type', 'url', 'variant'
]);

function decodeEntities(value) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function stripHtml(value) {
  return decodeEntities(
    String(value)
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
  );
}

function collectText(value, out) {
  if (typeof value === 'string') {
    out.push(stripHtml(value));
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry) => collectText(entry, out));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      if (SKIP_KEYS.has(key)) continue;
      collectText(entry, out);
    }
  }
}

function countWords(text) {
  return (text.match(/[\p{L}\p{N}]+/gu) || []).length;
}

function visibleText(blocks) {
  const text = [];
  (blocks || [])
    .filter((block) => block && block.medium !== 'print')
    .forEach((block) => collectText(block, text));
  return text.join(' ');
}

function estimateReadingTime(blocks, { wordsPerMinute = WORDS_PER_MINUTE, min = 1 } = {}) {
  const words = countWords(visibleText(blocks));
  return Math.max(min, Math.ceil(words / wordsPerMinute));
}

module.exports = { WORDS_PER_MINUTE, countWords, estimateReadingTime, stripHtml, visibleText };
