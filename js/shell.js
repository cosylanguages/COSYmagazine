/**
 * COSYmagazine shell: top bar, footer, theme toggle and (on listing pages) the interface language.
 * Plain script, no dependencies. Preferences use the same localStorage keys as the other COSYlanguages sites
 * (they share the cosylanguages.github.io origin), so theme and language follow the reader around.
 */
(function () {
  'use strict';

  var HUB = 'https://cosylanguages.github.io/COSYlanguages/';
  var ECO = {
    hub: HUB,
    courses: HUB + 'courses/index.html',
    practice: 'https://cosylanguages.github.io/COSYpractice/',
    tools: 'https://cosylanguages.github.io/COSYtools/',
    games: 'https://cosylanguages.github.io/COSYgames/',
    events: 'https://cosylanguages.github.io/COSYevents/',
    quiz: HUB + 'placement-quiz.html',
    privacy: HUB + 'privacy.html'
  };
  var LANGS = {
    en: 'English', fr: 'Français', it: 'Italiano', ru: 'Русский', el: 'Ελληνικά'
  };

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  var root = document.documentElement;
  var isListing = root.getAttribute('data-ui-lang') === 'auto';

  function uiLang() {
    if (!isListing) return (root.lang || 'en').slice(0, 2);
    var s = (store('cosy_ui_lang') || store('cosy_last_language') || navigator.language || 'en').slice(0, 2).toLowerCase();
    return LANGS[s] ? s : 'en';
  }

  window.cosyUiLang = uiLang;

  /* The ecosystem stylesheet is loaded with media=print so it never blocks the
     document; switch it on as soon as the browser has it. */
  Array.prototype.forEach.call(document.querySelectorAll('link[data-async-css]'), function (link) {
    function enable() { link.media = 'all'; }
    if (link.sheet) enable();
    else link.addEventListener('load', enable, { once: true });
  });

  /* ── Translations ─────────────────────────────────────────────── */
  var dict = {};
  function flatten(o, prefix, out) {
    Object.keys(o).forEach(function (k) {
      var key = prefix ? prefix + '.' + k : k;
      if (o[k] && typeof o[k] === 'object') flatten(o[k], key, out); else out[key] = o[k];
    });
    return out;
  }
  window.t = function (key) { return dict[key] || ''; };

  // Plural-aware lookup: dictionaries may provide key.one / key.few / key.many / key.other.
  function plural(key, n) {
    var cat = 'other';
    try {
      cat = new Intl.PluralRules(uiLang()).select(n);
    } catch (e) {
      cat = n === 1 ? 'one' : 'other';
    }
    return dict[key + '.' + cat] || dict[key + '.other'] || dict[key + '.one'] || dict[key] || '';
  }

  function applyTranslations() {
    var year = String(new Date().getFullYear());
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var v = dict[el.getAttribute('data-i18n')];
      if (!v) return;
      v = v.replace(/\{year\}/g, year);
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.setAttribute('placeholder', v); else el.textContent = v;
    });
    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      var v = dict[el.getAttribute('data-i18n-title')];
      if (v) el.setAttribute('title', v);
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(function (el) {
      var v = dict[el.getAttribute('data-i18n-aria-label')];
      if (v) el.setAttribute('aria-label', v);
    });
    document.querySelectorAll('[data-i18n-content]').forEach(function (el) {
      var v = dict[el.getAttribute('data-i18n-content')];
      if (v) el.setAttribute('content', v);
    });
    document.querySelectorAll('[data-i18n-count]').forEach(function (el) {
      var n = Number(el.getAttribute('data-count'));
      if (!isFinite(n)) return;
      var word = plural(el.getAttribute('data-i18n-count'), n);
      if (word) el.textContent = n + ' ' + word;
    });
    root.lang = uiLang();
    refreshEcosystemChrome();
    syncNavHeight();
  }

  // The sticky newsstand filter and in-page anchors both need the real rendered
  // nav height. It changes with language and viewport width, so publish it as a
  // CSS variable instead of hard-coding breakpoint guesses.
  var navResizeObserver = null;
  function syncNavHeight() {
    var host = document.getElementById('cosy-nav');
    if (!host) return;
    var height = Math.round(host.getBoundingClientRect().height);
    if (height > 0) root.style.setProperty('--cosy-nav-h', height + 'px');
  }

  // The shared strip renders once with the document language. Listing pages can
  // switch language without a reload, so update its trigger label and panel copy.
  function refreshEcosystemChrome() {
    var trigger = document.querySelector('[data-ecosystem-links] [data-ecosystem-trigger]');
    if (trigger) {
      var label = trigger.querySelector('.cosy-global-link-label');
      if (label) label.textContent = dict['nav.ecosystem'] || 'Ecosystem';
    }
    if (window.COSY_EcosystemStrip && typeof window.COSY_EcosystemStrip.refresh === 'function') {
      window.COSY_EcosystemStrip.refresh();
    }
  }

  function loadDict(done) {
    var lang = uiLang();
    fetch('js/i18n/' + lang + '.json')
      .then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; })
      .then(function (d) { dict = flatten(d, '', {}); done(); });
  }

  /* ── Theme ────────────────────────────────────────────────────── */
  var MOON_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
  var SUN_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  function isDark() {
    var attr = root.getAttribute('data-theme');
    if (attr) return attr === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function setTheme(dark) {
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.body.classList.toggle('theme-dark', dark);
    store('cosy.theme', dark ? 'dark' : 'light'); store('cosy_theme', dark ? 'dark' : 'light');
    var b = document.getElementById('bn-theme');
    if (b) { b.innerHTML = dark ? SUN_ICON : MOON_ICON; b.setAttribute('aria-pressed', String(dark)); }
  }

  /* ── Top bar ──────────────────────────────────────────────────── */
  function buildNav() {
    var host = document.getElementById('cosy-nav');
    if (!host) return;
    var cur = uiLang();
    var langSelect = isListing
      ? '<span class="bn-lang-label" data-i18n="nav.interface">Interface</span><label class="visually-hidden" for="bn-lang">Interface language</label><select id="bn-lang" class="bn-select">' +
        Object.keys(LANGS).map(function (c) { return '<option value="' + c + '"' + (c === cur ? ' selected' : '') + '>' + LANGS[c] + '</option>'; }).join('') + '</select>'
      : '';

    // Check if founder role is logged in
    var isFounder = false;
    try {
      var rawUser = store('cosy_user');
      var role = store('cosy_user_role');
      if (role === 'founder' || role === 'admin' || (rawUser && (rawUser.includes('"founder"') || rawUser.includes('"admin"')))) {
        isFounder = true;
      }
    } catch (e) {}

    var studioLink = isFounder
      ? '<a href="editor.html" class="bn-studio-link" title="Founder Magazine Studio" style="font-size: 0.8rem; font-weight: 700; color: #f59e0b; margin-left: 0.5rem; text-decoration: none;">Studio</a>'
      : '';

    // The homepage is the story feed; the issues live on their own page.
    var page = (window.location.pathname.split('/').pop() || 'index.html');
    var isHome = page === '' || page === 'index.html';
    var isIssues = page === 'issues-catalog.html';
    var isPodcast = page === 'podcast.html';
    // Article pages hide the app nav and keep the shared dock; listing pages
    // put the single ecosystem trigger in the top bar instead.
    var isArticle = document.body.classList.contains('gazette-body');

    host.className = 'bn';
    host.setAttribute('aria-label', 'COSYmagazine');
    host.innerHTML =
      '<div class="bn-inner">' +
        '<a class="bn-brand" href="index.html"><img src="images/logo-60.png" srcset="images/logo-60.png 1x, images/logo-120.png 2x" alt="" width="30" height="30" decoding="async"><span>COSY<b>magazine</b></span></a>' +
        '<div class="bn-links">' +
          '<a href="index.html"' + (isHome ? ' aria-current="page"' : '') + ' data-i18n="nav.stories">Stories</a>' +
          '<a href="issues-catalog.html"' + (isIssues ? ' aria-current="page"' : '') + ' data-i18n="nav.magazine">Magazine</a>' +
          '<a href="podcast.html"' + (isPodcast ? ' aria-current="page"' : '') + ' data-i18n="nav.podcast">Podcast</a>' +
          (isArticle ? '' : '<span class="bn-eco" data-ecosystem-links></span>') +
        '</div>' +
        '<div class="bn-actions">' + langSelect + studioLink +
          '<button type="button" id="bn-theme" class="bn-icon" aria-label="Toggle dark mode" data-i18n-aria-label="nav.toggle_theme" aria-pressed="false">' + MOON_ICON + '</button>' +
        '</div>' +
      '</div>';
    var sel = document.getElementById('bn-lang');
    if (sel) sel.addEventListener('change', function () { store('cosy_ui_lang', sel.value); store('cosy_last_language', sel.value); loadDict(function () { applyTranslations(); document.dispatchEvent(new CustomEvent('cosy:langchange', { detail: sel.value })); }); });
    document.getElementById('bn-theme').addEventListener('click', function () { setTheme(!isDark()); });
    setTheme(isDark());
    syncNavHeight();
    if (!navResizeObserver && window.ResizeObserver) {
      navResizeObserver = new ResizeObserver(syncNavHeight);
      navResizeObserver.observe(host);
    }
  }

  // The ecosystem map stays out of the way until the reader reaches for the
  // publication name, matching the other COSYlanguages product sites.
  function bindEcosystemReveal() {
    var host = document.querySelector('#cosy-nav.bn');
    if (!host) return;
    var brand = host.querySelector('.bn-brand');
    var eco = host.querySelector('.bn-eco');
    if (!brand || !eco) return;
    function reveal() { host.classList.add('eco-open'); }
    brand.addEventListener('mouseenter', reveal);
    brand.addEventListener('focus', reveal);
    brand.addEventListener('click', reveal);
    host.addEventListener('mouseleave', function () {
      if (!host.contains(document.activeElement)) host.classList.remove('eco-open');
    });
    host.addEventListener('focusout', function (e) {
      if (!host.contains(e.relatedTarget)) host.classList.remove('eco-open');
    });
    document.addEventListener('click', function (e) {
      if (!host.contains(e.target)) host.classList.remove('eco-open');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') host.classList.remove('eco-open');
    });
  }

  /* ── Footer ───────────────────────────────────────────────────── */
  function buildFooter() {
    var host = document.getElementById('cosy-footer');
    if (!host) return;
    var page = (location.pathname.split('/').pop() || '');
    var isHome = page === '' || page === 'index.html';
    host.className = 'bf';
    host.innerHTML =
      '<div class="bf-inner">' +
        '<div class="bf-brand"><a class="bn-brand" href="index.html"><img src="images/logo-60.png" srcset="images/logo-60.png 1x, images/logo-120.png 2x" alt="" width="30" height="30" decoding="async"><span>COSY<b>magazine</b></span></a>' +
          '<p data-i18n="footer.tagline">Short, speaking-first reads for people learning a language: words, grammar made cosy, and a podcast.</p></div>' +
        '<nav class="bf-col" aria-labelledby="bf-explore"><h3 id="bf-explore" data-i18n="footer.explore">Explore</h3>' +
          '<a href="index.html" data-i18n="nav.stories">Stories</a><a href="issues-catalog.html" data-i18n="nav.magazine">Magazine</a><a href="podcast.html" data-i18n="nav.podcast">Podcast</a>' +
          (isHome ? '<a href="#about" data-i18n="index.about_title">About COSYmagazine</a>' : '') +
          '<a href="' + ECO.practice + '" data-i18n="button.tryFreePractice">Free practice</a><a href="' + ECO.tools + '" data-i18n="footer.reference_tools">Reference tools</a></nav>' +
        '<nav class="bf-col" aria-labelledby="bf-cosylanguages"><h3 id="bf-cosylanguages" data-i18n="footer.cosylanguages">COSYlanguages</h3>' +
          '<a href="' + ECO.courses + '" data-i18n="nav.courses">Courses</a><a href="' + ECO.quiz + '" data-i18n="nav.placement_quiz">Placement quiz</a>' +
          '<a href="' + ECO.events + '" data-i18n="nav.events">Events</a><a href="' + ECO.games + '" data-i18n="nav.games">Games</a></nav>' +
        '<nav class="bf-col" aria-labelledby="bf-contact"><h3 id="bf-contact" data-i18n="footer.contact">Contact</h3>' +
          '<a href="https://wa.me/330766784195">WhatsApp</a><a href="https://t.me/cosylanguagesproject">Telegram</a>' +
          '<a href="mailto:cosylanguages@gmail.com">cosylanguages@gmail.com</a><a href="' + ECO.privacy + '" data-i18n="footer.privacy">Privacy</a></nav>' +
      '</div>' +
      '<div class="bf-bottom" data-i18n="footer.allRightsReserved">© 2020–{year} COSYlanguages. All rights reserved.</div>';
  }

  function init() {
    buildNav(); buildFooter(); bindEcosystemReveal();
    loadDict(function () { applyTranslations(); window.__cosyI18nReady = true; document.dispatchEvent(new Event('cosy:i18nready')); });
  }
  // The nav and footer precede this script in every template. Building them now
  // lets the deferred ecosystem strip see the top-bar trigger on first render.
  if (document.getElementById('cosy-nav') && document.getElementById('cosy-footer')) init();
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* ── Quiz blocks: reveal the answer only after a choice ─────────── */
document.addEventListener('click', function (e) {
  var btn = e.target.closest && e.target.closest('[data-quiz] .quiz-option-btn');
  if (!btn) return;
  var card = btn.closest('[data-quiz]');
  if (card.getAttribute('data-done')) return;
  var ok = btn.getAttribute('data-correct') === 'true';
  btn.classList.add(ok ? 'is-right' : 'is-wrong');
  btn.querySelector('.quiz-mark').textContent = ok ? '✓' : '✗';
  if (ok) {
    card.setAttribute('data-done', '1');
    card.querySelectorAll('.quiz-option-btn').forEach(function (b) { b.disabled = true; });
    var ex = card.querySelector('.quiz-explanation'); if (ex) ex.hidden = false;
  } else { btn.disabled = true; }
});

/* ── Print buttons: delegated so article HTML stays free of inline handlers ── */
document.addEventListener('click', function (e) {
  var printBtn = e.target.closest && e.target.closest('[data-action="print"]');
  if (!printBtn) return;
  e.preventDefault();
  window.print();
});
