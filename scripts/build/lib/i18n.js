/**
 * scripts/build/lib/i18n.js
 * Interface-string lookup for the build.
 *
 * `tStrict` deliberately has no fallback: a missing key is a build error, not a
 * silent English leak onto a translated page.
 */

const fs = require('fs');
const path = require('path');

const I18N_DIR = path.join(__dirname, '..', '..', '..', 'js', 'i18n');

const translationsCache = {};
const PARTIAL_UI_LANGS = new Set(['ba', 'br', 'cv', 'de', 'es', 'hy', 'ka', 'pt', 'tt']);

function deepMerge(base, override) {
  const out = { ...base };
  for (const [key, value] of Object.entries(override)) {
    out[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? deepMerge(base[key] && typeof base[key] === 'object' ? base[key] : {}, value)
      : value;
  }
  return out;
}

function getTranslationsForLang(lang) {
  if (!translationsCache[lang]) {
    const i18nPath = path.join(I18N_DIR, `${lang}.json`);
    const english = JSON.parse(fs.readFileSync(path.join(I18N_DIR, 'en.json'), 'utf-8'));
    if (fs.existsSync(i18nPath)) {
      const own = JSON.parse(fs.readFileSync(i18nPath, 'utf-8'));
      // Article-track dictionaries may cover only the post-page chrome; keep the
      // English fallback for listing-only keys instead of failing the build.
      translationsCache[lang] = PARTIAL_UI_LANGS.has(lang) ? deepMerge(english, own) : own;
    } else {
      translationsCache[lang] = english;
    }
  }
  return translationsCache[lang];
}

function tStrict(dict, key, lang) {
  if (!key) throw new Error('[i18n] Key is required.');
  const parts = key.split('.');
  let val = dict;
  for (const part of parts) {
    if (val && typeof val === 'object' && part in val) {
      val = val[part];
    } else {
      throw new Error(`[i18n] Missing translation key "${key}" for language "${lang}". Core principle: No translation fallback.`);
    }
  }
  if (typeof val !== 'string' || !val) {
    throw new Error(`[i18n] Missing or empty translation string for key "${key}" in language "${lang}".`);
  }
  return val;
}

function hasTranslationsForLang(lang) {
  return fs.existsSync(path.join(I18N_DIR, `${lang}.json`));
}

module.exports = { getTranslationsForLang, hasTranslationsForLang, tStrict };
