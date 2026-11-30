/**
 * Font names that the site actually ships (see css/fonts.css).
 * Legacy post sources still contain older names; resolve them here instead of
 * letting the browser fall back to a system face.
 */

const LOADED_FONTS = new Set(['Fraunces', 'Literata', 'Commissioner', 'Caveat']);

const FONT_ALIASES = new Map([
  ['dm sans', 'Commissioner'],
  ['nunito', 'Commissioner'],
  ['fraunces italic', 'Fraunces']
]);

function resolveFont(value, fallback = 'Commissioner') {
  const raw = String(value || '').trim();
  if (!raw) return fallback;
  const alias = FONT_ALIASES.get(raw.toLowerCase());
  if (alias) return alias;
  return LOADED_FONTS.has(raw) ? raw : fallback;
}

function normalizeArtDirection(artDirection) {
  if (!artDirection || typeof artDirection !== 'object') return artDirection;
  const fonts = artDirection.fonts || {};
  return {
    ...artDirection,
    fonts: {
      ...fonts,
      display: resolveFont(fonts.display, 'Fraunces'),
      text: resolveFont(fonts.text, 'Commissioner'),
      accent: resolveFont(fonts.accent, 'Fraunces')
    }
  };
}

module.exports = { FONT_ALIASES, LOADED_FONTS, normalizeArtDirection, resolveFont };
