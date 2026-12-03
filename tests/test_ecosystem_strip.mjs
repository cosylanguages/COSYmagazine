import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const SKIP_DIRS = new Set(['.git', 'node_modules', 'tests', 'dev']);

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) out.push(...walk(p));
    } else if (e.name.endsWith('.html')) {
      out.push(p);
    }
  }
  return out;
}

// Pages that carry the injected shell (`<nav id="cosy-nav">`) must also mount the shared strip.
const shellPages = walk(ROOT).filter((f) => fs.readFileSync(f, 'utf-8').includes('<nav id="cosy-nav"></nav>'));

test('every shell page mounts the shared ecosystem strip', () => {
  assert.ok(shellPages.length > 0, 'expected magazine pages using the injected shell');
  const missing = shellPages.filter((f) => !fs.readFileSync(f, 'utf-8').includes('data-ecosystem-strip'));
  assert.deepEqual(missing, [], 'pages missing the ecosystem strip mount');
});

test('the strip mount identifies the host as COSYmagazine and loads the component', () => {
  for (const f of shellPages) {
    const html = fs.readFileSync(f, 'utf-8');
    assert.match(html, /<div data-ecosystem-strip data-self="magazine"><\/div>/, `${f}: wrong mount`);
    assert.match(html, /ecosystem-strip\.js/, `${f}: missing component script`);
    assert.match(html, /ecosystem-strip\.css/, `${f}: missing component stylesheet`);
  }
});

test('the magazine shell exposes one ecosystem trigger in the top bar', () => {
  const shell = fs.readFileSync(path.join(ROOT, 'js', 'shell.js'), 'utf-8');
  const navStart = shell.indexOf('class="bn-links"');
  const navEnd = shell.indexOf('</nav>', navStart);
  assert.ok(navStart > -1 && navEnd > navStart, 'expected the top-bar nav template');
  const nav = shell.slice(navStart, navEnd);

  assert.match(nav, /data-ecosystem-links/, 'the top bar must mount the shared trigger');
  assert.match(nav, /data-i18n="nav\.podcast"/, 'the magazine keeps its own Podcast link');
  assert.doesNotMatch(nav, /data-i18n="nav\.(courses|practice|tools|games|events)"/,
    'ecosystem destinations belong in the panel and footer, not beside the trigger');
});

test('every content dictionary labels the ecosystem trigger', () => {
  for (const lang of ['en', 'fr', 'it', 'ru', 'el', 'es', 'de', 'pt', 'br', 'hy', 'ka', 'tt', 'ba', 'cv']) {
    const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'js', 'i18n', `${lang}.json`), 'utf-8'));
    assert.ok(dict.nav && dict.nav.ecosystem, `${lang}: missing nav.ecosystem`);
  }
});

test('article pages mount the trigger in the gazette masthead', () => {
  const template = fs.readFileSync(path.join(ROOT, 'scripts', 'build', 'lib', 'post-page.js'), 'utf-8');
  assert.match(template, /gazette-masthead-links[\s\S]*data-ecosystem-links/,
    'the article masthead must carry the shared ecosystem trigger');
});

test('the ecosystem trigger is folded behind the COSYmagazine brand', () => {
  const shell = fs.readFileSync(path.join(ROOT, 'js', 'shell.js'), 'utf-8');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'shell.css'), 'utf-8');
  assert.ok(shell.includes('COSY<b>magazine</b>'), 'the top bar must name the publication COSYmagazine');
  assert.ok(shell.includes('bindEcosystemReveal'), 'the shell must bind the brand reveal');
  assert.ok(css.includes('.bn-eco, .gazette-eco { display: none; }'), 'the trigger starts folded');
  assert.ok(css.includes('.bn.eco-open .bn-eco'), 'the top-bar trigger opens with the brand');
});
