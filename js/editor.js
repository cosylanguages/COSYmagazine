/**
 * js/editor.js
 * Core Controller & Live Gazette Spread Preview Engine for COSYmagazine Studio.
 * Synchronized with docs/reference/SCHEMA.md, scripts/build/build-blog.js, and Supabase live updates.
 */

(function () {
  'use strict';

  const PrintSpec = typeof window !== 'undefined' && window.CosyPrintSpec
    ? window.CosyPrintSpec
    : (typeof require === 'function' ? (function () { try { return require('./print-spec.js'); } catch (e) { return null; } })() : null);
  const Blocks = typeof window !== 'undefined' && window.CosyEditorBlocks
    ? window.CosyEditorBlocks
    : (typeof require !== 'undefined' ? require('./editor-blocks.js') : {});
  const Auth = typeof window !== 'undefined' && window.CosyCMSAuth
    ? window.CosyCMSAuth
    : (typeof require !== 'undefined' ? require('./cms-auth.js') : {});
  const IssueStudio = typeof window !== 'undefined' && window.CosyIssueStudio
    ? window.CosyIssueStudio
    : (typeof require === 'function' ? require('./issue-studio.js') : null);
  const StudioCore = typeof window !== 'undefined' && window.CosyStudioCore
    ? window.CosyStudioCore
    : (typeof require === 'function' ? require('./studio-core.js') : null);

  // Supported ISO languages across COSYmagazine
  const LANGUAGES = [
    { code: 'en', name: 'English (en)', flag: '🇬🇧' },
    { code: 'fr', name: 'Français (fr)', flag: '🇫🇷' },
    { code: 'it', name: 'Italiano (it)', flag: '🇮🇹' },
    { code: 'ru', name: 'Русский (ru)', flag: '🇷🇺' },
    { code: 'el', name: 'Ελληνικά (el)', flag: '🇬🇷' },
    { code: 'es', name: 'Español (es)', flag: '🇪🇸' },
    { code: 'de', name: 'Deutsch (de)', flag: '🇩🇪' },
    { code: 'pt', name: 'Português (pt)', flag: '🇵🇹' },
    { code: 'hy', name: 'Հայերեն (hy)', flag: '🇦🇲' },
    { code: 'ka', name: 'ქართული (ka)', flag: '🇬🇪' },
    { code: 'tt', name: 'Татарча (tt)', flag: '🌐' },
    { code: 'ba', name: 'Башҡортса (ba)', flag: '🌐' },
    { code: 'br', name: 'Brezhoneg (br)', flag: '🌐' },
    { code: 'cv', name: 'Чӑвашла (cv)', flag: '🌐' }
  ];

  const DESKS = [
    'COSYtalks',
    'Grammar by COSYlanguages',
    'Words by COSYlanguages',
    'Saturday Mistakes',
    'Thursday Stories',
    'Words',
    'Grammar Made Cosy',
    'Grammar',
    'Say It',
    'Front Page',
    'Culture & Quotes',
    'Long Reads',
    'The Podcast',
    'Cosy Events',
    'Reflections',
    'Back Issues'
  ];

  const LEVELS = [
    'A0–A1',
    'A1',
    'A0–A1 / A2',
    'A1–A2',
    'A1–C1',
    'A2',
    'A2–B1',
    'A2–B2',
    'A2–C1',
    'B1',
    'B1–B2',
    'B1–C1',
    'B1–C2',
    'B2',
    'B2–C1',
    'C1',
    'C1–C2',
    'C2',
    'A0–B2',
    'A0–C2'
  ];

  const FORMATS = [
    'list',
    'essay',
    'ranking',
    'photo-essay',
    'qa',
    'quiz',
    'quote-wall'
  ];

  // Icon id (from the sprite in editor.html) for each block type
  const BLOCK_ICONS = {
    'heading': 'heading',
    'paragraph': 'pilcrow',
    'mistake-card': 'x-circle',
    'example': 'message',
    'pronunciation': 'mic',
    'table': 'table',
    'quiz': 'help',
    'culture-bite': 'bookmark',
    'pullquote': 'quote',
    'quote-wall': 'grid',
    'list-item': 'list',
    'image': 'image',
    'links': 'link'
  };

  const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  function icon(name, extraClass) {
    return `<svg class="icon${extraClass ? ' ' + extraClass : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  }

  /**
   * What the signed-in user can do. This only drives the interface: the real
   * gate for publishing is the database (row-level security), not this object.
   * Everyone can draft, import and export; founders (founder/admin/owner)
   * can also save to the content database and upload issue PDFs.
   */
  const STATUSES = ['idea', 'assigned', 'drafting', 'in-review', 'fact-checked', 'approved', 'published'];
  const STATUS_LABELS = {
    idea: 'Idea', assigned: 'Assigned', drafting: 'Drafting', 'in-review': 'In review',
    'fact-checked': 'Fact-checked', approved: 'Approved', published: 'Published'
  };
  const LEDGER_ITEMS = [
    ['quotesVerified', 'Quotes verified against the source'],
    ['claimsAttributed', 'Claims and figures attributed'],
    ['consentOnFile', 'Consent on file (real people named or quoted)'],
    ['imageLicencesRecorded', 'Image licences recorded'],
    ['noProtectedLyrics', 'No protected lyrics or book passages'],
    ['proofread', 'Proofread']
  ];
  const CONTENT_TYPES = [
    ['issue-article', 'Issue article', 'Part of a numbered magazine issue (digital and paper).'],
    ['evergreen', 'Standalone article', 'Not tied to an issue. Lives on the website.'],
    ['podcast-companion', 'Podcast companion', 'Notes and script for a podcast episode.']
  ];

  /** Highest status a user may set. Founders publish; the database still enforces it. */
  function maxStatusFor(user) {
    if (!user) return 'drafting';
    if (user.isFounder) return 'published';
    if (user.role === 'editor') return 'approved';
    if (user.role === 'contributor') return 'in-review';
    return 'drafting';
  }

  function getCapabilities(user) {
    const isFounder = !!(user && user.isFounder);
    return {
      signedIn: !!user,
      isFounder,
      draft: true,
      exportJson: true,
      importJson: true,
      publishLive: isFounder,
      uploadPdf: isFounder,
      maxStatus: maxStatusFor(user),
      editLedger: !!user
    };
  }

  /** Content type of a post, inferred for older posts that do not set one. */
  function contentTypeOf(post) {
    if (post && post.contentType) return post.contentType;
    return post && post.issue ? 'issue-article' : 'evergreen';
  }

  /**
   * Pre-publish review. Mirrors the required fields in
   * scripts/build/validate-blog-schema.js, plus editorial warnings that the
   * validator does not enforce. Returns [{ id, level: 'ok'|'warn'|'error', label, detail }].
   */
  function getReadiness(post) {
    const checks = [];
    const add = (id, level, label, detail) => checks.push({ id, level, label, detail: detail || '' });
    const filled = (v) => typeof v === 'string' && v.trim() !== '';

    if (!post) {
      add('post', 'error', 'No article is open');
      return checks;
    }

    add('title', filled(post.title) ? 'ok' : 'error', 'Title', filled(post.title) ? '' : 'Add a headline in Details.');
    add('slug',
      filled(post.slug) && SLUG_PATTERN.test(post.slug) ? 'ok' : 'error',
      'Slug',
      filled(post.slug) && SLUG_PATTERN.test(post.slug) ? '' : 'Use lowercase letters, numbers and single hyphens only.');
    add('kicker', filled(post.kicker) ? 'ok' : 'error', 'Kicker', filled(post.kicker) ? '' : 'Required. It appears above the headline.');
    add('dek', filled(post.dek) ? 'ok' : 'error', 'Dek (subheadline)', filled(post.dek) ? '' : 'Required. One or two sentences summarising the article.');

    const dateOk = filled(post.date) && /^\d{4}-\d{2}-\d{2}$/.test(post.date) && !isNaN(Date.parse(post.date));
    add('date', dateOk ? 'ok' : 'error', 'Publication date', dateOk ? '' : 'Pick a valid date.');

    if (contentTypeOf(post) === 'issue-article' || (post && post.issue)) {
      const issueOk = !!(post.issue && filled(post.issue.number) && filled(post.issue.title));
      add('issue', issueOk ? 'ok' : 'error', 'Issue number and title', issueOk ? '' : 'Both are required for an issue article. Untick "Part of a magazine" for a standalone piece.');
    }

    const blocks = Array.isArray(post.blocks) ? post.blocks : [];
    add('blocks', blocks.length > 0 ? 'ok' : 'error', 'Content', blocks.length > 0 ? `${blocks.length} block${blocks.length === 1 ? '' : 's'}` : 'Add at least one block.');

    const noAlt = blocks.filter(b => b && b.type === 'image' && !filled(b.alt)).length;
    if (noAlt > 0) {
      add('alt', 'warn', 'Image alt text', `${noAlt} image${noAlt === 1 ? ' is' : 's are'} missing alt text (accessibility).`);
    }

    const badLinks = blocks.filter(b => b && b.type === 'links' && (!filled(b.url) || !filled(b.label))).length;
    if (badLinks > 0) {
      add('links', 'warn', 'Link blocks', `${badLinks} link block${badLinks === 1 ? ' needs' : 's need'} a label and a URL.`);
    }

    if (!Array.isArray(post.tags) || post.tags.length === 0) {
      add('tags', 'warn', 'Tags', 'No tags yet. Tags power the filters on the newsstand.');
    }

    if (blocks.length > 0 && typeof post.readingTime === 'number') {
      const calc = calculateArticleStats(post).minutes;
      if (Math.abs(calc - post.readingTime) >= 3) {
        add('reading', 'warn', 'Reading time', `Set to ${post.readingTime} min, but the text suggests about ${calc} min.`);
      }
    }

    // Editorial desk: fact-check ledger and consent
    const ledger = (post.workflow && post.workflow.ledger) || {};
    if (post.workflow && post.workflow.featuresRealPerson && ledger.consentOnFile !== 'done') {
      add('consent', 'error', 'Consent on file', 'This article names or quotes a real person. Record their consent in Editorial before publishing.');
    }
    const open = LEDGER_ITEMS.filter(([k]) => k !== 'consentOnFile' && (ledger[k] || 'todo') === 'todo');
    if (open.length > 0) {
      add('ledger', 'warn', 'Fact-check ledger', `${open.length} of ${LEDGER_ITEMS.length - 1} checks still open: ${open.map(o => o[1].split(' ')[0].toLowerCase()).join(', ')}.`);
    }

    // Scheduled release
    if (post.publishAt) {
      const today = new Date().toISOString().slice(0, 10);
      if (post.draft !== false) {
        add('schedule', 'warn', 'Publish date', `The publish date ${post.publishAt} only applies once the status is Published.`);
      } else if (post.publishAt > today) {
        add('schedule', 'ok', 'Scheduled release', `Held back until ${post.publishAt}; goes live with the daily release (about 05:15 UTC).`);
      }
    }

    // Paper edition
    if (PrintSpec) {
      const est = PrintSpec.estimateArticlePages(post);
      const raster = est.rasterImages.length;
      if (raster > 0) {
        add('print-images', 'warn', 'Print images', `${raster} raster image${raster === 1 ? '' : 's'} must be at least ${est.rasterImages[0].minPixelsFrameWidth}px wide (300 dpi) to print sharply.`);
      }
    }

    return checks;
  }

  // ---- Editorial desk (status, ledger, content type) ----
  function ensureWorkflow(post) {
    post.workflow = post.workflow || {};
    post.workflow.ledger = post.workflow.ledger || {};
    return post.workflow;
  }

  /** Set the workflow status; `draft` follows it (only "published" is live). */
  function setPostStatus(value, user) {
    if (!currentPost || STATUSES.indexOf(value) === -1) return false;
    const cap = getCapabilities(user === undefined ? currentUser : user).maxStatus;
    if (STATUSES.indexOf(value) > STATUSES.indexOf(cap)) return false;
    currentPost.status = value;
    currentPost.draft = value !== 'published';
    markDirty();
    return true;
  }

  function setLedgerItem(key, value) {
    if (!currentPost || !LEDGER_ITEMS.some(i => i[0] === key) || ['todo', 'done', 'na'].indexOf(value) === -1) return false;
    ensureWorkflow(currentPost).ledger[key] = value;
    markDirty();
    return true;
  }

  function setContentType(value) {
    if (!currentPost || !CONTENT_TYPES.some(t => t[0] === value)) return false;
    currentPost.contentType = value;
    if (value === 'issue-article') {
      if (!currentPost.issue) {
        const src = activeIssue || { number: 'Vol. 2026.08', title: 'Get Ready for School' };
        currentPost.issue = { number: src.number, title: src.title };
      }
    } else if (value === 'evergreen') {
      delete currentPost.issue;
    }
    isMagazinePart = !!currentPost.issue;
    markDirty();
    return true;
  }

  function renderEditorialPanel() {
    if (typeof document === 'undefined' || !currentPost) return;
    const caps = getCapabilities(currentUser);
    const wf = currentPost.workflow || {};
    const ledger = wf.ledger || {};
    const ctSel = $('ed-content-type');
    if (ctSel) {
      ctSel.innerHTML = CONTENT_TYPES.map(([v, l]) => `<option value="${v}">${escapeHtml(l)}</option>`).join('');
      ctSel.value = contentTypeOf(currentPost);
      const hint = $('ed-content-type-hint');
      const found = CONTENT_TYPES.find(t => t[0] === ctSel.value);
      if (hint && found) hint.textContent = found[2];
    }
    const stSel = $('ed-status');
    if (stSel) {
      const maxIdx = STATUSES.indexOf(caps.maxStatus);
      stSel.innerHTML = STATUSES.map((v, i) => `<option value="${v}" ${i > maxIdx ? 'disabled' : ''}>${escapeHtml(STATUS_LABELS[v])}</option>`).join('');
      stSel.value = currentPost.status || (currentPost.draft === false ? 'published' : 'drafting');
      const hint = $('ed-status-hint');
      if (hint) hint.textContent = caps.maxStatus === 'published'
        ? 'Status is the editorial state. To put the article on the website, use Review → Publish article.'
        : `With your role you can set a status up to "${STATUS_LABELS[caps.maxStatus]}". A founder publishes.`;
    }
    const docStatus = $('studio-doc-status');
    if (docStatus) {
      const status = currentPost.status || (currentPost.draft === false ? 'published' : 'drafting');
      docStatus.textContent = STATUS_LABELS[status] || 'Drafting';
      docStatus.className = `doc-status is-${status}`;
    }
    const owner = $('ed-owner'); if (owner) owner.value = wf.owner || '';
    const notes = $('ed-notes'); if (notes) notes.value = wf.notes || '';
    const real = $('ed-real-person'); if (real) real.checked = !!wf.featuresRealPerson;
    const list = $('ed-ledger');
    if (list) {
      list.innerHTML = LEDGER_ITEMS.map(([k, label]) => `
        <div class="ledger-row">
          <label for="ed-ledger-${k}">${escapeHtml(label)}</label>
          <select class="form-control" id="ed-ledger-${k}" data-ledger="${k}">
            <option value="todo">To do</option><option value="done">Done</option><option value="na">Not applicable</option>
          </select>
        </div>`).join('');
      LEDGER_ITEMS.forEach(([k]) => { const el = $('ed-ledger-' + k); if (el) el.value = ledger[k] || 'todo'; });
      list.querySelectorAll('select[data-ledger]').forEach(el => {
        el.addEventListener('change', () => { setLedgerItem(el.getAttribute('data-ledger'), el.value); });
      });
    }
    const pub = $('ed-publish-at'); if (pub) pub.value = currentPost.publishAt || '';
    const pages = $('ed-print-pages');
    if (pages) pages.value = (currentPost.print && currentPost.print.pages) || '';
    renderPrintSummary();
  }

  function renderPrintSummary() {
    const box = $('ed-print-summary');
    if (!box || !PrintSpec || !currentPost) return;
    const e = PrintSpec.estimateArticlePages(currentPost);
    const rows = [
      ['Words on paper', String(e.words)],
      ['Estimated length', `${e.estimatedPages} page${e.estimatedPages === 1 ? '' : 's'} (${e.exact} exact)`],
      ['Used for planning', `${e.pages} page${e.pages === 1 ? '' : 's'} (${e.source === 'override' ? 'set by hand' : 'estimate'})`],
      ['Paper-only blocks', String(e.printOnlyBlocks)],
      ['Digital-only blocks', String(e.digitalOnlyBlocks)]
    ];
    box.innerHTML = rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('');
  }

  function setupEditorialListeners() {
    if (typeof document === 'undefined') return;
    const on = (id, evt, fn) => { const el = $(id); if (el) el.addEventListener(evt, () => { if (currentPost) fn(el); }); };
    on('ed-content-type', 'change', el => {
      setContentType(el.value);
      populateMetadataForm(currentPost);
      renderEditorialPanel();
      renderLivePreview();
    });
    on('ed-status', 'change', el => {
      if (!setPostStatus(el.value)) { renderEditorialPanel(); return; }
      renderEditorialPanel();
    });
    on('ed-owner', 'input', el => { ensureWorkflow(currentPost).owner = el.value; markDirty(); });
    on('ed-notes', 'input', el => { ensureWorkflow(currentPost).notes = el.value; markDirty(); });
    on('ed-real-person', 'change', el => { ensureWorkflow(currentPost).featuresRealPerson = el.checked; markDirty(); });
    on('ed-publish-at', 'change', el => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(el.value)) currentPost.publishAt = el.value; else delete currentPost.publishAt;
      markDirty();
    });
    on('ed-print-pages', 'input', el => {
      const n = parseInt(el.value, 10);
      if (n > 0) currentPost.print = Object.assign({}, currentPost.print, { pages: n });
      else if (currentPost.print) { delete currentPost.print.pages; if (!Object.keys(currentPost.print).length) delete currentPost.print; }
      markDirty();
      renderPrintSummary();
    });
  }

  // Active Post State
  let currentPost = null;
  let currentUser = null;
  let isDirty = false;
  let constructorMode = 'magazine'; // 'magazine' | 'website'
  let isMagazinePart = true;
  let activeIssue = (Blocks && Blocks.CANONICAL_ISSUES && Blocks.CANONICAL_ISSUES[0])
    ? Blocks.clone(Blocks.CANONICAL_ISSUES[0])
    : null;
  let managedIssues = (Blocks && Blocks.CANONICAL_ISSUES)
    ? Blocks.CANONICAL_ISSUES.map(iss => Blocks.clone(iss))
    : [];
  let catalogPosts = [];
  let deletedBlockBackup = null; // for undo functionality
  let activePublishJob = null;
  let publishPollTimer = null;
  let activePdfDraft = null;
  let activePdfJobId = null;
  let pdfPollTimer = null;
  let pdfRefreshSeq = 0;
  let currentSourcePath = null;
  let loadedSlug = null;
  let collapsedBlockIndices = new Set();

  // Flagship / lead articles for each canonical issue edition
  const ISSUE_FLAGSHIPS = {
    'vol-2026-08': 'in-conversation-founder-august-school',
    'vol-2026-09': 'replace-50-overused-phrases',
    'vol-2026-10': 'why-do-we-freeze-when-conversations-go-off-script',
    'vol-2026-11': 'creative-writing-in-language-learning',
    'vol-2026-12': 'the-logic-of-phrasal-verbs-everybody-scream',
    'vol-2027-02': 'top-10-verbs-part-3'
  };

  /**
   * Filter catalog posts for an issue
   */
  function getArticlesForIssue(issue, posts = catalogPosts) {
    if (!issue || !posts || !posts.length) return [];
    const num = (issue.number || '').trim().toLowerCase();
    const title = (issue.title || '').trim().toLowerCase();
    const id = (issue.id || '').trim().toLowerCase();

    return posts.filter(post => {
      const pVol = (post.issue_volume || (post.issue && post.issue.number) || '').trim().toLowerCase();
      const pTitle = (post.issue_title || (post.issue && post.issue.title) || '').trim().toLowerCase();
      if (!pVol && !pTitle) return false;

      if (num && pVol === num) return true;
      if (title && pTitle === title) return true;

      const ymMatch = num.match(/\d{4}\.\d{2}/);
      if (ymMatch && pVol.includes(ymMatch[0])) return true;

      if (id.includes('2026-12') && (pVol.includes('december') || pTitle.includes('winter grammar'))) return true;
      if (id.includes('2027-02') && (pVol.includes('february') || pTitle.includes('february grammar'))) return true;

      return false;
    });
  }

  /**
   * Initialize Studio App
   */
  async function init() {
    populateStaticSelects();
    initIssuesList();
    initCanonicalSectionsUI();
    setupModals();
    setupMenus();
    setupTabs();
    setupEditorialListeners();
    setupPreviewMedium();
    setupPreviewFocus();
    setupThemeToggle();
    setupViewSwitch();
    setupAuthListeners();
    setupEventListeners();
    setupConstructorModeListeners();
    setupIssueManagerListeners();
    setupPublishFlow();
    setupIssuePlanner();
    setupKeyboardShortcuts();
    setupUnloadWarning();
    updateAuthUI(null);

    const params = new URLSearchParams(window.location.search);
    const postSlug = params.get('slug');
    showTab(postSlug ? 'content' : (readSavedTab() || 'start'));

    await Promise.all([loadCatalogPosts(), loadContentManifest()]);

    // Check user auth
    if (Auth) {
      currentUser = await Auth.checkAuth();
      updateAuthUI(currentUser);
    }

    // Check mode from URL parameter if provided
    const modeParam = params.get('mode');
    if (modeParam === 'website') {
      setConstructorMode('website');
    } else {
      setConstructorMode('magazine');
    }

    // Load initial post from URL parameter, or active magazine issue article / preset
    if (postSlug) {
      await loadPostBySlug(postSlug);
    } else if (constructorMode === 'magazine' && activeIssue) {
      const issueArticles = getArticlesForIssue(activeIssue, catalogPosts);
      const flagshipSlug = ISSUE_FLAGSHIPS[activeIssue.id] || (issueArticles[0] && issueArticles[0].slug);
      let loaded = false;
      if (flagshipSlug) {
        loaded = await loadPostBySlug(flagshipSlug);
      }
      if (!loaded) {
        loadPreset('preset-saturday-mistakes');
      }
    } else {
      // Default to Saturday Mistakes Preset
      loadPreset('preset-saturday-mistakes');
    }
  }

  /**
   * Shared UI plumbing
   */
  function $(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function fillSelect(id, items) {
    const sel = $(id);
    if (!sel) return;
    sel.innerHTML = items.map(item => {
      const value = typeof item === 'string' ? item : item.value;
      const label = typeof item === 'string' ? item : item.label;
      return `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
    }).join('');
  }

  // Set a <select> value; if the article uses a value the list does not know,
  // keep it visible as a "custom" option instead of silently blanking the field.
  function setSelectValue(sel, value) {
    if (!sel) return;
    const val = value === undefined || value === null ? '' : String(value);
    const known = Array.from(sel.options).some(o => o.value === val);
    if (!known && val) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = `${val} (custom)`;
      opt.setAttribute('data-custom', 'true');
      sel.appendChild(opt);
    }
    sel.value = val;
  }

  function populateStaticSelects() {
    fillSelect('meta-language', LANGUAGES.map(l => ({ value: l.code, label: `${l.flag} ${l.name}` })));
    fillSelect('meta-desk', DESKS);
    fillSelect('meta-level', LEVELS);
    fillSelect('meta-format', FORMATS);
  }

  /**
   * Modals: one open/close path with Escape, backdrop click and focus return.
   */
  let modalReturnFocus = null;

  function openModal(id) {
    const modal = $(id);
    if (!modal) return;
    modalReturnFocus = document.activeElement;
    modal.hidden = false;
    const target = modal.querySelector('input:not([type="hidden"]):not([type="checkbox"]), textarea, select')
      || modal.querySelector('.btn-primary')
      || modal.querySelector('button');
    if (target) setTimeout(() => target.focus(), 0);
  }

  function closeModal(id) {
    const modal = typeof id === 'string' ? $(id) : id;
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (modal.id === 'studio-confirm-modal' && confirmResolver) {
      const resolve = confirmResolver;
      confirmResolver = null;
      resolve(false);
    }
    if (modalReturnFocus && typeof modalReturnFocus.focus === 'function' && document.contains(modalReturnFocus)) {
      modalReturnFocus.focus();
    }
    modalReturnFocus = null;
  }

  function setupModals() {
    document.querySelectorAll('.modal').forEach(modal => {
      modal.querySelectorAll('[data-close]').forEach(el => {
        el.addEventListener('click', () => closeModal(modal));
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = Array.from(document.querySelectorAll('.modal')).filter(m => !m.hidden).pop();
      if (open) {
        e.preventDefault();
        closeModal(open);
        return;
      }
      closeAllMenus();
    });

    // Keep Tab inside the open dialog
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const open = Array.from(document.querySelectorAll('.modal')).filter(m => !m.hidden).pop();
      if (!open) return;
      const focusable = Array.from(open.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
        .filter(el => !el.disabled && !el.hidden && el.type !== 'hidden' && el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });

    const okBtn = $('studio-confirm-ok-btn');
    if (okBtn) {
      okBtn.addEventListener('click', () => {
        const resolve = confirmResolver;
        confirmResolver = null;
        const modal = $('studio-confirm-modal');
        if (modal) modal.hidden = true;
        if (resolve) resolve(true);
      });
    }
  }

  let confirmResolver = null;

  function askConfirm({ title, body, confirmLabel, danger = true }) {
    return new Promise(resolve => {
      const titleEl = $('studio-confirm-title');
      const bodyEl = $('studio-confirm-body');
      const okBtn = $('studio-confirm-ok-btn');
      if (!titleEl || !bodyEl || !okBtn) {
        resolve(true);
        return;
      }
      titleEl.textContent = title;
      bodyEl.textContent = body;
      okBtn.textContent = confirmLabel || 'Continue';
      okBtn.classList.toggle('btn-danger', danger);
      okBtn.classList.toggle('btn-primary', !danger);
      confirmResolver = resolve;
      openModal('studio-confirm-modal');
      const cancel = $('studio-confirm-cancel-btn');
      if (cancel) setTimeout(() => cancel.focus(), 0);
    });
  }

  // Run an action that replaces the open article, asking first if there is unsaved work.
  async function withDiscardGuard(action, what) {
    if (isDirty) {
      const ok = await askConfirm({
        title: 'Discard unsaved changes?',
        body: `You have changes that haven't been exported or published. ${what || 'Continuing'} will replace the article you're editing.`,
        confirmLabel: 'Discard and continue'
      });
      if (!ok) return false;
    }
    await action();
    return true;
  }

  /**
   * Dropdown menus (Export, Account)
   */
  function closeAllMenus() {
    document.querySelectorAll('.menu-panel').forEach(panel => {
      if (!panel.hidden) {
        panel.hidden = true;
        const btn = document.querySelector(`[aria-controls="${panel.id}"]`);
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function setupMenus() {
    [['studio-export-menu-btn', 'studio-export-menu'], ['studio-account-btn', 'studio-account-menu']].forEach(([btnId, panelId]) => {
      const btn = $(btnId);
      const panel = $(panelId);
      if (!btn || !panel) return;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = panel.hidden;
        closeAllMenus();
        panel.hidden = !willOpen;
        btn.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) {
          const first = panel.querySelector('.menu-item');
          if (first) first.focus();
        }
      });

      panel.addEventListener('keydown', (e) => {
        const items = Array.from(panel.querySelectorAll('.menu-item'));
        const i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        if (e.key === 'Escape') { e.stopPropagation(); closeAllMenus(); btn.focus(); }
      });

      panel.addEventListener('click', () => {
        closeAllMenus();
      });
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu')) closeAllMenus();
    });
  }

  /**
   * Workbench tabs (Start / Details / Content)
   */
  const TAB_KEY = 'cosy.studio.tab';

  function readSavedTab() {
    try {
      const t = window.localStorage.getItem(TAB_KEY);
      return t === 'start' || t === 'details' || t === 'content' || t === 'editorial' ? t : null;
    } catch (e) {
      return null;
    }
  }

  function showTab(name) {
    document.querySelectorAll('.wb-tab').forEach(tab => {
      tab.setAttribute('aria-selected', String(tab.getAttribute('data-tab') === name));
      tab.tabIndex = tab.getAttribute('data-tab') === name ? 0 : -1;
    });
    document.querySelectorAll('.wb-panel').forEach(panel => {
      panel.hidden = panel.getAttribute('data-panel') !== name;
    });
    const scroller = document.querySelector('.wb-scroll');
    if (scroller) scroller.scrollTop = 0;
    try { window.localStorage.setItem(TAB_KEY, name); } catch (e) { /* storage unavailable */ }
  }

  function setupTabs() {
    const tabs = Array.from(document.querySelectorAll('.wb-tab'));
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => showTab(tab.getAttribute('data-tab')));
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (next) {
          e.preventDefault();
          showTab(next.getAttribute('data-tab'));
          next.focus();
        }
      });
    });
  }

  /**
   * Theme (shares the site's `cosy.theme` key)
   */
  function applyThemeButton() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const btn = $('studio-theme-btn');
    const use = $('studio-theme-icon');
    if (use) use.setAttribute('href', dark ? '#i-sun' : '#i-moon');
    if (btn) {
      const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
      btn.setAttribute('aria-label', label);
      btn.title = label;
    }
  }

  function setupThemeToggle() {
    const btn = $('studio-theme-btn');
    applyThemeButton();
    if (!btn) return;
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { window.localStorage.setItem('cosy.theme', next); } catch (e) { /* storage unavailable */ }
      applyThemeButton();
    });
  }

  /**
   * Edit / Preview switch on narrow screens
   */
  function setView(view) {
    document.body.setAttribute('data-view', view);
    document.querySelectorAll('[data-view-btn]').forEach(btn => {
      const active = btn.getAttribute('data-view-btn') === view;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function setupViewSwitch() {
    document.querySelectorAll('[data-view-btn]').forEach(btn => {
      btn.addEventListener('click', () => setView(btn.getAttribute('data-view-btn')));
    });
  }

  /**
   * Unsaved-changes tracking
   */
  function markDirty() {
    if (typeof document === 'undefined') return;
    isDirty = true;
    updateDirtyUI();
  }

  function markClean() {
    isDirty = false;
    updateDirtyUI();
  }

  function updateDirtyUI() {
    const badge = $('studio-dirty-badge');
    if (badge) badge.hidden = !isDirty;
  }

  function setupUnloadWarning() {
    window.addEventListener('beforeunload', (e) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    });
  }

  function updateHeaderContext() {
    if (typeof document === 'undefined' || !currentPost) return;
    const issueEl = $('studio-crumb-issue');
    const titleEl = $('studio-crumb-title');
    const pathEl = $('studio-preview-path');
    const modeEl = $('studio-preview-mode');
    const standalone = !currentPost.issue;
    if (issueEl) {
      issueEl.textContent = standalone ? 'Website' : ((currentPost.issue && currentPost.issue.number) || 'No issue');
    }
    if (titleEl) titleEl.textContent = currentPost.title || 'Untitled article';
    if (pathEl) pathEl.textContent = currentPost.slug ? `/${currentPost.slug}.html` : '';
    if (modeEl) modeEl.textContent = constructorMode === 'magazine' ? 'Magazine spread' : 'Website article';
    const countEl = $('studio-block-count');
    if (countEl) countEl.textContent = String((currentPost.blocks || []).length);
  }

  function initIssuesList() {
    const canonical = (Blocks && Blocks.CANONICAL_ISSUES) ? Blocks.CANONICAL_ISSUES : [];
    // Clone so user edits in session don't corrupt module definition
    managedIssues = canonical.map(item => Blocks.clone(item));
    activeIssue = managedIssues[0] || {
      id: 'vol-2026-08',
      number: 'Vol. 2026.08',
      title: 'Get Ready for School',
      theme: 'Foundations, Beginnings, Pedagogy & The Science of Early Acquisition',
      date: '2026-08-15',
      palette: ['#993c1d', '#faf7f2', '#1c1917', '#0f6e56']
    };
    populateIssueSelector();
    updateActiveIssueDisplay();
  }

  function populateIssueSelector() {
    const sel = document.getElementById('studio-issue-selector');
    if (!sel) return;
    sel.innerHTML = managedIssues.map(iss => `
      <option value="${escapeHtml(iss.id)}" ${activeIssue && activeIssue.id === iss.id ? 'selected' : ''}>
        ${escapeHtml(iss.number)} — ${escapeHtml(iss.title)}
      </option>
    `).join('');
  }

  function updateActiveIssueDisplay() {
    const volBadge = document.getElementById('active-issue-vol-badge');
    const titleHeading = document.getElementById('active-issue-title-heading');
    const themeText = document.getElementById('active-issue-theme-text');
    if (volBadge && activeIssue) volBadge.textContent = activeIssue.number;
    if (titleHeading && activeIssue) titleHeading.textContent = activeIssue.title;
    if (themeText && activeIssue) themeText.textContent = activeIssue.theme || '';
    renderIssueArticlesRoster();
  }

  function renderIssueArticlesRoster() {
    if (typeof document === 'undefined') return;
    const container = document.getElementById('studio-issue-articles-box');
    const sel = document.getElementById('studio-issue-article-selector');
    const countBadge = document.getElementById('studio-issue-articles-count');
    if (!sel && !container) return;

    if (!activeIssue) {
      if (container) container.hidden = true;
      return;
    }

    const articles = getArticlesForIssue(activeIssue, catalogPosts);
    if (countBadge) {
      countBadge.textContent = `${articles.length} article${articles.length === 1 ? '' : 's'}`;
    }

    if (sel) {
      if (articles.length === 0) {
        sel.innerHTML = '<option value="">No published articles in this issue yet</option>';
        sel.disabled = true;
      } else {
        sel.disabled = false;
        const currentSlug = currentPost ? currentPost.slug : '';
        sel.innerHTML = `<option value="">Select an article from this issue (${articles.length})…</option>` +
          articles.map(a => `
            <option value="${escapeHtml(a.slug)}" ${currentSlug === a.slug ? 'selected' : ''}>
              ${escapeHtml(a.title)} (${escapeHtml(a.slug)})
            </option>
          `).join('');
      }
    }

    if (container) {
      container.hidden = false;
    }
  }

  function initCanonicalSectionsUI() {
    const sel = document.getElementById('studio-section-selector');
    const hint = document.getElementById('studio-section-desc-hint');
    if (!sel) return;

    const sections = (Blocks && Blocks.CANONICAL_SECTIONS) ? Blocks.CANONICAL_SECTIONS : [];
    sel.innerHTML = sections.map(s => `
      <option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} [${escapeHtml(s.desk)}]</option>
    `).join('');

    const updateHint = () => {
      const selected = sections.find(s => s.id === sel.value);
      if (hint && selected) {
        hint.textContent = `${selected.description} (Kicker: ${selected.kicker} • Format: ${selected.format})`;
      }
    };

    sel.addEventListener('change', updateHint);
    updateHint();
  }

  /**
   * Load public posts.json index to populate "Open Existing Post" dropdown
   */
  // slug -> repo path of the source JSON, so the studio can open posts whose
  // sources live under content/ rather than a flat posts/ directory.
  let contentManifest = null;

  async function loadContentManifest() {
    try {
      const res = await fetch('content-manifest.json');
      if (res.ok) contentManifest = await res.json();
    } catch (e) {
      console.warn('[Studio] Could not load content-manifest.json:', e);
    }
  }

  function postSourceUrl(slug) {
    const rel = contentManifest?.posts?.[slug];
    // editor.html sits at the repo root, so the manifest's repo-relative path resolves as-is.
    return rel || `posts/${encodeURIComponent(slug)}.json`;
  }

  function folderSlug(value) {
    return String(value || 'front-page')
      .toLowerCase()
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'front-page';
  }

  /** Repo path the publish worker should write. Existing posts keep their source path. */
  function resolvePublishSourcePath(post) {
    if (currentSourcePath) {
      if (post.slug !== loadedSlug) {
        throw new Error('Changing the slug of an existing article is not supported by Studio publishing yet.');
      }
      return currentSourcePath;
    }
    const existing = contentManifest?.posts?.[post.slug];
    if (existing) return existing;
    const issue = /(\d{4})\.(\d{2})/.exec(String(post.issue?.number || ''));
    if (issue) return `content/issues/${issue[1]}-${issue[2]}/posts/${post.slug}.json`;
    return `content/website/${folderSlug(post.desk)}/posts/${post.slug}.json`;
  }

  function publishSnapshot(post) {
    const snapshot = Blocks.clone(post);
    snapshot.status = 'published';
    snapshot.draft = false;
    return snapshot;
  }

  async function loadCatalogPosts() {
    try {
      const res = await fetch('posts.json');
      if (res.ok) {
        catalogPosts = await res.json();
        populatePostSelector(catalogPosts);
        renderIssueArticlesRoster();
      }
    } catch (e) {
      console.warn('[Studio] Could not load posts.json catalog:', e);
    }
  }

  function populatePostSelector(posts) {
    const sel = document.getElementById('studio-load-selector');
    if (!sel) return;

    const filterEl = $('studio-load-filter');
    const query = filterEl ? filterEl.value.trim().toLowerCase() : '';
    const shown = query
      ? posts.filter(p => `${p.title || ''} ${p.slug || ''}`.toLowerCase().includes(query))
      : posts;

    sel.innerHTML = `<option value="">${shown.length ? 'Choose an article…' : 'No articles match'}</option>` +
      shown.map(p => `<option value="${escapeHtml(p.slug)}">${escapeHtml(p.title)} (${escapeHtml(p.slug)})</option>`).join('');

    const countEl = $('studio-load-count');
    if (countEl) {
      countEl.textContent = query
        ? `${shown.length} of ${posts.length} articles`
        : `${posts.length} published articles`;
    }
  }

  async function loadPostBySlug(slug) {
    setStatus(`Loading article "${slug}"...`, 'info');
    try {
      const res = await fetch(postSourceUrl(slug));
      if (!res.ok) throw new Error(`Could not find source for ${slug}`);
      const postData = await res.json();
      setCurrentPost(postData, contentManifest?.posts?.[slug] || postSourceUrl(slug));
      setStatus(`Loaded "${postData.title}"`, 'success');
      return true;
    } catch (err) {
      console.error('[Studio] Error loading post:', err);
      setStatus(`Failed to load article: ${err.message}`, 'error');
      return false;
    }
  }

  function loadPreset(presetId) {
    const preset = Blocks.ARTICLE_PRESETS.find(p => p.id === presetId) || Blocks.ARTICLE_PRESETS[0];
    const postData = preset.create({
      language: (currentPost && currentPost.language) || 'en',
      date: new Date().toISOString().slice(0, 10)
    });

    // If template is website-only (e.g. Saturday Mistakes or Thursday Stories), switch to Website mode and decouple issue
    if (preset.id === 'preset-saturday-mistakes' || preset.id === 'preset-thursday-stories') {
      delete postData.issue;
      postData.contentType = 'evergreen';
      setConstructorMode('website');
      setMagazinePart(false);
    }

    setCurrentPost(postData);
    setStatus(`Initialized template: ${preset.name}`, 'info');
  }

  function setCurrentPost(postData, sourcePath) {
    currentPost = Blocks.clone(postData);
    currentSourcePath = sourcePath || null;
    loadedSlug = currentPost.slug || null;
    collapsedBlockIndices.clear();
    populateMetadataForm(currentPost);
    renderBlockList();
    renderLivePreview();
    renderIssueArticlesRoster();
    markClean();
  }

  /**
   * Setup Auth UI & Event Listeners
   */
  function setupAuthListeners() {
    if (!Auth) return;
    Auth.onAuthStateChanged(user => {
      currentUser = user;
      updateAuthUI(user);
    });

    const loginBtn = document.getElementById('studio-login-btn');
    if (loginBtn) {
      loginBtn.addEventListener('click', () => {
        openModal('studio-auth-modal');
      });
    }

    const logoutBtn = document.getElementById('studio-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        await Auth.signOut();
        setStatus('Signed out of the Studio.', 'info');
      });
    }

    const modalForm = document.getElementById('studio-login-form');
    if (modalForm) {
      modalForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('studio-auth-email').value;
        const pass = document.getElementById('studio-auth-password').value;
        const errEl = document.getElementById('studio-auth-error');
        const submit = document.getElementById('studio-login-submit-btn');
        errEl.textContent = '';
        if (submit) submit.disabled = true;

        try {
          const user = await Auth.signIn(email, pass);
          modalForm.reset();
          closeModal('studio-auth-modal');
          setStatus(
            user && user.isFounder
              ? 'Signed in as founder. Saving to the database is unlocked.'
              : 'Signed in. You can draft, import and export; saving to the database needs a founder account.',
            'success'
          );
        } catch (err) {
          errEl.textContent = err.message || 'Sign-in failed. Check your email and password.';
        } finally {
          if (submit) submit.disabled = false;
        }
      });
    }
  }

  function updateAuthUI(user) {
    const badge = document.getElementById('studio-founder-badge');
    const loginBtn = document.getElementById('studio-login-btn');
    const account = document.getElementById('studio-account');
    const saveLiveBtn = document.getElementById('studio-save-live-btn');
    const uploadPdfBtn = document.getElementById('studio-upload-pdf-btn');
    const caps = getCapabilities(user);

    if (loginBtn) loginBtn.hidden = caps.signedIn;
    if (account) account.hidden = !caps.signedIn;

    if (caps.signedIn) {
      const email = user.email || '';
      const initial = $('studio-account-initial');
      const emailEl = $('studio-account-email');
      const capsEl = $('studio-account-caps');
      if (initial) initial.textContent = (email || user.role || '?').trim().charAt(0) || '?';
      if (emailEl) emailEl.textContent = email || 'Signed in';
      if (badge) {
        badge.textContent = caps.isFounder ? 'Founder' : (user.role || 'Member');
        badge.className = `role-chip ${caps.isFounder ? 'role-founder' : 'role-member'}`;
      }
      if (capsEl) {
        capsEl.textContent = caps.isFounder
          ? 'You can edit, save drafts, queue website publishing and upload issue PDFs.'
          : 'You can edit, import and export articles. Draft saving, website publishing and PDF upload need a founder account.';
      }
    }

    const lock = (btn, allowed, allowedTitle, lockedTitle) => {
      if (!btn) return;
      btn.setAttribute('aria-disabled', String(!allowed));
      btn.title = allowed ? allowedTitle : lockedTitle;
    };
    lock(saveLiveBtn, caps.publishLive,
      'Review and publish this article to the website',
      caps.signedIn ? 'Publishing needs a founder account' : 'Sign in with a founder account to publish');
    lock(uploadPdfBtn, caps.uploadPdf,
      'Upload the issue PDF to private storage',
      caps.signedIn ? 'Uploading PDFs needs a founder account' : 'Sign in with a founder account to upload PDFs');
  }

  /**
   * Form & Workbench Interactions
   */
  function setupEventListeners() {
    // Preset buttons
    document.querySelectorAll('.preset-card[data-preset]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const done = await withDiscardGuard(() => loadPreset(btn.getAttribute('data-preset')), 'Starting from a template');
        if (done) showTab('content');
      });
    });

    // Existing post selector (+ filter)
    const postSel = document.getElementById('studio-load-selector');
    if (postSel) {
      postSel.addEventListener('change', async () => {
        const slug = postSel.value;
        if (!slug) return;
        const done = await withDiscardGuard(() => loadPostBySlug(slug), 'Opening another article');
        postSel.value = '';
        if (done) showTab('content');
      });
    }
    const loadFilter = $('studio-load-filter');
    if (loadFilter) {
      loadFilter.addEventListener('input', () => populatePostSelector(catalogPosts));
    }

    // Quick-Add Image Block Button
    const quickAddImageBtn = document.getElementById('studio-quick-add-image-btn');
    if (quickAddImageBtn) {
      quickAddImageBtn.addEventListener('click', () => {
        addBlock('image');
      });
    }

    // Quick-Add Link Block Button
    const quickAddLinkBtn = document.getElementById('studio-quick-add-link-btn');
    if (quickAddLinkBtn) {
      quickAddLinkBtn.addEventListener('click', () => {
        addBlock('links');
      });
    }

    // Modular Elements Inserter Buttons
    document.querySelectorAll('.studio-modular-insert-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const presetId = btn.getAttribute('data-preset');
        insertModularElement(presetId);
      });
    });

    // Collapse All Blocks Button
    const collapseAllBtn = document.getElementById('studio-collapse-all-btn');
    if (collapseAllBtn) {
      collapseAllBtn.addEventListener('click', () => {
        if (!currentPost || !currentPost.blocks) return;
        currentPost.blocks.forEach((_, idx) => collapsedBlockIndices.add(idx));
        renderBlockList();
      });
    }

    // Expand All Blocks Button
    const expandAllBtn = document.getElementById('studio-expand-all-btn');
    if (expandAllBtn) {
      expandAllBtn.addEventListener('click', () => {
        collapsedBlockIndices.clear();
        renderBlockList();
      });
    }

    // Undo Banner Action
    const undoBtn = document.getElementById('studio-undo-btn');
    if (undoBtn) {
      undoBtn.addEventListener('click', undoDeleteBlock);
    }

    // Add Block Palette Drawer Toggle
    const addBlockBtn = document.getElementById('studio-add-block-btn');
    const blockPalette = document.getElementById('studio-block-palette');
    const paletteCloseBtn = document.getElementById('studio-palette-close-btn');

    const setPaletteOpen = (open) => {
      if (!blockPalette) return;
      blockPalette.classList.toggle('is-open', open);
      if (addBlockBtn) addBlockBtn.setAttribute('aria-expanded', String(open));
    };

    if (addBlockBtn && blockPalette) {
      addBlockBtn.addEventListener('click', () => {
        setPaletteOpen(!blockPalette.classList.contains('is-open'));
      });
    }

    if (paletteCloseBtn && blockPalette) {
      paletteCloseBtn.addEventListener('click', () => setPaletteOpen(false));
    }

    // Populate Block Palette Buttons
    const paletteGrid = document.getElementById('studio-palette-grid');
    if (paletteGrid) {
      paletteGrid.innerHTML = Blocks.BLOCK_DEFINITIONS.map(def => `
        <button type="button" class="palette-card" data-block-type="${escapeHtml(def.type)}">
          <span class="palette-card-icon">${icon(BLOCK_ICONS[def.type] || 'layers')}</span>
          <span class="palette-card-label">${escapeHtml(def.label)}</span>
          <span class="palette-card-desc">${escapeHtml(def.description)}</span>
        </button>
      `).join('');

      paletteGrid.querySelectorAll('[data-block-type]').forEach(btn => {
        btn.addEventListener('click', () => {
          addBlock(btn.getAttribute('data-block-type'));
          setPaletteOpen(false);
        });
      });
    }

    // Download JSON Button
    const downloadBtn = document.getElementById('studio-download-json-btn');
    if (downloadBtn) {
      downloadBtn.addEventListener('click', downloadCanonicalJson);
    }

    // Copy JSON Button
    const copyBtn = document.getElementById('studio-copy-json-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', copyCanonicalJson);
    }

    // Save to DB: open the review dialog (founders only)
    const saveLiveBtn = document.getElementById('studio-save-live-btn');
    if (saveLiveBtn) {
      saveLiveBtn.addEventListener('click', requestPublish);
    }

    // Issue PDF Modal & Form
    setupPdfUploadModal();
    setupIssuePdfWorkflow();

    // Import JSON File
    const importInput = document.getElementById('studio-file-import');
    const importBtn = $('studio-import-btn');
    if (importBtn && importInput) {
      importBtn.addEventListener('click', () => importInput.click());
    }
    if (importInput) {
      importInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const done = await withDiscardGuard(() => handleFileImport(file), 'Importing a file');
        importInput.value = '';
        if (done) showTab('content');
      });
    }

    // Metadata form bindings
    bindMetadataInputs();
  }

  function bindMetadataInputs() {
    const bind = (id, key, transform) => {
      const el = document.getElementById(id);
      if (!el) return;
      // Selects fire "change"; text fields fire "input"
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        if (!currentPost) return;
        currentPost[key] = transform ? transform(el.value) : el.value;
        markDirty();
        if (key === 'slug') updateSlugHint();
        renderLivePreview();
      });
    };

    bind('meta-title', 'title');
    bind('meta-slug', 'slug');
    bind('meta-kicker', 'kicker');
    bind('meta-dek', 'dek');
    bind('meta-desk', 'desk');
    bind('meta-format', 'format');
    bind('meta-level', 'level');
    bind('meta-date', 'date');
    bind('meta-language', 'language');
    bind('meta-reading-time', 'readingTime', v => parseInt(v, 10) || 5);
    bind('meta-tags', 'tags', v => v.split(',').map(s => s.trim()).filter(Boolean));

    // Nested issue metadata
    const issueNumEl = document.getElementById('meta-issue-number');
    if (issueNumEl) {
      issueNumEl.addEventListener('input', () => {
        if (!currentPost) return;
        currentPost.issue = currentPost.issue || {};
        currentPost.issue.number = issueNumEl.value;
        markDirty();
        renderLivePreview();
      });
    }

    const issueTitleEl = document.getElementById('meta-issue-title');
    if (issueTitleEl) {
      issueTitleEl.addEventListener('input', () => {
        if (!currentPost) return;
        currentPost.issue = currentPost.issue || {};
        currentPost.issue.title = issueTitleEl.value;
        markDirty();
        renderLivePreview();
      });
    }

    // Podcast episode
    const epNumEl = document.getElementById('meta-podcast-ep');
    if (epNumEl) {
      epNumEl.addEventListener('input', () => {
        if (!currentPost) return;
        currentPost.podcast = currentPost.podcast || {};
        currentPost.podcast.episode = parseInt(epNumEl.value, 10) || 1;
        markDirty();
        renderLivePreview();
      });
    }
  }

  function updateSlugHint() {
    const input = $('meta-slug');
    const hint = $('meta-slug-hint');
    if (!input || !hint) return;
    const value = input.value;
    const valid = value === '' || SLUG_PATTERN.test(value);
    input.classList.toggle('is-invalid', !valid);
    input.setAttribute('aria-invalid', String(!valid));
    hint.classList.toggle('is-error', !valid);
    hint.textContent = valid
      ? 'Lowercase letters, numbers and hyphens. Also the JSON file name.'
      : 'Use lowercase letters, numbers and single hyphens only (no spaces or capitals).';
  }

  function setupKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      // Ctrl+S / Cmd+S: founders review & save, everyone else downloads the JSON
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (getCapabilities(currentUser).publishLive) {
          requestPublish();
        } else {
          downloadCanonicalJson();
        }
      }

      // Ctrl+Z / Cmd+Z: Undo block deletion if applicable
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && deletedBlockBackup) {
        // Only trigger if not typing inside an active input/textarea
        const tag = document.activeElement && document.activeElement.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          undoDeleteBlock();
        }
      }
    });
  }

  function populateMetadataForm(post) {
    if (typeof document === 'undefined') return;
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val !== undefined && val !== null ? val : '';
    };

    const setSelect = (id, val) => setSelectValue(document.getElementById(id), val);

    set('meta-title', post.title || '');
    set('meta-slug', post.slug || '');
    set('meta-kicker', post.kicker || '');
    set('meta-dek', post.dek || '');
    setSelect('meta-desk', post.desk || 'Words');
    setSelect('meta-format', post.format || 'essay');
    setSelect('meta-level', post.level || 'A1–A2');
    set('meta-date', post.date || new Date().toISOString().slice(0, 10));
    setSelect('meta-language', post.language || 'en');
    set('meta-reading-time', post.readingTime || 5);
    set('meta-tags', (post.tags || []).join(', '));
    set('meta-issue-number', (post.issue && post.issue.number) || '');
    set('meta-issue-title', (post.issue && post.issue.title) || '');
    set('meta-podcast-ep', (post.podcast && post.podcast.episode) || 1);

    // Synchronize magazine part checkbox in Website Mode
    const magCheck = document.getElementById('studio-is-magazine-part-check');
    if (magCheck) {
      const isStandalone = !post.issue || post.contentType === 'evergreen' || [
        'Website / Standalone', 'Podcast Special', 'Standalone'
      ].includes(post.issue.number);
      isMagazinePart = !isStandalone;
      magCheck.checked = isMagazinePart;
      updateMagazinePartUI(isMagazinePart);
    }

    updateSlugHint();
    renderEditorialPanel();
  }

  function setupConstructorModeListeners() {
    const magBtn = document.getElementById('studio-mode-magazine-btn');
    const webBtn = document.getElementById('studio-mode-website-btn');

    if (magBtn) {
      magBtn.addEventListener('click', () => setConstructorMode('magazine'));
    }
    if (webBtn) {
      webBtn.addEventListener('click', () => setConstructorMode('website'));
    }

    // Website Mode Checkbox: Part of a Magazine
    const magCheck = document.getElementById('studio-is-magazine-part-check');
    if (magCheck) {
      magCheck.addEventListener('change', () => {
        setMagazinePart(magCheck.checked);
      });
    }

    // Section Selector Apply button
    const applySecBtn = document.getElementById('studio-apply-section-btn');
    if (applySecBtn) {
      applySecBtn.addEventListener('click', async () => {
        const sel = document.getElementById('studio-section-selector');
        if (!sel || !sel.value) return;
        const done = await withDiscardGuard(() => applyCanonicalSection(sel.value), 'Building a section');
        if (done) showTab('content');
      });
    }
  }

  function setConstructorMode(mode) {
    constructorMode = mode === 'website' ? 'website' : 'magazine';

    if (typeof document !== 'undefined') {
      const magBtn = document.getElementById('studio-mode-magazine-btn');
      const webBtn = document.getElementById('studio-mode-website-btn');
      const magPanel = document.getElementById('workbench-issue-mode-panel');
      const webPanel = document.getElementById('workbench-website-mode-panel');

      if (magBtn) {
        magBtn.classList.toggle('is-active', constructorMode === 'magazine');
        magBtn.setAttribute('aria-pressed', String(constructorMode === 'magazine'));
      }
      if (webBtn) {
        webBtn.classList.toggle('is-active', constructorMode === 'website');
        webBtn.setAttribute('aria-pressed', String(constructorMode === 'website'));
      }

      if (magPanel) magPanel.hidden = constructorMode !== 'magazine';
      if (webPanel) webPanel.hidden = constructorMode !== 'website';

      if (constructorMode === 'website') {
        const magCheck = document.getElementById('studio-is-magazine-part-check');
        if (magCheck) {
          updateMagazinePartUI(magCheck.checked);
        }
      }
    }

    if (constructorMode === 'magazine') {
      // In Magazine mode, ensure post has active issue
      if (activeIssue && currentPost) {
        currentPost.issue = currentPost.issue || {};
        const changed = currentPost.issue.number !== activeIssue.number || currentPost.issue.title !== activeIssue.title;
        currentPost.issue.number = activeIssue.number;
        currentPost.issue.title = activeIssue.title;
        populateMetadataForm(currentPost);
        if (changed) markDirty();
      }
    }

    renderLivePreview();
    setStatus(`Switched to ${constructorMode === 'magazine' ? 'magazine issue' : 'website article'} mode`, 'info');
  }

  function setMagazinePart(checked) {
    isMagazinePart = checked;
    updateMagazinePartUI(checked);

    if (!currentPost) return;

    if (!checked) {
      // A standalone article has no issue at all (no placeholder issue is written).
      delete currentPost.issue;
      currentPost.contentType = 'evergreen';
      setStatus('Article is now standalone: it is not part of any issue.', 'info');
    } else {
      const src = activeIssue || { number: 'Vol. 2026.08', title: 'Get Ready for School' };
      currentPost.issue = { number: src.number, title: src.title };
      currentPost.contentType = 'issue-article';
      setStatus(`Article linked to magazine edition: ${currentPost.issue.number}`, 'success');
    }

    populateMetadataForm(currentPost);
    markDirty();
    renderLivePreview();
  }

  function updateMagazinePartUI(isLinked) {
    if (typeof document === 'undefined') return;
    const statusText = document.getElementById('studio-website-mode-status');
    const issueNumInput = document.getElementById('meta-issue-number');
    const issueTitleInput = document.getElementById('meta-issue-title');

    if (statusText) {
      statusText.textContent = isLinked
        ? 'Linked to a magazine issue: this article will be grouped under that volume.'
        : 'Standalone: this article will not be grouped under a magazine volume.';
      statusText.classList.toggle('is-ok', isLinked);
    }

    if (issueNumInput) issueNumInput.disabled = !isLinked;
    if (issueTitleInput) issueTitleInput.disabled = !isLinked;
  }

  function applyCanonicalSection(sectionId) {
    if (!Blocks.createSectionTemplate) return;

    const opts = {
      language: (currentPost && currentPost.language) || 'en',
      issueNumber: (activeIssue && activeIssue.number) || (currentPost && currentPost.issue && currentPost.issue.number) || 'Vol. 2026.08',
      issueTitle: (activeIssue && activeIssue.title) || (currentPost && currentPost.issue && currentPost.issue.title) || 'Get Ready for School',
      date: (currentPost && currentPost.date) || new Date().toISOString().slice(0, 10),
      palette: (activeIssue && activeIssue.palette) || ['#993c1d', '#faf7f2', '#1c1917', '#0f6e56']
    };

    const sectionPost = Blocks.createSectionTemplate(sectionId, opts);
    setCurrentPost(sectionPost);
    setStatus(`Constructed canonical section: ${sectionPost.title}`, 'success');
  }

  function setupIssueManagerListeners() {
    // Issue selector change
    const issueSel = document.getElementById('studio-issue-selector');
    if (issueSel) {
      issueSel.addEventListener('change', async () => {
        const found = managedIssues.find(i => i.id === issueSel.value);
        if (found) {
          activeIssue = found;
          updateActiveIssueDisplay();

          // If in magazine mode, automatically load this issue's flagship / lead article
          const issueArticles = getArticlesForIssue(activeIssue, catalogPosts);
          const flagshipSlug = ISSUE_FLAGSHIPS[activeIssue.id] || (issueArticles[0] && issueArticles[0].slug);

          if (flagshipSlug) {
            await withDiscardGuard(() => loadPostBySlug(flagshipSlug), `Switching to ${activeIssue.number}`);
          } else if (currentPost) {
            currentPost.issue = {
              number: activeIssue.number,
              title: activeIssue.title
            };
            if (activeIssue.palette) {
              currentPost.artDirection = currentPost.artDirection || {};
              currentPost.artDirection.palette = Blocks.clone(activeIssue.palette);
            }
            populateMetadataForm(currentPost);
            markDirty();
            renderLivePreview();
          }
          setStatus(`Active edition set to ${activeIssue.number} — ${activeIssue.title}`, 'info');
        }
      });
    }

    // Issue article roster selector change
    const issueArticleSel = document.getElementById('studio-issue-article-selector');
    if (issueArticleSel) {
      issueArticleSel.addEventListener('change', async () => {
        const slug = issueArticleSel.value;
        if (!slug) return;
        const done = await withDiscardGuard(() => loadPostBySlug(slug), 'Opening issue article');
        if (done) {
          showTab('content');
        }
      });
    }

    // Create New Issue button
    const createBtn = document.getElementById('studio-create-issue-btn');
    if (createBtn) {
      createBtn.addEventListener('click', () => {
        openIssueModal('create');
      });
    }

    // Edit Current Issue button
    const editBtn = document.getElementById('studio-edit-issue-btn');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        if (activeIssue) {
          openIssueModal('edit', activeIssue);
        }
      });
    }

    // Issue Modal Form Submit
    const form = document.getElementById('studio-issue-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        saveIssueFromModal();
      });
    }
  }

  function openIssueModal(mode, issueData = null) {
    const modal = document.getElementById('studio-issue-modal');
    const heading = document.getElementById('studio-issue-modal-heading');
    const modeInput = document.getElementById('issue-modal-mode');
    const idInput = document.getElementById('issue-modal-id');
    const volInput = document.getElementById('issue-modal-volume');
    const titleInput = document.getElementById('issue-modal-title');
    const themeInput = document.getElementById('issue-modal-theme');
    const dateInput = document.getElementById('issue-modal-date');
    const colorInput = document.getElementById('issue-modal-color');

    if (!modal) return;

    modeInput.value = mode;

    if (mode === 'edit' && issueData) {
      heading.textContent = `Edit issue ${issueData.number}`;
      idInput.value = issueData.id;
      volInput.value = issueData.number || '';
      titleInput.value = issueData.title || '';
      themeInput.value = issueData.theme || '';
      dateInput.value = issueData.date || '';
      colorInput.value = (issueData.palette && issueData.palette[0]) || '#993c1d';
    } else {
      heading.textContent = 'Create new issue';
      idInput.value = `vol-${Date.now()}`;
      volInput.value = '';
      titleInput.value = '';
      themeInput.value = '';
      dateInput.value = new Date().toISOString().slice(0, 10);
      colorInput.value = '#416b49';
    }

    openModal('studio-issue-modal');
  }

  function saveIssueFromModal() {
    const mode = document.getElementById('issue-modal-mode').value;
    const id = document.getElementById('issue-modal-id').value;
    const volume = document.getElementById('issue-modal-volume').value.trim();
    const title = document.getElementById('issue-modal-title').value.trim();
    const theme = document.getElementById('issue-modal-theme').value.trim();
    const date = document.getElementById('issue-modal-date').value;
    const color = document.getElementById('issue-modal-color').value;

    const issueErrors = IssueStudio
      ? IssueStudio.validateIssue({ number: volume, title: title, date: date })
      : (!volume || !title ? ['Volume and title are required.'] : []);
    if (issueErrors.length) {
      setStatus(issueErrors.join(' '), 'error');
      return;
    }

    let targetIssue;
    if (mode === 'edit') {
      targetIssue = managedIssues.find(i => i.id === id);
      if (targetIssue) {
        targetIssue.number = volume;
        targetIssue.title = title;
        targetIssue.theme = theme;
        targetIssue.date = date;
        targetIssue.palette = [color, '#faf7f2', '#1c1917', '#0f6e56'];
      }
    } else {
      targetIssue = {
        id: id || `issue-${Date.now()}`,
        number: volume,
        title: title,
        theme: theme,
        date: date,
        palette: [color, '#faf7f2', '#1c1917', '#0f6e56']
      };
      managedIssues.push(targetIssue);
    }

    activeIssue = targetIssue;
    populateIssueSelector();
    updateActiveIssueDisplay();

    // Sync with current post
    if (currentPost) {
      currentPost.issue = {
        number: activeIssue.number,
        title: activeIssue.title
      };
      populateMetadataForm(currentPost);
      markDirty();
      renderLivePreview();
    }

    closeModal('studio-issue-modal');
    setStatus(`Saved magazine issue: ${volume} — ${title}`, 'success');
    persistIssue(targetIssue);
  }

  /**
   * Save the issue record to the content database so it survives a reload.
   * Founders only (the database enforces this too). Only columns that already
   * exist on magazine_issues are written; the PDF path and publish flag are
   * left untouched so this never unpublishes an issue.
   */
  async function persistIssue(issue) {
    if (!issue || !getCapabilities(currentUser).publishLive) return false;
    const client = Auth ? Auth.getClient() : null;
    if (!client) return false;
    const id = (IssueStudio && IssueStudio.issueIdFromVolume(issue.number)) || issue.id;
    try {
      const { data: existing, error: readErr } = await client
        .from('magazine_issues').select('id').eq('id', id).maybeSingle();
      if (readErr) throw readErr;
      const res = existing
        ? await client.from('magazine_issues').update({ volume_number: issue.number, title: issue.title }).eq('id', id)
        : await client.from('magazine_issues').insert({ id: id, volume_number: issue.number, title: issue.title, is_published: false });
      if (res.error) throw res.error;
      setStatus(`Issue ${issue.number} saved to the database.`, 'success');
      return true;
    } catch (err) {
      console.warn('[Studio] Could not save issue:', err);
      setStatus(`Issue kept in this session only (${err.message}).`, 'warn');
      return false;
    }
  }

  /**
   * Block Management
   */
  function addBlock(type) {
    if (!currentPost) return;
    const newBlock = Blocks.createBlock(type);
    currentPost.blocks = currentPost.blocks || [];
    currentPost.blocks.push(newBlock);
    collapsedBlockIndices.clear();
    markDirty();
    renderBlockList();
    renderLivePreview();
    setStatus(`Added a ${type} block.`, 'info');
    // Bring the new block into view and focus its first field
    if (typeof document !== 'undefined') {
      const cards = document.querySelectorAll('#studio-blocks-container .studio-block-card');
      const last = cards[cards.length - 1];
      if (last) {
        last.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        const firstField = last.querySelector('[data-field]');
        if (firstField) firstField.focus({ preventScroll: true });
      }
    }
  }

  function insertModularElement(presetId) {
    if (!currentPost) {
      setStatus('Open or create an article first.', 'error');
      return;
    }
    if (!Blocks.createModularElementBlock) return;
    try {
      const newBlock = Blocks.createModularElementBlock(presetId);
      currentPost.blocks = currentPost.blocks || [];
      currentPost.blocks.push(newBlock);
      collapsedBlockIndices.clear();
      markDirty();
      renderBlockList();
      renderLivePreview();
      const preset = (Blocks.MODULAR_ELEMENT_PRESETS || []).find(p => p.id === presetId);
      setStatus(`Inserted "${preset ? preset.label : presetId}".`, 'info');
      const cards = document.querySelectorAll('#studio-blocks-container .studio-block-card');
      const last = cards[cards.length - 1];
      if (last) {
        last.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        const firstField = last.querySelector('[data-field]');
        if (firstField) firstField.focus({ preventScroll: true });
      }
    } catch (err) {
      setStatus(`Could not insert that element: ${err.message}`, 'error');
    }
  }

  function removeBlock(index) {
    if (!currentPost || !currentPost.blocks) return;
    const removed = currentPost.blocks.splice(index, 1)[0];
    deletedBlockBackup = { block: removed, index };
    collapsedBlockIndices.clear();
    markDirty();
    showUndoBanner(removed);
    renderBlockList();
    renderLivePreview();
  }

  function undoDeleteBlock() {
    if (!deletedBlockBackup || !currentPost) return;
    currentPost.blocks = currentPost.blocks || [];
    const idx = Math.min(deletedBlockBackup.index, currentPost.blocks.length);
    currentPost.blocks.splice(idx, 0, deletedBlockBackup.block);
    deletedBlockBackup = null;
    collapsedBlockIndices.clear();
    markDirty();
    hideUndoBanner();
    renderBlockList();
    renderLivePreview();
    setStatus('Restored deleted block.', 'info');
  }

  function showUndoBanner(block) {
    const banner = document.getElementById('studio-undo-banner');
    const textEl = document.getElementById('studio-undo-text');
    if (!banner) return;
    if (textEl) textEl.textContent = `Deleted the ${block.type} block.`;
    banner.hidden = false;
  }

  function hideUndoBanner() {
    const banner = document.getElementById('studio-undo-banner');
    if (banner) banner.hidden = true;
  }

  function moveBlock(index, delta) {
    if (!currentPost || !currentPost.blocks) return;
    const target = index + delta;
    if (target < 0 || target >= currentPost.blocks.length) return;
    const item = currentPost.blocks.splice(index, 1)[0];
    currentPost.blocks.splice(target, 0, item);
    collapsedBlockIndices.clear();
    markDirty();
    renderBlockList();
    renderLivePreview();
  }

  function cloneBlock(index) {
    if (!currentPost || !currentPost.blocks) return;
    const item = Blocks.clone(currentPost.blocks[index]);
    currentPost.blocks.splice(index + 1, 0, item);
    collapsedBlockIndices.clear();
    markDirty();
    renderBlockList();
    renderLivePreview();
  }

  /**
   * Render Block Cards in Workbench
   */
  function calculateArticleStats(post) {
    if (!post || !post.blocks) return { words: 0, minutes: 1 };
    let text = `${post.title || ''} ${post.dek || ''} `;
    post.blocks.forEach(b => {
      if (b.text) text += `${b.text} `;
      if (b.wrong) text += `${b.wrong} `;
      if (b.right) text += `${b.right} `;
      if (b.why) text += `${b.why} `;
      if (b.rule) text += `${b.rule} `;
      if (b.targetText) text += `${b.targetText} `;
      if (b.gloss) text += `${b.gloss} `;
      if (b.content) text += `${b.content} `;
      if (b.quote) text += `${b.quote} `;
      if (b.items) text += `${b.items.join(' ')} `;
      if (b.caption) text += `${b.caption} `;
    });
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const minutes = Math.max(1, Math.round(words / 150));
    return { words, minutes };
  }

  function updateArticleStatsUI() {
    const pill = document.getElementById('studio-stats-pill');
    if (!pill || !currentPost) return;
    const stats = calculateArticleStats(currentPost);
    pill.textContent = `${stats.words} words • ${stats.minutes}m read`;
  }

  function getBlockSnippet(block) {
    if (block.text) return block.text;
    if (block.title) return block.title;
    if (block.targetText) return block.targetText;
    if (block.word) return block.word;
    if (block.quote) return block.quote;
    if (block.caption) return block.caption;
    if (block.label) return block.label;
    if (block.items && block.items[0]) return block.items[0];
    return '';
  }

  /**
   * Render Block Cards in Workbench
   */
  function renderBlockList() {
    if (typeof document === 'undefined') return;
    const container = document.getElementById('studio-blocks-container');
    if (!container) return;

    updateArticleStatsUI();

    if (!currentPost || !currentPost.blocks || currentPost.blocks.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          ${icon('layers')}
          <strong>No content yet</strong>
          <p>Use <em>Add block</em> above, or start from a template in the Start tab.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = currentPost.blocks.map((block, index) => {
      const def = Blocks.BLOCK_DEFINITIONS.find(b => b.type === block.type) || { label: block.type };
      const isCollapsed = collapsedBlockIndices.has(index);
      const snippet = getBlockSnippet(block);

      return `
        <div class="studio-block-card ${isCollapsed ? 'is-collapsed' : ''}" data-index="${index}">
          <div class="studio-block-header">
            <button type="button" class="studio-block-drag-title" data-act="toggle-collapse" aria-expanded="${!isCollapsed}" title="Expand or collapse">
              ${icon('chevron-down', 'block-toggle-icon')}
              <span class="block-icon">${icon(BLOCK_ICONS[block.type] || 'layers')}</span>
              <span class="block-type-badge">${escapeHtml(def.label)}</span>
              <span class="block-index">#${index + 1}</span>
              ${snippet ? `<span class="block-summary-snippet">${escapeHtml(snippet)}</span>` : ''}
            </button>
            <div class="studio-block-actions">
              <button type="button" class="action-btn" data-act="scroll-to" title="Show in preview" aria-label="Show block ${index + 1} in preview">${icon('eye')}</button>
              <button type="button" class="action-btn" data-act="up" ${index === 0 ? 'disabled' : ''} title="Move up" aria-label="Move block ${index + 1} up">${icon('arrow-up')}</button>
              <button type="button" class="action-btn" data-act="down" ${index === currentPost.blocks.length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move block ${index + 1} down">${icon('arrow-down')}</button>
              <button type="button" class="action-btn" data-act="clone" title="Duplicate" aria-label="Duplicate block ${index + 1}">${icon('copy')}</button>
              <button type="button" class="action-btn action-danger" data-act="delete" title="Delete" aria-label="Delete block ${index + 1}">${icon('trash')}</button>
            </div>
          </div>
          <div class="studio-block-fields">
            ${renderBlockFields(block, index)}
            <div class="form-group fg-medium">
              <label>Appears in</label>
              <select class="form-control" data-field="medium">
                <option value="both" ${!block.medium || block.medium === 'both' ? 'selected' : ''}>Digital and paper</option>
                <option value="digital" ${block.medium === 'digital' ? 'selected' : ''}>Digital only</option>
                <option value="print" ${block.medium === 'print' ? 'selected' : ''}>Paper only</option>
              </select>
            </div>
            <div class="studio-stage-fields">
              <details>
                <summary>${icon('mic-script')}Podcast and read-aloud script</summary>
                <div class="form-group">
                  <label>Spoken narration (say)</label>
                  <textarea class="form-control" data-field="say" rows="2" placeholder="Spoken read-aloud text for podcast audio or presentation...">${escapeHtml(block.say || '')}</textarea>
                </div>
              </details>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Attach block action events
    container.querySelectorAll('.studio-block-card').forEach(card => {
      const index = parseInt(card.getAttribute('data-index'), 10);

      // Card header collapse toggle
      const headerTitle = card.querySelector('.studio-block-drag-title');
      if (headerTitle) {
        headerTitle.addEventListener('click', () => {
          if (collapsedBlockIndices.has(index)) {
            collapsedBlockIndices.delete(index);
          } else {
            collapsedBlockIndices.add(index);
          }
          renderBlockList();
        });
      }

      // Actions
      card.querySelectorAll('[data-act]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const act = btn.getAttribute('data-act');
          if (act === 'up') moveBlock(index, -1);
          if (act === 'down') moveBlock(index, 1);
          if (act === 'clone') cloneBlock(index);
          if (act === 'delete') removeBlock(index);
          if (act === 'scroll-to') scrollToPreviewBlock(index);
          if (act === 'toggle-collapse') return;
        });
      });

      // Formatting toolbar buttons
      card.querySelectorAll('[data-format]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          const fmt = btn.getAttribute('data-format');
          const fieldName = btn.getAttribute('data-target-field');
          const textarea = card.querySelector(`textarea[data-field="${fieldName}"]`);
          if (textarea) {
            applyFormatting(textarea, fmt);
            const block = currentPost.blocks[index];
            updateBlockField(block, fieldName, textarea.value);
            markDirty();
            renderLivePreview();
            updateArticleStatsUI();
          }
        });
      });

      // Quick Image Asset Selector dropdown
      const imgSelect = card.querySelector('.studio-image-picker');
      if (imgSelect) {
        imgSelect.addEventListener('change', () => {
          if (imgSelect.value) {
            const urlInput = card.querySelector('input[data-field="url"]');
            if (urlInput) {
              urlInput.value = imgSelect.value;
              const block = currentPost.blocks[index];
              updateBlockField(block, 'url', imgSelect.value);
              markDirty();
              renderLivePreview();
            }
          }
        });
      }

      // Quick Link Destination Presets dropdown
      const linkSelect = card.querySelector('.studio-link-picker');
      if (linkSelect) {
        linkSelect.addEventListener('change', () => {
          const selectedVal = linkSelect.value;
          const found = (Blocks.LINK_PRESETS || []).find(p => p.url === selectedVal);
          if (found) {
            const urlInput = card.querySelector('input[data-field="url"]');
            const labelInput = card.querySelector('input[data-field="label"]');
            const destSelect = card.querySelector('select[data-field="destination"]');
            const block = currentPost.blocks[index];

            if (urlInput) urlInput.value = found.url;
            if (labelInput) labelInput.value = found.label;
            if (destSelect) destSelect.value = found.destination;

            updateBlockField(block, 'url', found.url);
            updateBlockField(block, 'label', found.label);
            updateBlockField(block, 'destination', found.destination);
            markDirty();
            renderLivePreview();
          }
        });
      }

      // Field inputs
      card.querySelectorAll('[data-field]').forEach(input => {
        input.addEventListener('input', () => {
          const field = input.getAttribute('data-field');
          const block = currentPost.blocks[index];
          updateBlockField(block, field, input.value);
          markDirty();
          renderLivePreview();
          updateArticleStatsUI();
        });
        if (input.tagName === 'SELECT') {
          input.addEventListener('change', () => {
            updateBlockField(currentPost.blocks[index], input.getAttribute('data-field'), input.value);
            markDirty();
            renderLivePreview();
          });
        }
      });

      // Associate every label with its control (screen readers, click-to-focus)
      card.querySelectorAll('.form-group').forEach((group, g) => {
        const label = group.querySelector('label');
        const control = group.querySelector('input, textarea, select');
        if (label && control && !label.hasAttribute('for')) {
          if (!control.id) control.id = `blk-${index}-${g}`;
          label.setAttribute('for', control.id);
        }
      });
    });

    updateHeaderContext();
  }

  function applyFormatting(textarea, format) {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selected = text.substring(start, end) || 'text';

    let replacement = '';
    if (format === 'bold') replacement = `**${selected}**`;
    if (format === 'italic') replacement = `*${selected}*`;
    if (format === 'code') replacement = `\`${selected}\``;
    if (format === 'link') replacement = `[${selected}](https://...)`;
    if (format === 'arrow') replacement = ` → ${selected}`;

    textarea.value = text.substring(0, start) + replacement + text.substring(end);
    textarea.focus();
    textarea.selectionStart = start;
    textarea.selectionEnd = start + replacement.length;
  }

  function scrollToPreviewBlock(index) {
    const previewRoot = document.getElementById('studio-preview-root');
    if (!previewRoot) return;
    const targetEl = previewRoot.querySelector(`[data-preview-index="${index}"]`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetEl.classList.add('is-preview-highlight');
      setTimeout(() => targetEl.classList.remove('is-preview-highlight'), 1800);
    }
  }

  function updateBlockField(block, field, value) {
    if (field === 'items') {
      block.items = value.split('\n').filter(s => s.trim().length > 0);
    } else if (field === 'examples') {
      block.examples = value.split('\n').filter(s => s.trim().length > 0);
    } else if (field === 'quiz-options') {
      block.quiz = block.quiz || {};
      block.quiz.options = value.split('\n').filter(s => s.trim().length > 0);
    } else if (field === 'quiz-correct') {
      block.quiz = block.quiz || {};
      block.quiz.correctIndex = parseInt(value, 10) || 0;
    } else if (field === 'quiz-question') {
      block.quiz = block.quiz || {};
      block.quiz.question = value;
    } else if (field === 'quiz-explanation') {
      block.quiz = block.quiz || {};
      block.quiz.explanation = value;
    } else if (field === 'medium') {
      if (value === 'digital' || value === 'print') block.medium = value;
      else delete block.medium;
    } else if (field === 'level') {
      block.level = parseInt(value, 10) || 2;
    } else if (field === 'table-headers') {
      block.headers = value.split(',').map(s => s.trim()).filter(Boolean);
    } else if (field === 'table-rows-tsv') {
      block.rows = value.split('\n')
        .map(line => line.split('\t').map(cell => cell.trim()))
        .filter(r => r.some(c => c.length > 0));
    } else {
      block[field] = value;
    }
  }

  function renderBlockFields(block, index) {
    switch (block.type) {
      case 'heading':
        return `
          <div class="form-row">
            <div class="form-group fg-xs">
              <label>Level</label>
              <select class="form-control" data-field="level">
                ${[1, 2, 3, 4, 5, 6].map(lvl => `<option value="${lvl}" ${block.level === lvl ? 'selected' : ''}>H${lvl}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Heading text</label>
              <input type="text" class="form-control" data-field="text" value="${escapeHtml(block.text || '')}">
            </div>
          </div>
        `;

      case 'paragraph':
        return `
          <div class="form-group">
            <div class="form-group-head">
              <label>Paragraph text</label>
              <div class="studio-format-toolbar">
                <button type="button" class="format-btn" data-format="bold" data-target-field="text" title="Bold" aria-label="Bold">B</button>
                <button type="button" class="format-btn" data-format="italic" data-target-field="text" title="Italic" aria-label="Italic"><em>I</em></button>
                <button type="button" class="format-btn" data-format="code" data-target-field="text" title="Code" aria-label="Code">&lt;/&gt;</button>
                <button type="button" class="format-btn" data-format="link" data-target-field="text" title="Link" aria-label="Link">${icon('link')}</button>
              </div>
            </div>
            <textarea class="form-control" data-field="text" rows="4">${escapeHtml(block.text || '')}</textarea>
          </div>
        `;

      case 'mistake-card':
        return `
          <div class="form-row">
            <div class="form-group fg-xs">
              <label>Number</label>
              <input type="text" class="form-control" data-field="number" value="${escapeHtml(block.number || '1')}">
            </div>
            <div class="form-group">
              <label>Mistake title</label>
              <input type="text" class="form-control" data-field="title" value="${escapeHtml(block.title || '')}">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Wrong sentence</label>
              <input type="text" class="form-control" data-field="wrong" value="${escapeHtml(block.wrong || '')}">
            </div>
            <div class="form-group">
              <label>Right sentence</label>
              <input type="text" class="form-control" data-field="right" value="${escapeHtml(block.right || '')}">
            </div>
          </div>
          <div class="form-group">
            <label>Why it happens (linguistic reason)</label>
            <textarea class="form-control" data-field="why" rows="2">${escapeHtml(block.why || '')}</textarea>
          </div>
          <div class="form-group">
            <label>The COSYlanguages Rule (memorable guideline)</label>
            <input type="text" class="form-control" data-field="rule" value="${escapeHtml(block.rule || '')}">
          </div>
          <div class="form-group">
            <label>More examples (one per line)</label>
            <textarea class="form-control" data-field="examples" rows="2">${escapeHtml((block.examples || []).join('\n'))}</textarea>
          </div>
        `;

      case 'example':
        return `
          <div class="form-group">
            <label>Target-language sentence</label>
            <input type="text" class="form-control" data-field="targetText" value="${escapeHtml(block.targetText || '')}">
          </div>
          <div class="form-group">
            <label>Gloss (monolingual meaning or structure guide)</label>
            <input type="text" class="form-control" data-field="gloss" value="${escapeHtml(block.gloss || '')}">
          </div>
          <div class="form-group">
            <label>Usage context (optional)</label>
            <input type="text" class="form-control" data-field="context" value="${escapeHtml(block.context || '')}">
          </div>
        `;

      case 'pronunciation':
        return `
          <div class="form-row">
            <div class="form-group">
              <label>Word or phrase</label>
              <input type="text" class="form-control" data-field="word" value="${escapeHtml(block.word || '')}">
            </div>
            <div class="form-group">
              <label>IPA transcription</label>
              <input type="text" class="form-control" data-field="ipa" value="${escapeHtml(block.ipa || '')}">
            </div>
          </div>
        `;

      case 'pullquote':
        return `
          <div class="form-group">
            <label>Quote text</label>
            <textarea class="form-control" data-field="quote" rows="2">${escapeHtml(block.quote || '')}</textarea>
          </div>
          <div class="form-group">
            <label>Attribution (optional)</label>
            <input type="text" class="form-control" data-field="attribution" value="${escapeHtml(block.attribution || '')}">
          </div>
        `;

      case 'quiz':
        return `
          <div class="form-group">
            <label>Quiz question</label>
            <input type="text" class="form-control" data-field="quiz-question" value="${escapeHtml((block.quiz ? block.quiz.question : block.question) || '')}">
          </div>
          <div class="form-group">
            <label>Options (one per line)</label>
            <textarea class="form-control" data-field="quiz-options" rows="3">${escapeHtml(((block.quiz ? block.quiz.options : block.options) || []).join('\n'))}</textarea>
          </div>
          <div class="form-row">
            <div class="form-group fg-sm">
              <label>Correct option (0 = first)</label>
              <input type="number" class="form-control" data-field="quiz-correct" min="0" max="5" value="${(block.quiz ? block.quiz.correctIndex : block.correctIndex) || 0}">
            </div>
            <div class="form-group">
              <label>Explanation</label>
              <input type="text" class="form-control" data-field="quiz-explanation" value="${escapeHtml((block.quiz ? block.quiz.explanation : block.explanation) || '')}">
            </div>
          </div>
        `;

      case 'culture-bite':
        return `
          <div class="form-group">
            <label>Title</label>
            <input type="text" class="form-control" data-field="title" value="${escapeHtml(block.title || '')}">
          </div>
          <div class="form-group">
            <label>Cultural context note</label>
            <textarea class="form-control" data-field="content" rows="3">${escapeHtml(block.content || '')}</textarea>
          </div>
        `;

      case 'list-item':
        return `
          <div class="form-group">
            <label>List items (one per line, e.g. “Overused → Upgrade”)</label>
            <textarea class="form-control" data-field="items" rows="4">${escapeHtml((block.items || []).join('\n'))}</textarea>
          </div>
        `;

      case 'image': {
        const assets = Blocks.AVAILABLE_IMAGE_ASSETS || [];
        const optionsHtml = '<option value="">Choose an illustration…</option>' +
          assets.map(a => `<option value="${escapeHtml(a.url)}" ${block.url === a.url ? 'selected' : ''}>${escapeHtml(a.label)}</option>`).join('');

        return `
          <div class="form-group">
            <label>Pick a known illustration</label>
            <select class="form-control studio-image-picker">${optionsHtml}</select>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Image URL</label>
              <input type="text" class="form-control" data-field="url" value="${escapeHtml(block.url || '')}">
            </div>
            <div class="form-group">
              <label>Alt Text</label>
              <input type="text" class="form-control" data-field="alt" value="${escapeHtml(block.alt || '')}">
            </div>
          </div>
          <div class="form-group">
            <label>Caption</label>
            <input type="text" class="form-control" data-field="caption" value="${escapeHtml(block.caption || '')}">
          </div>
        `;
      }

      case 'links': {
        const presets = Blocks.LINK_PRESETS || [];
        const presetOpts = '<option value="">Choose a destination…</option>' +
          presets.map(p => `<option value="${escapeHtml(p.url)}" ${block.url === p.url ? 'selected' : ''}>${escapeHtml(p.label)}</option>`).join('');

        return `
          <div class="form-group">
            <label>Quick-fill from the COSYlanguages ecosystem</label>
            <select class="form-control studio-link-picker">${presetOpts}</select>
          </div>
          <div class="form-row">
            <div class="form-group fg-sm">
              <label>Destination</label>
              <select class="form-control" data-field="destination">
                <option value="cosytools" ${block.destination === 'cosytools' ? 'selected' : ''}>COSYtools</option>
                <option value="practice" ${block.destination === 'practice' ? 'selected' : ''}>COSYpractice</option>
                <option value="ecosystem" ${block.destination === 'ecosystem' ? 'selected' : ''}>COSYlanguages Ecosystem</option>
                <option value="external" ${block.destination === 'external' ? 'selected' : ''}>External Website</option>
              </select>
            </div>
            <div class="form-group">
              <label>Link label (e.g. Practice on COSYtools)</label>
              <input type="text" class="form-control" data-field="label" value="${escapeHtml(block.label || '')}">
            </div>
          </div>
          <div class="form-group">
            <label>Target URL (opens in a new tab)</label>
            <input type="text" class="form-control" data-field="url" value="${escapeHtml(block.url || '')}">
          </div>
        `;
      }

      case 'table': {
        const isCrossword = (block.caption || '').toLowerCase().includes('crossword') || (block.caption || '').toLowerCase().includes('puzzle');
        const rowsTsv = (block.rows || []).map(r => r.join('\t')).join('\n');
        return `
          <div class="form-row">
            <div class="form-group">
              <label>Caption / Title</label>
              <input type="text" class="form-control" data-field="caption" value="${escapeHtml(block.caption || '')}">
            </div>
            <div class="form-group fg-sm">
              <label>Paper printable</label>
              <select class="form-control" data-field="printable">
                <option value="true" ${block.printable ? 'selected' : ''}>Yes</option>
                <option value="false" ${!block.printable ? 'selected' : ''}>No</option>
              </select>
            </div>
          </div>
          ${isCrossword ? `<div class="draft-note" style="margin:2px 0 8px;padding:6px 10px;font-size:0.75rem;background:rgba(15,110,86,0.06);border-left:3px solid #0f6e56;"><strong>🧩 Crossword Mode Active:</strong> Live adaptive crossword grid renders automatically in preview below. Clues format: <code>Direction &lt;tab&gt; Number &lt;tab&gt; Clue &lt;tab&gt; Length / Word</code></div>` : ''}
          <div class="form-group">
            <label>Column headers (comma separated)</label>
            <input type="text" class="form-control" data-field="table-headers" value="${escapeHtml((block.headers || []).join(', '))}">
          </div>
          <div class="form-group">
            <label>Table rows (one row per line, columns separated by Tab)</label>
            <textarea class="form-control" data-field="table-rows-tsv" rows="6" style="font-family:monospace;font-size:0.82rem;white-space:pre;">${escapeHtml(rowsTsv)}</textarea>
          </div>
        `;
      }

      default:
        return `<p class="block-note">This block type has no form yet. Edit it in the exported JSON.</p>`;
    }
  }

  /**
   * Live Gazette Spread Rendering Engine
   */
  let previewMedium = 'screen'; // 'screen' | 'print'

  function setPreviewMedium(m) {
    previewMedium = m === 'print' ? 'print' : 'screen';
    if (typeof document !== 'undefined') {
      document.querySelectorAll('[data-medium-btn]').forEach(btn => {
        const on = btn.getAttribute('data-medium-btn') === previewMedium;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', String(on));
      });
    }
    renderLivePreview();
  }

  function setupPreviewMedium() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-medium-btn]').forEach(btn => {
      btn.addEventListener('click', () => setPreviewMedium(btn.getAttribute('data-medium-btn')));
    });
  }

  function setupPreviewFocus() {
    if (typeof document === 'undefined') return;
    const btn = $('studio-focus-btn');
    if (!btn) return;
    const setFocus = (focused) => {
      document.body.classList.toggle('studio-focus', focused);
      btn.setAttribute('aria-pressed', String(focused));
      btn.title = focused ? 'Show the editor' : 'Hide the editor and expand the preview';
      const label = btn.querySelector('span');
      if (label) label.textContent = focused ? 'Editor' : 'Focus';
      const use = btn.querySelector('use');
      if (use) use.setAttribute('href', focused ? '#i-collapse' : '#i-expand');
    };
    btn.addEventListener('click', () => setFocus(!document.body.classList.contains('studio-focus')));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('studio-focus')) setFocus(false);
    });
  }

  /** Paper preview: an A4 text frame with bleed, trim and safe-area guides and estimated page breaks. */
  function renderPrintPreview(previewRoot) {
    const spec = PrintSpec ? PrintSpec.PRESS_SPEC : { trimMm: { width: 210, height: 297 }, bleedMm: 3, safeMarginMm: 10, gutterExtraMm: 5 };
    const est = PrintSpec ? PrintSpec.estimateArticlePages(currentPost) : { pages: 1, exact: 1, estimatedPages: 1, rasterImages: [], words: 0 };
    const pxPerMm = 2;
    const pageH = spec.trimMm.height * pxPerMm;
    const pageW = spec.trimMm.width * pxPerMm;
    let isFirstPara = true;
    const body = (currentPost.blocks || []).map((b, index) => {
      if (!b || b.medium === 'digital') return '';
      return renderPreviewBlock(b, index, { isFirst: () => { if (isFirstPara) { isFirstPara = false; return true; } return false; } });
    }).join('\n');
    const pages = Math.max(1, est.pages);
    const rasterNote = est.rasterImages.length
      ? `<p class="print-note">${est.rasterImages.length} raster image${est.rasterImages.length === 1 ? '' : 's'}: each needs at least ${est.rasterImages[0].minPixelsFrameWidth}px width (full bleed ${est.rasterImages[0].minPixelsFullBleed}px) at 300 dpi.</p>`
      : '';
    const kicker = currentPost.kicker || currentPost.desk || '';
    const meta = currentPost.issue ? `${currentPost.issue.number} · ${currentPost.issue.title}` : 'Standalone article';
    previewRoot.innerHTML = `
      <div class="print-preview">
        <div class="print-summary">
          <strong>${est.pages} page${est.pages === 1 ? '' : 's'}</strong>
          <span>${est.source === 'override' ? 'set by hand' : 'estimated, check against a proof'} · ${est.words} words · A4, 3 mm bleed</span>
        </div>
        ${rasterNote}
        <div class="print-legend"><span class="lg lg-trim">Trim</span><span class="lg lg-safe">Safe area</span><span class="lg lg-break">Page break (estimate)</span></div>
        <div class="print-sheet" style="width:${pageW}px; min-height:${pageH * pages}px; --page-h:${pageH}px; --safe:${spec.safeMarginMm * pxPerMm}px; --gutter:${spec.gutterExtraMm * pxPerMm}px;">
          <div class="print-frame">
            <p class="print-kicker">${escapeHtml(kicker)} · ${escapeHtml(meta)}</p>
            <h1 class="print-title">${escapeHtml(currentPost.title || 'Untitled article')}</h1>
            <p class="print-dek">${escapeHtml(currentPost.dek || '')}</p>
            <div class="print-columns post-full-content">${body}</div>
          </div>
        </div>
      </div>`;
  }

  function renderLivePreview() {
    if (typeof document === 'undefined') return;
    const previewRoot = document.getElementById('studio-preview-root');
    if (!previewRoot || !currentPost) return;

    updateHeaderContext();
    renderPrintSummary();
    if (previewMedium === 'print') {
      renderPrintPreview(previewRoot);
      return;
    }
    let isFirstPara = true;

    const renderedBlocks = (currentPost.blocks || []).map((b, index) => {
      if (b && b.medium === 'print') return '';
      return renderPreviewBlock(b, index, {
        isFirst: () => {
          if (isFirstPara) {
            isFirstPara = false;
            return true;
          }
          return false;
        }
      });
    }).join('\n');

    const isWebsiteStandalone = !currentPost.issue;
    const issueText = isWebsiteStandalone
      ? '🌐 COSYlanguages Website / Standalone'
      : `${currentPost.issue.number} • ${currentPost.issue.title}`;

    const sectionBadge = currentPost.section
      ? `<span class="stamp-sticker" style="background:#0f6e56; color:#ffffff;">${escapeHtml(currentPost.section.replace(/_/g, ' '))}</span>`
      : '';

    previewRoot.innerHTML = `
      <div class="gazette-wrapper gazette-container format-${escapeHtml(currentPost.format || 'essay')} ${isWebsiteStandalone ? 'is-website-standalone' : 'is-magazine-edition'}">
        <header class="gazette-masthead">
          <div class="gazette-masthead-top">
            <div class="gazette-masthead-left">
              <span>${isWebsiteStandalone ? 'COSYLANGUAGES WEB' : 'COSYMAGAZINE DIGITAL EDITION'}</span>
            </div>
            <div class="gazette-masthead-links">
              <span>${constructorMode === 'magazine' ? '📖 Magazine Spread Preview' : '🌐 Website Preview'}</span>
            </div>
          </div>
          <div class="gazette-masthead-meta">
            <span>${escapeHtml(issueText)}</span>
            <span class="stamp-sticker">${escapeHtml(currentPost.desk || 'Words')}</span>
            ${sectionBadge}
            <span>${escapeHtml(currentPost.date || '')}</span>
          </div>
        </header>

        <div class="gazette-cover-hero">
          <div class="gazette-header-content">
            <span class="editorial-kicker">${escapeHtml(currentPost.kicker || currentPost.desk || '')}</span>
            <h1 class="cover-headline">${escapeHtml(currentPost.title || 'Untitled Article')}</h1>
            <p class="editorial-dek">${escapeHtml(currentPost.dek || '')}</p>

            <div class="post-byline-row">
              <div class="byline-author">
                <span class="post-author-avatar">J</span>
                <span>Written by <strong>JY DM</strong></span>
              </div>
              <div class="byline-meta">
                <span>📅 ${escapeHtml(currentPost.date || '')}</span>
                <span>⏱️ ${currentPost.readingTime || 5} min read</span>
                <span class="stamp-sticker">${escapeHtml(currentPost.level || 'A0–A1')}</span>
              </div>
            </div>
          </div>
        </div>

        <main class="gazette-reading-view">
          <article class="post-full-content gazette-article">
            ${renderedBlocks}
          </article>
        </main>
      </div>
    `;
  }

  /**
   * Adaptive Crossword Live Grid Renderer
   * Automatically adapts cell size, numbering, and dimensions based on clue entries.
   */
  function renderAdaptiveCrosswordGrid(block) {
    const clues = (block.rows || []).map(r => {
      const dir = (r[0] || '').trim().toLowerCase();
      const num = parseInt(r[1], 10) || 1;
      const text = r[2] || '';
      const lenStr = r[3] || '';
      let word = '';
      const mWord = text.match(/^([A-Z]{2,})\b/);
      if (mWord) {
        word = mWord[1];
      } else {
        const mLen = lenStr.match(/(\d+)\s*letters/i);
        const count = mLen ? parseInt(mLen[1], 10) : 6;
        word = ' '.repeat(count);
      }
      return { dir, num, text, length: word.length, word };
    });

    const acrossClues = clues.filter(c => c.dir === 'across');
    const downClues = clues.filter(c => c.dir === 'down');
    const maxLen = Math.max(...clues.map(c => c.length), 6);
    const cols = Math.min(15, Math.max(8, maxLen + 1));
    const rows = Math.min(15, Math.max(7, Math.max(acrossClues.length * 2, downClues.length * 2)));

    // Generate responsive HTML grid table with numbered coordinates
    let gridRowsHtml = '';
    for (let r = 0; r < rows; r++) {
      let cells = '';
      for (let c = 0; c < cols; c++) {
        // Place numbered entries adaptively
        let isLetter = false;
        let cellNum = '';

        acrossClues.forEach((ac, idx) => {
          const rowPos = idx * 2 + 1;
          if (r === rowPos && c >= 1 && c < 1 + ac.length) {
            isLetter = true;
            if (c === 1) cellNum = ac.num;
          }
        });

        downClues.forEach((dc, idx) => {
          const colPos = idx * 2 + 2;
          if (c === colPos && r >= 0 && r < dc.length) {
            isLetter = true;
            if (r === 0) cellNum = dc.num;
          }
        });

        if (isLetter) {
          cells += `<td class="cell-letter" style="background:#fff;border:1.5px solid var(--teal, #1f5d58);width:26px;height:26px;text-align:center;position:relative;font-weight:700;font-size:10px;">${cellNum ? `<span style="position:absolute;top:1px;left:2px;font-size:7px;line-height:1;color:#993c1d;font-family:sans-serif;">${cellNum}</span>` : ''}&nbsp;</td>`;
        } else {
          cells += `<td class="cell-blank" style="background:#172a2a;border:1px solid #172a2a;width:26px;height:26px;"></td>`;
        }
      }
      gridRowsHtml += `<tr>${cells}</tr>`;
    }

    return `
      <div class="studio-crossword-interactive-wrap" style="background:#fff;border:1.5px solid var(--teal,#1f5d58);border-radius:10px;padding:12px;margin:0 auto 16px;max-width:fit-content;box-shadow:0 4px 16px rgba(0,0,0,0.06);">
        <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#0f6e56;margin-bottom:8px;text-align:center;">🧩 Live Adaptive Crossword Grid (${cols}×${rows})</div>
        <table class="crossword-grid" style="border-collapse:collapse;margin:0 auto;">
          <tbody>${gridRowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  function renderPreviewBlock(block, index, state) {
    if (!block) return '';
    const idxAttr = `data-preview-index="${index}"`;
    switch (block.type) {
      case 'heading': {
        const lvl = Math.min(6, Math.max(1, block.level || 2));
        return `<h${lvl} ${idxAttr} class="editorial-heading">${formatMarkdown(block.text || '')}</h${lvl}>`;
      }
      case 'paragraph': {
        const parsed = formatMarkdown(block.text || '');
        if (state.isFirst()) {
          return `<p ${idxAttr} class="gazette-drop-cap">${parsed}</p>`;
        }
        return `<p ${idxAttr}>${parsed}</p>`;
      }
      case 'mistake-card': {
        const num = block.number ? String(block.number).padStart(2, '0') : '';
        const L = block.labels || { wrong: 'Not quite', right: 'Say this', why: 'Why it happens', rule: 'The COSY rule' };
        return `
          <article ${idxAttr} class="mc">
            <header class="mc-head">${num ? `<span class="mc-num">${escapeHtml(num)}</span>` : ''}<h3 class="mc-title">${formatMarkdown(block.title || '')}</h3></header>
            <div class="mc-compare">
              <div class="mc-side mc-wrong"><span class="mc-label">✗ ${escapeHtml(L.wrong)}</span><p class="mc-sentence">${formatMarkdown(block.wrong || '')}</p></div>
              <div class="mc-side mc-right"><span class="mc-label">✓ ${escapeHtml(L.right)}</span><p class="mc-sentence">${formatMarkdown(block.right || '')}</p></div>
            </div>
            ${block.why ? `<p class="mc-why"><strong>${escapeHtml(L.why)}.</strong> ${formatMarkdown(block.why)}</p>` : ''}
            <p class="mc-rule"><strong>${escapeHtml(L.rule)}.</strong> ${formatMarkdown(block.rule || '')}</p>
          </article>
        `;
      }
      case 'example': {
        return `
          <div ${idxAttr} class="gazette-example-box">
            <span class="example-target">${formatMarkdown(block.targetText || '')}</span>
            <p class="example-gloss">${formatMarkdown(block.gloss || '')}</p>
            ${block.context ? `<p class="example-context">Context: ${formatMarkdown(block.context)}</p>` : ''}
          </div>
        `;
      }
      case 'pronunciation': {
        return `
          <div ${idxAttr} class="gazette-pronunciation-card">
            <span class="pronunciation-word">${formatMarkdown(block.word || '')}</span>
            <span class="pronunciation-ipa">[${escapeHtml(block.ipa || '')}]</span>
          </div>
        `;
      }
      case 'pullquote': {
        return `
          <blockquote ${idxAttr} class="gazette-pullquote">
            <p>“${formatMarkdown(block.quote || '')}”</p>
            ${block.attribution ? `<cite>— ${escapeHtml(block.attribution)}</cite>` : ''}
          </blockquote>
        `;
      }
      case 'quiz': {
        const q = block.quiz || block;
        const opts = (q.options || []).map(opt => `
          <button type="button" class="quiz-option-btn"><span class="quiz-mark">⚪</span> <span>${formatMarkdown(opt)}</span></button>
        `).join('');
        return `
          <div ${idxAttr} class="gazette-quiz-card">
            <h4 class="quiz-question">❓ ${formatMarkdown(q.question || '')}</h4>
            <div class="quiz-options-list">${opts}</div>
          </div>
        `;
      }
      case 'culture-bite': {
        return `
          <aside ${idxAttr} class="gazette-marginalia">
            <div class="gazette-marginalia-title">📌 ${formatMarkdown(block.title || '')}</div>
            <p class="marginalia-body">${formatMarkdown(block.content || '')}</p>
          </aside>
        `;
      }
      case 'quote-wall': {
        const quotes = (block.quotes || []).map(q => `
          <div class="quote-tile">
            <p class="quote-tile-text">“${formatMarkdown(q.quote || '')}”</p>
            <div class="quote-tile-author">— ${escapeHtml(q.author || '')}</div>
          </div>
        `).join('');
        return `<div ${idxAttr} class="format-quote-wall">${quotes}</div>`;
      }
      case 'list-item': {
        const items = block.items || [];
        const isUpgrade = items.some(i => i.includes('→'));
        if (isUpgrade) {
          return `<div ${idxAttr} class="phrase-upgrade-grid">${items.map(i => `<div class="phrase-upgrade-card">${formatMarkdown(i)}</div>`).join('')}</div>`;
        }
        return `<ul ${idxAttr} class="editorial-list">${items.map(i => `<li>${formatMarkdown(i)}</li>`).join('')}</ul>`;
      }
      case 'image': {
        return `
          <figure ${idxAttr} class="gazette-figure">
            <img src="${escapeHtml(block.url || '')}" alt="${escapeHtml(block.alt || '')}" class="gazette-figure-img">
            ${block.caption ? `<figcaption class="gazette-figure-caption">${formatMarkdown(block.caption)}</figcaption>` : ''}
          </figure>
        `;
      }
      case 'links': {
        return `
          <div ${idxAttr} class="gazette-link-block">
            <a href="${escapeHtml(block.url || '#')}" target="_blank" rel="noopener" class="read-more-link">${formatMarkdown(block.label || 'Link')} ↗</a>
          </div>
        `;
      }
      case 'table': {
        const isCrossword = (block.caption || '').toLowerCase().includes('crossword') || (block.caption || '').toLowerCase().includes('puzzle');
        const th = (block.headers || []).map(h => `<th>${formatMarkdown(h)}</th>`).join('');
        const tr = (block.rows || []).map(r => `<tr>${r.map(c => `<td>${formatMarkdown(c)}</td>`).join('')}</tr>`).join('');

        let crosswordGridHtml = '';
        if (isCrossword && Array.isArray(block.rows) && block.rows.length > 0) {
          crosswordGridHtml = renderAdaptiveCrosswordGrid(block);
        }

        return `
          <div ${idxAttr} class="table-responsive-container">
            ${crosswordGridHtml}
            <table class="gazette-editorial-table">
              <thead><tr>${th}</tr></thead>
              <tbody>${tr}</tbody>
            </table>
          </div>
        `;
      }
      default:
        return '';
    }
  }

  /**
   * Export & Persistence Operations
   */
  function downloadCanonicalJson() {
    if (!currentPost) return;
    const jsonStr = JSON.stringify(currentPost, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentPost.slug || 'article'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatus(`Downloaded "${currentPost.slug}.json"`, 'success');
  }

  async function copyCanonicalJson() {
    if (!currentPost) return;
    try {
      const jsonStr = JSON.stringify(currentPost, null, 2);
      await navigator.clipboard.writeText(jsonStr);
      setStatus('Article JSON copied to clipboard!', 'success');
    } catch (e) {
      setStatus('Could not copy JSON to clipboard.', 'error');
    }
  }

  function setFormMsg(el, text, kind) {
    if (!el) return;
    el.textContent = text || '';
    el.className = `form-msg${kind ? ' msg-' + kind : ''}`;
  }

  // ---- Issue planner ----
  const plannerCache = {};

  async function fetchFullPost(slug) {
    if (currentPost && currentPost.slug === slug) return currentPost; // unsaved edits count
    if (plannerCache[slug]) return plannerCache[slug];
    const res = await fetch(postSourceUrl(slug));
    if (!res.ok) throw new Error(slug);
    plannerCache[slug] = await res.json();
    return plannerCache[slug];
  }

  function plannerIssueOptions() {
    const seen = new Map();
    catalogPosts.forEach(p => { if (p.issue_volume) seen.set(p.issue_volume, p.issue_title || ''); });
    managedIssues.forEach(i => { if (i.number && !seen.has(i.number)) seen.set(i.number, i.title || ''); });
    return Array.from(seen.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }

  async function renderIssuePlan() {
    const body = $('planner-body');
    const sel = $('planner-issue');
    if (!body || !sel || !PrintSpec) return;
    const volume = sel.value;
    const mode = ($('planner-mode') || {}).value || 'fresh';
    const langSel = $('planner-language');
    body.innerHTML = '<p class="hint">Calculating…</p>';
    const slugs = catalogPosts.filter(p => p.issue_volume === volume).map(p => p.slug);
    if (currentPost && currentPost.issue && currentPost.issue.number === volume && currentPost.slug && slugs.indexOf(currentPost.slug) === -1) {
      slugs.push(currentPost.slug); // an unpublished article of this issue that is open now
    }
    const results = await Promise.all(slugs.map(sl => fetchFullPost(sl).catch(() => null)));
    const posts = results.filter(Boolean);
    const failed = results.length - posts.length;
    if (sel.value !== volume) return; // user switched meanwhile
    if (posts.length === 0) {
      body.innerHTML = '<p class="hint">No articles found for this issue yet.</p>';
      return;
    }
    // Offer the languages that exist in this issue; English is the default edition.
    const langs = PrintSpec.languagesOf(posts);
    if (langSel) {
      const keep = langSel.value && langs.indexOf(langSel.value) !== -1 ? langSel.value : (langs.indexOf('en') !== -1 ? 'en' : langs[0]);
      langSel.innerHTML = langs.map(l => `<option value="${escapeHtml(l)}">${escapeHtml(PrintSpec.LANGUAGE_NAMES[l] || l)}</option>`).join('');
      langSel.value = keep;
    }
    const language = langSel ? langSel.value : undefined;
    const { rows, plan, excluded } = PrintSpec.summarizeIssue(posts, { mode, language });
    const fmt = n => (Math.round(n * 10) / 10).toString();
    const tr = rows.map(r => `<tr><td>${escapeHtml(r.title || r.slug)}</td><td class="num">${r.words}</td><td class="num">${mode === 'flow' && r.source !== 'override' ? fmt(r.exact) : r.pages}${r.source === 'override' ? ' <small>set</small>' : ''}${r.source === 'spreads' ? ` <small title="each spread starts a new page">${r.spreads} spreads</small>` : ''}</td></tr>`).join('');
    const fillMsg = plan.fillPages === 0
      ? 'The page count is exact. No filler needed.'
      : `${plan.fillPages} page${plan.fillPages === 1 ? '' : 's'} to fill (next-issue preview, puzzle or advert).`;
    const effMsg = plan.efficientInsidePages === plan.insidePages
      ? 'This is already the most economical size.'
      : `The most economical size is ${plan.efficientInsidePages} inside pages (${plan.fillToEfficient} to fill).`;
    body.innerHTML = `
      <div class="planner-totals">
        <div><strong>${plan.insidePages}</strong><span>inside pages</span></div>
        <div><strong>${plan.totalWithCover}</strong><span>with 4 cover pages</span></div>
        <div><strong>${plan.contentPages}</strong><span>pages of content</span></div>
      </div>
      <p class="planner-note">${escapeHtml(fillMsg)} ${escapeHtml(effMsg)}</p>
      <div class="planner-table-wrap"><table class="planner-table">
        <thead><tr><th>Article</th><th class="num">Words</th><th class="num">Pages</th></tr></thead>
        <tbody>${tr}</tbody>
      </table></div>
      ${excluded && excluded.length ? `<p class="print-note">${excluded.length} article${excluded.length === 1 ? '' : 's'} in other languages ${excluded.length === 1 ? 'is' : 'are'} not in this ${escapeHtml(PrintSpec.LANGUAGE_NAMES[language] || language)} edition (they stay on the website or go into their own edition): ${excluded.map(x => escapeHtml(PrintSpec.LANGUAGE_NAMES[x.language] || x.language)).filter((v, i, a) => a.indexOf(v) === i).join(', ')}.</p>` : ''}
      ${failed ? `<p class="print-note">${failed} article${failed === 1 ? '' : 's'} could not be loaded and ${failed === 1 ? 'is' : 'are'} not counted.</p>` : ''}
      ${issueReadinessHtml(volume, posts)}`;
  }

  /** "Ready for press?" checks for an issue, from the shared issue rules. */
  function issueReadinessHtml(volume, posts) {
    if (!IssueStudio || !StudioCore) return '';
    const known = managedIssues.find(i => i.number === volume);
    const issue = {
      number: volume,
      title: (known && known.title) || (posts[0] && (posts[0].issue_title || (posts[0].issue && posts[0].issue.title))) || ''
    };
    const checks = IssueStudio.getIssueReadiness(issue, posts);
    const sum = StudioCore.summarizeChecks(checks);
    const icon = { ok: '✅', warn: '⚠️', error: '❌' };
    const items = checks.map(c => `<li class="readiness-${escapeHtml(c.level)}">${icon[c.level] || ''} <strong>${escapeHtml(c.label)}</strong>${c.detail ? ` <small>${escapeHtml(c.detail)}</small>` : ''}</li>`).join('');
    return `<h3 class="planner-subhead">Ready for press? ${sum.canPublish ? (sum.warnings ? `Yes, with ${sum.warnings} warning${sum.warnings === 1 ? '' : 's'}` : 'Yes') : `No: ${sum.errors} problem${sum.errors === 1 ? '' : 's'} to fix`}</h3><ul class="planner-readiness">${items}</ul>`;
  }

  function setupIssuePlanner() {
    if (typeof document === 'undefined') return;
    const btn = $('studio-issue-planner-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const sel = $('planner-issue');
      const options = plannerIssueOptions();
      sel.innerHTML = options.map(([n, t]) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}${t ? ' · ' + escapeHtml(t) : ''}</option>`).join('');
      const current = currentPost && currentPost.issue && currentPost.issue.number;
      if (current && options.some(o => o[0] === current)) sel.value = current;
      openModal('studio-planner-modal');
      renderIssuePlan();
    });
    ['planner-issue', 'planner-mode', 'planner-language'].forEach(id => {
      const el = $(id); if (el) el.addEventListener('change', renderIssuePlan);
    });
  }

  function normalizePdfVolume(value) {
    const match = String(value || '').match(/(\d{4})[.\-](\d{2})/);
    if (!match) throw new Error('Volume must look like Vol. 2026.08.');
    return `Vol. ${match[1]}.${match[2]}`;
  }

  function pdfVolumeSlug(value) {
    return normalizePdfVolume(value).replace(/^Vol\.\s*/, '');
  }

  function pdfEditionKey(volume, language) {
    return `issue-pdf:${pdfVolumeSlug(volume)}:${language}`;
  }

  function pdfFinalPath(volume, language) {
    return `issues/cosymagazine-${pdfVolumeSlug(volume)}-${language}.pdf`;
  }

  function pdfDraftFromResult(result) {
    let data = result;
    if (typeof data === 'string') {
      try { data = JSON.parse(data); } catch { return null; }
    }
    if (!data || typeof data !== 'object') return null;
    const draftPath = String(data.draft_path || '');
    if (!/^drafts\/issues\/cosymagazine-[^/]+\.pdf$/.test(draftPath)) return null;
    if (!/^[a-f0-9]{64}$/i.test(String(data.sha256 || ''))) return null;
    return {
      path: draftPath,
      hash: String(data.sha256).toLowerCase(),
      pages: Number(data.pages) || 0,
      bytes: Number(data.bytes) || 0,
      volume: String(data.volume || ''),
      language: String(data.language || ''),
      title: String(data.title || '')
    };
  }

  function clearPdfDraftPanel() {
    activePdfDraft = null;
    const panel = $('studio-pdf-draft-panel');
    if (panel) panel.hidden = true;
    const link = $('studio-pdf-download-link');
    if (link) { link.hidden = true; link.removeAttribute('href'); }
    const publishBtn = $('studio-pdf-publish-btn');
    if (publishBtn) { publishBtn.hidden = true; publishBtn.disabled = false; }
    const text = $('studio-pdf-draft-text');
    if (text) text.textContent = '';
  }

  function renderPdfDraftPanel(draft) {
    activePdfDraft = draft;
    const panel = $('studio-pdf-draft-panel');
    const text = $('studio-pdf-draft-text');
    const publishBtn = $('studio-pdf-publish-btn');
    if (panel) panel.hidden = false;
    if (text) {
      const size = draft.bytes ? ` · ${Math.round(draft.bytes / 1024)} KB` : '';
      text.textContent = `Draft ready for ${draft.volume} ${draft.language.toUpperCase()}${draft.pages ? ` · ${draft.pages} pages` : ''}${size}. Check it before publishing.`;
    }
    if (publishBtn) { publishBtn.hidden = false; publishBtn.disabled = false; }
  }

  async function attachPdfDraft(draft) {
    renderPdfDraftPanel(draft);
    const link = $('studio-pdf-download-link');
    const text = $('studio-pdf-draft-text');
    if (!link) return;
    const client = Auth ? Auth.getClient() : null;
    if (!client) return;
    try {
      const { data, error } = await client.storage
        .from('magazine-editions')
        .createSignedUrl(draft.path, 3600, {
          download: `cosymagazine-${draft.volume}-${draft.language}-draft.pdf`
        });
      if (error || !data || !data.signedUrl) throw error || new Error('No signed URL');
      link.href = data.signedUrl;
      link.hidden = false;
    } catch (err) {
      console.warn('[Studio] Could not sign the draft PDF URL:', err);
      if (text) text.textContent += ' Open the draft from Supabase Storage if the download link is missing.';
    }
  }

  async function refreshPdfDraft(volume, language) {
    if (!volume || !language) { clearPdfDraftPanel(); return; }
    const client = Auth ? Auth.getClient() : null;
    if (!client) return;
    const seq = ++pdfRefreshSeq;
    const key = pdfEditionKey(volume, language);
    const { data, error } = await client
      .from('studio_publish_jobs')
      .select('id,result')
      .eq('kind', 'issue_pdf_draft')
      .eq('slug', key)
      .eq('status', 'succeeded')
      .order('finished_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (seq !== pdfRefreshSeq) return;
    if (error) { console.warn('[Studio] Could not load the latest PDF draft:', error); return; }
    const draft = pdfDraftFromResult(data && data.result);
    if (!draft || draft.volume !== pdfVolumeSlug(volume) || draft.language !== language) {
      clearPdfDraftPanel();
      return;
    }
    await attachPdfDraft(draft);
  }

  async function resumePdfJob(volume, language) {
    if (!getCapabilities(currentUser).uploadPdf || activePdfJobId) return false;
    const client = Auth ? Auth.getClient() : null;
    if (!client) return false;
    const key = pdfEditionKey(volume, language);
    const { data, error } = await client
      .from('studio_publish_jobs')
      .select('id,kind,status,payload')
      .eq('slug', key)
      .in('status', ['queued', 'running'])
      .order('requested_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error || !data) return false;
    const payload = data.payload || {};
    setFormMsg($('studio-pdf-status-msg'),
      data.status === 'queued' ? 'A PDF job for this edition is queued.' : 'A PDF job for this edition is running.',
      'info');
    startPdfJobPoll(data.id, data.kind, {
      volume: payload.volume,
      language: payload.language,
      title: payload.title
    });
    return true;
  }

  function stopPdfPoll() {
    if (pdfPollTimer) clearInterval(pdfPollTimer);
    pdfPollTimer = null;
  }

  async function startPdfJobPoll(jobId, kind, context = {}) {
    stopPdfPoll();
    activePdfJobId = jobId;
    const started = Date.now();
    const statusMsg = $('studio-pdf-status-msg');
    let busy = false;

    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const client = Auth ? Auth.getClient() : null;
        if (!client) throw new Error('The content database is not reachable. Reload and sign in again.');
        const { data, error } = await client
          .from('studio_publish_jobs')
          .select('id,status,error,result')
          .eq('id', jobId)
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('The PDF job disappeared from the queue.');

        if (data.status === 'queued') {
          setFormMsg(statusMsg, 'Waiting for the PDF runner…', 'info');
        } else if (data.status === 'running') {
          setFormMsg(statusMsg, kind === 'issue_pdf_draft' ? 'Building the PDF…' : 'Publishing the approved PDF…', 'info');
        } else if (data.status === 'succeeded') {
          stopPdfPoll();
          activePdfJobId = null;
          if (kind === 'issue_pdf_draft') {
            const draft = pdfDraftFromResult(data.result);
            if (!draft) throw new Error('The PDF runner returned no usable draft.');
            await attachPdfDraft(draft);
            setFormMsg(statusMsg, 'Draft ready. Download it and check every page before publishing.', 'success');
            setStatus(`Draft PDF ready for ${draft.volume} ${draft.language.toUpperCase()}.`, 'success');
          } else {
            const path = data.result && data.result.storage_path ? data.result.storage_path : '';
            const publishBtn = $('studio-pdf-publish-btn');
            if (publishBtn) publishBtn.hidden = true;
            setFormMsg(statusMsg, `Published${path ? ` as ${path}` : ''}. The edition is now available for sale.`, 'success');
            setStatus(`Published the ${context.volume || ''} ${String(context.language || '').toUpperCase()} issue PDF.`, 'success');
          }
        } else if (data.status === 'failed') {
          stopPdfPoll();
          activePdfJobId = null;
          const publishBtn = $('studio-pdf-publish-btn');
          if (publishBtn) publishBtn.disabled = false;
          setFormMsg(statusMsg, `PDF job failed: ${data.error || 'unknown error'}`, 'error');
          setStatus('The PDF job failed. The previous draft and published file were left unchanged.', 'error');
        }

        if (Date.now() - started > 15 * 60 * 1000) {
          stopPdfPoll();
          activePdfJobId = null;
          setFormMsg(statusMsg, 'This is taking longer than usual. You can close the dialog; the job keeps running.', 'warn');
        }
      } catch (err) {
        stopPdfPoll();
        activePdfJobId = null;
        setFormMsg(statusMsg, `Could not check the PDF job: ${err.message}`, 'error');
      } finally {
        busy = false;
      }
    };

    await tick();
    if (activePdfJobId === jobId) pdfPollTimer = setInterval(tick, 4000);
  }

  async function queuePdfJob(kind, payload) {
    const client = Auth ? Auth.getClient() : null;
    if (!client) throw new Error('The content database is not reachable. Reload and sign in again.');
    const volume = normalizePdfVolume(payload.volume);
    const language = String(payload.language || '').toLowerCase();
    if (!['en', 'fr', 'ru'].includes(language)) throw new Error('Choose an edition language (en, fr, or ru).');
    const normalized = {
      ...payload,
      volume: pdfVolumeSlug(volume),
      language,
      title: String(payload.title || '').trim()
    };
    const { data, error } = await client
      .from('studio_publish_jobs')
      .insert({
        kind,
        slug: pdfEditionKey(volume, language),
        source_path: pdfFinalPath(volume, language),
        payload: normalized
      })
      .select('id,status')
      .single();
    if (error) {
      if (error.code === '23505') throw new Error('A PDF job for this edition is already queued or running.');
      throw error;
    }
    return data;
  }

  async function buildIssuePdfDraft() {
    const statusMsg = $('studio-pdf-status-msg');
    const buildBtn = $('studio-pdf-build-btn');
    const volumeInput = $('studio-pdf-volume-input');
    const languageInput = $('studio-pdf-language-input');
    const titleInput = $('studio-pdf-title-input');
    if (!getCapabilities(currentUser).uploadPdf) {
      setFormMsg(statusMsg, 'Building issue PDFs needs a founder account.', 'error');
      return;
    }
    if (activePdfJobId) {
      setFormMsg(statusMsg, 'A PDF job is already running. Wait for it to finish.', 'warn');
      return;
    }

    let volume;
    try {
      volume = normalizePdfVolume(volumeInput ? volumeInput.value : '');
    } catch (err) {
      setFormMsg(statusMsg, err.message, 'error');
      return;
    }
    const language = languageInput ? languageInput.value : 'en';
    const title = titleInput ? titleInput.value.trim() : '';

    const idle = buildBtn ? buildBtn.textContent : '';
    if (buildBtn) { buildBtn.disabled = true; buildBtn.textContent = 'Queueing…'; }
    clearPdfDraftPanel();
    setFormMsg(statusMsg, 'Queueing a draft build…', 'info');
    try {
      const job = await queuePdfJob('issue_pdf_draft', { volume, language, title });
      if (buildBtn) { buildBtn.disabled = false; buildBtn.textContent = idle; }
      setFormMsg(statusMsg, 'Queued. The PDF bot checks every five minutes.', 'info');
      setStatus(`Draft PDF queued for ${volume} ${language.toUpperCase()}.`, 'info');
      startPdfJobPoll(job.id, 'issue_pdf_draft', { volume, language, title });
    } catch (err) {
      if (buildBtn) { buildBtn.disabled = false; buildBtn.textContent = idle; }
      setFormMsg(statusMsg, `Could not queue the draft: ${err.message}`, 'error');
    }
  }

  async function publishIssuePdfDraft() {
    const statusMsg = $('studio-pdf-status-msg');
    const publishBtn = $('studio-pdf-publish-btn');
    if (!activePdfDraft) {
      setFormMsg(statusMsg, 'Build and download a draft first.', 'error');
      return;
    }
    if (activePdfJobId) {
      setFormMsg(statusMsg, 'A PDF job is already running. Wait for it to finish.', 'warn');
      return;
    }
    const draft = activePdfDraft;
    if (publishBtn) publishBtn.disabled = true;
    setFormMsg(statusMsg, 'Queueing the approved draft for publication…', 'info');
    try {
      const job = await queuePdfJob('issue_pdf_publish', {
        volume: draft.volume,
        language: draft.language,
        title: draft.title,
        draft_path: draft.path,
        sha256: draft.hash,
        pages: draft.pages,
        bytes: draft.bytes
      });
      setFormMsg(statusMsg, 'Queued. The PDF bot checks every five minutes.', 'info');
      setStatus(`Publishing ${draft.volume} ${draft.language.toUpperCase()} PDF.`, 'info');
      startPdfJobPoll(job.id, 'issue_pdf_publish', {
        volume: draft.volume,
        language: draft.language,
        title: draft.title
      });
    } catch (err) {
      if (publishBtn) publishBtn.disabled = false;
      setFormMsg(statusMsg, `Could not queue publication: ${err.message}`, 'error');
    }
  }

  function setupIssuePdfWorkflow() {
    const uploadBtn = $('studio-upload-pdf-btn');
    const buildBtn = $('studio-pdf-build-btn');
    const publishBtn = $('studio-pdf-publish-btn');
    const modal = $('studio-pdf-modal');
    const volumeInput = $('studio-pdf-volume-input');
    const languageInput = $('studio-pdf-language-input');
    if (!buildBtn && !publishBtn) return;

    if (buildBtn) buildBtn.addEventListener('click', buildIssuePdfDraft);
    if (publishBtn) publishBtn.addEventListener('click', publishIssuePdfDraft);

    if (uploadBtn) {
      uploadBtn.addEventListener('click', () => {
        setTimeout(() => {
          if (!modal || modal.hidden) return;
          clearPdfDraftPanel();
          const volume = volumeInput ? volumeInput.value.trim() : '';
          const language = languageInput ? languageInput.value : 'en';
          if (volume && language) {
            refreshPdfDraft(volume, language).catch(err => console.warn('[Studio] PDF draft refresh failed:', err));
            resumePdfJob(volume, language).catch(err => console.warn('[Studio] PDF job resume failed:', err));
          }
        }, 0);
      });
    }

    if (volumeInput && languageInput) {
      [volumeInput, languageInput].forEach(el => el.addEventListener('change', () => {
        if (!modal || modal.hidden) return;
        clearPdfDraftPanel();
        const volume = volumeInput.value.trim();
        const language = languageInput.value;
        if (volume && language) {
          refreshPdfDraft(volume, language).catch(err => console.warn('[Studio] PDF draft refresh failed:', err));
          resumePdfJob(volume, language).catch(err => console.warn('[Studio] PDF job resume failed:', err));
        }
      }));
    }
  }

  function setupPdfUploadModal() {
    const uploadBtn = document.getElementById('studio-upload-pdf-btn');
    const form = document.getElementById('studio-pdf-upload-form');
    const fileInput = document.getElementById('studio-pdf-file-input');
    const volumeInput = document.getElementById('studio-pdf-volume-input');
    const languageInput = document.getElementById('studio-pdf-language-input');
    const titleInput = document.getElementById('studio-pdf-title-input');
    const publishCheck = document.getElementById('studio-pdf-publish-check');
    const statusMsg = document.getElementById('studio-pdf-status-msg');
    const submitBtn = document.getElementById('studio-pdf-submit-btn');

    if (uploadBtn) {
      uploadBtn.addEventListener('click', () => {
        if (!getCapabilities(currentUser).uploadPdf) {
          setStatus(currentUser
            ? 'Uploading issue PDFs needs a founder account.'
            : 'Sign in with a founder account to upload issue PDFs.', 'error');
          if (!currentUser) openModal('studio-auth-modal');
          return;
        }
        setFormMsg(statusMsg, '');
        if (currentPost && currentPost.issue) {
          if (volumeInput && currentPost.issue.number) volumeInput.value = currentPost.issue.number;
          if (titleInput && currentPost.issue.title) titleInput.value = currentPost.issue.title;
        }
        if (languageInput && currentPost && ['en', 'fr', 'ru'].includes(currentPost.language)) {
          languageInput.value = currentPost.language;
        }
        openModal('studio-pdf-modal');
      });
    }

    if (fileInput && volumeInput) {
      fileInput.addEventListener('change', () => {
        const file = fileInput.files && fileInput.files[0];
        if (file && !volumeInput.value) {
          const match = file.name.match(/(?:vol[-._]?)?(\d{4})[-._](\d{2})/i);
          if (match) {
            volumeInput.value = `Vol. ${match[1]}.${match[2]}`;
          }
        }
      });
    }

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = fileInput && fileInput.files && fileInput.files[0];
        let volume = volumeInput ? volumeInput.value.trim() : '';
        const language = languageInput ? languageInput.value : 'en';
        const title = titleInput ? titleInput.value.trim() : '';
        const isPublished = publishCheck ? publishCheck.checked : true;

        if (!getCapabilities(currentUser).uploadPdf) {
          setFormMsg(statusMsg, 'Uploading issue PDFs needs a founder account.', 'error');
          return;
        }
        if (!file) {
          setFormMsg(statusMsg, 'Please choose a PDF file.', 'error');
          return;
        }
        if (file.type && file.type !== 'application/pdf') {
          setFormMsg(statusMsg, 'That file is not a PDF.', 'error');
          return;
        }
        if (!volume) {
          setFormMsg(statusMsg, 'Volume number is required (for example Vol. 2026.08).', 'error');
          return;
        }
        try {
          volume = normalizePdfVolume(volume);
        } catch (err) {
          setFormMsg(statusMsg, err.message, 'error');
          return;
        }
        if (!['en', 'fr', 'ru'].includes(language)) {
          setFormMsg(statusMsg, 'Choose an edition language (en, fr, or ru).', 'error');
          return;
        }

        const client = Auth ? Auth.getClient() : null;
        if (!client) {
          setFormMsg(statusMsg, 'The content database is not reachable. Reload the page and sign in again.', 'error');
          return;
        }

        const idleLabel = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Uploading…';
        }
        setFormMsg(statusMsg, 'Uploading the PDF to private storage…', 'info');

        try {
          const volumeMatch = volume.match(/(\d{4})[.\-](\d{2})/);
          const volumeSlug = volumeMatch
            ? `${volumeMatch[1]}.${volumeMatch[2]}`
            : volume.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          const storagePath = `issues/cosymagazine-${volumeSlug}-${language}.pdf`;

          const { error: uploadErr } = await client.storage
            .from('magazine-editions')
            .upload(storagePath, file, {
              cacheControl: '3600',
              upsert: true,
              contentType: 'application/pdf'
            });
          if (uploadErr) throw new Error(`Storage upload failed: ${uploadErr.message}`);

          setFormMsg(statusMsg, 'PDF uploaded. Registering the issue…', 'info');

          const canonicalId = `vol-${volumeMatch ? `${volumeMatch[1]}-${volumeMatch[2]}` : volumeSlug}-${language}`;
          const { data: existing, error: lookupErr } = await client
            .from('magazine_issues')
            .select('id,title')
            .eq('volume_number', volume)
            .eq('language', language)
            .maybeSingle();
          if (lookupErr) throw new Error(`Issue lookup failed: ${lookupErr.message}`);

          const { error: dbErr } = existing
            ? await client
              .from('magazine_issues')
              .update({
                title: title || existing.title || volume,
                pdf_storage_path: storagePath,
                is_published: isPublished
              })
              .eq('id', existing.id)
            : await client
              .from('magazine_issues')
              .insert({
                id: canonicalId,
                volume_number: volume,
                language,
                title: title || volume,
                pdf_storage_path: storagePath,
                is_published: isPublished
              });

          if (dbErr) {
            // The file is stored but the issue is not registered, so readers will not see it yet.
            console.warn('[Studio] Database sync warning:', dbErr);
            setFormMsg(statusMsg,
              `The PDF was stored at ${storagePath}, but the issue could not be registered (${dbErr.message}). It will not appear on the site until this is fixed.`,
              'warn');
            setStatus('PDF stored, but the issue was not registered.', 'error');
          } else {
            setFormMsg(statusMsg,
              `Uploaded "${file.name}" for ${volume} (${language.toUpperCase()}) and ${isPublished ? 'published it' : 'saved it as a draft'}.`,
              'success');
            setStatus(`Uploaded the ${volume} ${language.toUpperCase()} PDF.`, 'success');
          }
        } catch (err) {
          console.error('[Studio] PDF upload error:', err);
          setFormMsg(statusMsg, `Upload failed: ${err.message}`, 'error');
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = idleLabel;
          }
        }
      });
    }
  }

  /**
   * Review & save
   */
  function requestPublish() {
    const caps = getCapabilities(currentUser);
    if (!caps.publishLive) {
      if (!currentUser) {
        setStatus('Sign in with a founder account to publish.', 'info');
        openModal('studio-auth-modal');
      } else {
        setStatus('Publishing needs a founder account. You can still export the JSON.', 'error');
      }
      return;
    }
    if (!currentPost) return;
    renderPublishReview();
    setFormMsg($('studio-publish-msg'), '');
    const live = $('studio-publish-live');
    if (live) { live.hidden = true; live.textContent = ''; }
    openModal('studio-publish-modal');
  }

  function renderPublishReview() {
    const checks = getReadiness(currentPost);
    const errors = checks.filter(c => c.level === 'error').length;
    const warns = checks.filter(c => c.level === 'warn').length;
    const standalone = !currentPost.issue;
    const stats = calculateArticleStats(currentPost);

    const rows = [
      ['Title', currentPost.title || '—'],
      ['Page', currentPost.slug ? `/${currentPost.slug}.html` : '—'],
      ['Placement', standalone ? 'Website article' : `${(currentPost.issue && currentPost.issue.number) || '—'} · ${(currentPost.issue && currentPost.issue.title) || '—'}`],
      ['Language', currentPost.language || '—'],
      ['Length', `${stats.words} words · ${stats.minutes} min read`]
    ];
    const summary = $('studio-publish-summary');
    if (summary) {
      summary.innerHTML = rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('');
    }

    const list = $('studio-readiness-list');
    if (list) {
      const iconFor = { ok: 'check-circle', warn: 'alert', error: 'x-circle' };
      list.innerHTML = checks.map(c => `
        <li class="is-${c.level}">
          ${icon(iconFor[c.level])}
          <span><strong>${escapeHtml(c.label)}</strong>${c.detail ? `<small>${escapeHtml(c.detail)}</small>` : ''}</span>
        </li>`).join('');
    }

    const confirmBtn = $('studio-publish-confirm-btn');
    if (confirmBtn) {
      confirmBtn.disabled = errors > 0;
      confirmBtn.title = errors > 0 ? 'Fix the items marked as errors first' : '';
    }
    const msg = $('studio-publish-msg');
    if (msg && errors > 0) {
      setFormMsg(msg, `${errors} item${errors === 1 ? '' : 's'} must be fixed before publishing.`, 'error');
    } else if (msg && warns > 0) {
      setFormMsg(msg, `${warns} suggestion${warns === 1 ? '' : 's'}. You can still publish.`, 'warn');
    }
  }

  function setupPublishFlow() {
    const confirmBtn = $('studio-publish-confirm-btn');
    const draftBtn = $('studio-publish-save-draft-btn');

    if (draftBtn) {
      draftBtn.addEventListener('click', async () => {
        draftBtn.disabled = true;
        const idle = draftBtn.textContent;
        draftBtn.textContent = 'Saving…';
        const ok = await saveToSupabase();
        draftBtn.textContent = idle;
        draftBtn.disabled = false;
        if (ok) setFormMsg($('studio-publish-msg'), 'Draft saved to the content database.', 'success');
      });
    }

    if (!confirmBtn) return;
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      const idle = confirmBtn.innerHTML;
      confirmBtn.textContent = 'Queueing…';
      const msg = $('studio-publish-msg');
      setFormMsg(msg, 'Saving the draft and queueing the build…', 'info');
      const job = await queuePublish();
      confirmBtn.innerHTML = idle;
      confirmBtn.disabled = false;
      if (job) {
        setFormMsg(msg, 'Queued. The publishing bot checks every five minutes.', 'info');
        startPublishPoll(job.id, job.slug);
      } else {
        setFormMsg(msg, 'Could not queue the article. Your work is still here; try again or download the JSON as a backup.', 'error');
      }
    });
  }

  async function persistDraft(post) {
    const client = Auth ? Auth.getClient() : null;
    if (!client) throw new Error('The content database is not reachable. Reload and sign in again.');

    const { error } = await client
      .from('magazine_article_overrides')
      .upsert({
        slug: post.slug,
        post_data: post,
        updated_at: new Date().toISOString()
      }, { onConflict: 'slug' });

    if (!error) return;

    const { error: cmsErr } = await client
      .from('cms_page_overrides')
      .upsert({
        page_path: `/${post.slug}.html`,
        overrides: post,
        updated_at: new Date().toISOString()
      }, { onConflict: 'page_path' });

    if (cmsErr) throw new Error(error.message || cmsErr.message);
  }

  /** Save the current draft without putting it in the publishing queue. */
  async function saveToSupabase() {
    if (!currentPost) return false;
    if (!getCapabilities(currentUser).publishLive) {
      setStatus('Saving to the database needs a founder account.', 'error');
      return false;
    }

    setStatus('Saving draft…', 'info');
    try {
      await persistDraft(currentPost);
      markClean();
      renderEditorialPanel();
      setStatus(`Draft "${currentPost.slug}" saved to the content database.`, 'success');
      return true;
    } catch (err) {
      console.error('[Studio] Supabase draft save error:', err);
      setStatus(`Could not save: ${err.message}`, 'error');
      return false;
    }
  }

  async function queuePublish() {
    if (!currentPost) return null;
    if (!getCapabilities(currentUser).publishLive) {
      setStatus('Publishing needs a founder account.', 'error');
      return null;
    }
    const client = Auth ? Auth.getClient() : null;
    if (!client) {
      setStatus('The content database is not reachable. Reload and sign in again.', 'error');
      return null;
    }

    const snapshot = publishSnapshot(currentPost);
    let sourcePath;
    try {
      sourcePath = resolvePublishSourcePath(snapshot);
    } catch (err) {
      setStatus(err.message, 'error');
      return null;
    }
    if (!currentSourcePath && contentManifest?.posts?.[snapshot.slug]) {
      setStatus(`The slug "${snapshot.slug}" already belongs to a published article. Open that article to edit it, or choose a new slug.`, 'error');
      return null;
    }

    try {
      await persistDraft(currentPost);

      const { data: active, error: activeError } = await client
        .from('studio_publish_jobs')
        .select('id,slug,status')
        .eq('slug', snapshot.slug)
        .in('status', ['queued', 'running'])
        .maybeSingle();
      if (activeError) throw activeError;
      if (active) return active;

      const { data: job, error } = await client
        .from('studio_publish_jobs')
        .insert({
          kind: 'article_publish',
          slug: snapshot.slug,
          source_path: sourcePath,
          payload: snapshot,
          requested_by: currentUser && currentUser.id ? currentUser.id : null
        })
        .select('id,slug,status')
        .single();

      if (error) {
        if (error.code === '23505') {
          const { data: raced } = await client
            .from('studio_publish_jobs')
            .select('id,slug,status')
            .eq('slug', snapshot.slug)
            .in('status', ['queued', 'running'])
            .maybeSingle();
          if (raced) return raced;
        }
        throw error;
      }

      markClean();
      setStatus(`Queued "${snapshot.slug}" for publishing.`, 'success');
      return job;
    } catch (err) {
      console.error('[Studio] Publish queue error:', err);
      setStatus(`Could not queue publishing: ${err.message}`, 'error');
      return null;
    }
  }

  function stopPublishPoll() {
    if (publishPollTimer) clearInterval(publishPollTimer);
    publishPollTimer = null;
    activePublishJob = null;
  }

  function showPublishLive(url, scheduledFor) {
    const el = $('studio-publish-live');
    if (!el) return;
    el.hidden = false;
    if (scheduledFor) {
      el.textContent = `Scheduled for ${scheduledFor}. It goes live with the daily release.`;
      return;
    }
    const safeUrl = String(url || '');
    el.innerHTML = `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener">Open the live page</a>`;
  }

  function startPublishPoll(jobId, slug) {
    const client = Auth ? Auth.getClient() : null;
    if (!client || !jobId) return;
    stopPublishPoll();
    activePublishJob = { id: jobId, slug };
    const started = Date.now();
    const msg = $('studio-publish-msg');

    const tick = async () => {
      if (!activePublishJob || activePublishJob.id !== jobId) return;
      const { data, error } = await client
        .from('studio_publish_jobs')
        .select('status,error,result,commit_sha')
        .eq('id', jobId)
        .maybeSingle();

      if (error) {
        setFormMsg(msg, `Could not read the publishing job: ${error.message}`, 'error');
        setStatus('Could not read the publishing job.', 'error');
        stopPublishPoll();
        return;
      }
      if (!data) return;

      if (data.status === 'queued') {
        setFormMsg(msg, 'Queued. The publishing bot checks every five minutes.', 'info');
      } else if (data.status === 'running') {
        setFormMsg(msg, 'Publishing: writing the source, rebuilding the site and pushing to main…', 'info');
      } else if (data.status === 'succeeded') {
        const result = data.result || {};
        setFormMsg(
          msg,
          result.scheduled
            ? `Pushed to main. Scheduled to go live on ${result.scheduled}.`
            : 'Pushed to main. GitHub Pages is deploying the new page now.',
          'success'
        );
        setStatus(
          result.scheduled
            ? `"${slug}" is scheduled for ${result.scheduled}.`
            : `"${slug}" is published. GitHub Pages may take a minute to show it.`,
          'success'
        );
        if (currentPost && currentPost.slug === slug && !isDirty) {
          currentPost.status = 'published';
          currentPost.draft = false;
          renderEditorialPanel();
        }
        showPublishLive(result.url || `/${slug}.html`, result.scheduled);
        stopPublishPoll();
      } else if (data.status === 'failed') {
        setFormMsg(msg, data.error || 'Publishing failed. The draft is safe; check the workflow log and try again.', 'error');
        setStatus(`Publishing "${slug}" failed. The draft is safe.`, 'error');
        stopPublishPoll();
      }

      if (Date.now() - started > 15 * 60 * 1000) {
        setFormMsg(msg, 'Still queued. The workflow may be delayed; the job remains safe in the queue.', 'warn');
        stopPublishPoll();
      }
    };

    tick();
    publishPollTimer = setInterval(tick, 5000);
  }

  // Reads a File chosen in the import dialog. Resolves once the article is loaded (or rejected).
  function handleFileImport(file) {
    return new Promise((resolve) => {
      if (!file) { resolve(false); return; }
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const postData = JSON.parse(event.target.result);
          if (!postData || typeof postData !== 'object' || Array.isArray(postData) || !Array.isArray(postData.blocks)) {
            throw new Error('this does not look like a COSYlanguages article (no "blocks" list)');
          }
          setCurrentPost(postData);
          setStatus(`Imported "${file.name}"`, 'success');
          resolve(true);
        } catch (err) {
          setStatus(`Could not import: ${err.message}`, 'error');
          resolve(false);
        }
      };
      reader.onerror = () => {
        setStatus('Could not read that file.', 'error');
        resolve(false);
      };
      reader.readAsText(file);
    });
  }

  function setStatus(msg, type = 'info') {
    if (typeof document === 'undefined') return;
    const bar = document.getElementById('studio-status-bar');
    if (!bar) return;
    bar.textContent = msg;
    bar.className = `studio-status status-${type}`;
    if (type === 'success' || type === 'info') {
      setTimeout(() => {
        if (bar.textContent === msg) { bar.textContent = ''; bar.className = 'studio-status'; }
      }, 4500);
    } else if (type === 'error') {
      setTimeout(() => {
        if (bar.textContent === msg) { bar.textContent = ''; bar.className = 'studio-status'; }
      }, 9000);
    }
  }

  function formatMarkdown(text) {
    if (!text) return '';
    let html = escapeHtml(text);
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    html = html.replace(/`(.*?)`/g, '<code>$1</code>');
    return html;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[c]);
  }

  // Export module for browser and test environments
  const StudioAPI = {
    init,
    loadPreset,
    loadPostBySlug,
    setCurrentPost,
    addBlock,
    removeBlock,
    moveBlock,
    cloneBlock,
    getCurrentPost: () => currentPost,
    downloadCanonicalJson,
    copyCanonicalJson,
    saveToSupabase,
    queuePublish,
    resolvePublishSourcePath,
    getCapabilities,
    getReadiness,
    maxStatusFor,
    setPostStatus,
    setLedgerItem,
    setContentType,
    setPreviewMedium,
    contentTypeOf,
    STATUSES,
    LEDGER_ITEMS,
    calculateArticleStats,
    undoDeleteBlock,
    applyFormatting,
    setConstructorMode,
    getConstructorMode: () => constructorMode,
    setMagazinePart,
    getIsMagazinePart: () => isMagazinePart,
    applyCanonicalSection,
    getManagedIssues: () => managedIssues,
    getActiveIssue: () => activeIssue,
    setActiveIssue: (issue) => { activeIssue = issue; },
    openIssueModal,
    saveIssueFromModal,
    getArticlesForIssue,
    ISSUE_FLAGSHIPS,
    LANGUAGES,
    DESKS,
    LEVELS,
    FORMATS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = StudioAPI;
  } else {
    window.CosyEditor = StudioAPI;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})();
