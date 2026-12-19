/**
 * Fills the bottom white space of a printed edition with a small line ornament.
 *
 * Articles run on, so an article that ends early leaves the rest of its sheet empty
 * until the next mast can fit. Those sheets read as drafts. This pass finds the empty
 * band above the folio and stamps one ornament in it — a cat, a dog, a matryoshka, a
 * baguette, a pizza, a column, a teacup — chosen by page number so a rebuild is stable.
 *
 *   node scripts/ops/ornament-issue-pdf.mjs                     # all three editions
 *   node scripts/ops/ornament-issue-pdf.mjs --file x.pdf --dry  # report only
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ORNAMENT_DIR = path.join(ROOT, 'images/illustrations/ornaments/png');
const ORNAMENTS = ['cat', 'dog', 'matryoshka', 'baguette', 'pizza', 'column', 'teacup'];

// Page furniture bounds in PDF points, from the A4-plus edition grid (612 x 859).
const BODY_TOP = 795;
const BODY_BOTTOM = 62;
const MIN_GAP_HEIGHT = 140;
const MIN_GAP_WIDTH = 300;
const MAX_ORNAMENT_HEIGHT = 160;
const OPACITY = 0.5;
const MARKER = 'COSYOrnaments';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry');
const fileArg = args.indexOf('--file') >= 0 ? args[args.indexOf('--file') + 1] : null;
const editions = fileArg
  ? [fileArg]
  : ['ru', 'en', 'fr'].map((lang) => `private-issues/cosymagazine-2027.01-${lang}.pdf`);

/**
 * Page-space rects of every painted image and stroked/filled path, so a photo, a ruled
 * notes page or a tinted panel is never mistaken for white space. Full-page fills are the
 * paper itself and are dropped.
 */
async function furnitureRects(page) {
  const ops = await page.getOperatorList();
  const rects = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  let fill = [0, 0, 0];
  let background = null;
  const stack = [];
  const mul = (m, n) => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5]
  ];
  for (let i = 0; i < ops.fnArray.length; i += 1) {
    const fn = ops.fnArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.transform) ctm = mul(ctm, ops.argsArray[i]);
    else if (fn === OPS.setFillRGBColor || fn === OPS.setFillColorN) fill = toRgb(ops.argsArray[i]) || fill;
    else if (fn === OPS.setFillGray) fill = [ops.argsArray[i][0], ops.argsArray[i][0], ops.argsArray[i][0]];
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      rects.push(transformRect(ctm, [0, 0, 1, 1]));
    } else if (fn === OPS.constructPath) {
      const box = ops.argsArray[i][2];
      if (box) rects.push({ ...transformRect(ctm, [box[0], box[1], box[2], box[3]]), fill });
    }
  }
  const pageArea = page.view[2] * page.view[3];
  const small = [];
  for (const rect of rects) {
    if ((rect.x1 - rect.x0) * (rect.y1 - rect.y0) >= pageArea * 0.7) {
      // The topmost full-page fill is the paper a reader actually sees.
      background = rect.fill || fill;
    } else small.push(rect);
  }
  small.background = background || fill;
  return small;
}

function toRgb(arg) {
  if (Array.isArray(arg)) {
    if (typeof arg[0] === 'string') return toRgb(arg[0]);
    return arg.slice(0, 3).map(Number);
  }
  if (typeof arg === 'string' && arg.startsWith('#')) {
    const hex = arg.slice(1);
    const parts = hex.length === 3 ? [...hex].map((c) => c + c) : hex.match(/../g) || [];
    if (parts.length < 3) return null;
    return parts.slice(0, 3).map((c) => parseInt(c, 16) / 255);
  }
  return null;
}

function transformRect(ctm, box) {
  const [a, b, c, d, e, f] = ctm;
  const xs = [box[0], box[2]].flatMap((x) => [e + a * x + c * box[1], e + a * x + c * box[3]]);
  const ys = [box[1], box[3]].flatMap((y) => [f + b * box[0] + d * y, f + b * box[2] + d * y]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Largest vertical band inside the body area that no text or image touches. */
function biggestGap(occupied) {
  const bands = occupied
    .filter((r) => r.y1 > BODY_BOTTOM && r.y0 < BODY_TOP)
    .map((r) => ({ y0: Math.max(r.y0, BODY_BOTTOM), y1: Math.min(r.y1, BODY_TOP) }))
    .sort((a, b) => a.y0 - b.y0);
  let cursor = BODY_BOTTOM;
  let best = null;
  for (const band of bands) {
    if (band.y0 - cursor >= MIN_GAP_HEIGHT) {
      const height = band.y0 - cursor;
      if (!best || height > best.height) best = { y0: cursor, y1: band.y0, height };
    }
    cursor = Math.max(cursor, band.y1);
  }
  if (BODY_TOP - cursor >= MIN_GAP_HEIGHT) {
    const height = BODY_TOP - cursor;
    if (!best || height > best.height) best = { y0: cursor, y1: BODY_TOP, height };
  }
  return best;
}

async function analyse(page) {
  const [text, furniture] = await Promise.all([page.getTextContent(), furnitureRects(page)]);
  const occupied = furniture.map((r) => ({ ...r, kind: 'furniture' }));
  const xs = [];
  for (const item of text.items) {
    if (!item.str.trim()) continue;
    const x = item.transform[4];
    const y = item.transform[5];
    const w = item.width || 0;
    const h = item.height || 8;
    occupied.push({ x0: x, x1: x + w, y0: y, y1: y + h, kind: 'text' });
    if (y > BODY_BOTTOM && y < BODY_TOP) xs.push([x, x + w]);
  }
  // Display pages — the cover, the dark pull quote, a zone divider — carry a handful of
  // words by design. Their white space is the layout, so they keep it.
  if (text.items.filter((i) => i.str.trim()).length < 25) return null;
  const gap = biggestGap(occupied);
  if (!gap) return null;
  const width = xs.length ? Math.max(...xs.map((p) => p[1])) - Math.min(...xs.map((p) => p[0])) : 0;
  const centre = xs.length
    ? (Math.max(...xs.map((p) => p[1])) + Math.min(...xs.map((p) => p[0]))) / 2
    : page.view[2] / 2;
  return { gap, width, centre };
}

const report = [];

for (const rel of editions) {
  const file = path.isAbsolute(rel) ? rel : path.join(ROOT, rel);
  if (!fs.existsSync(file)) {
    console.warn(`skip (missing): ${rel}`);
    continue;
  }
  const bytes = fs.readFileSync(file);
  const doc = await PDFDocument.load(bytes);
  if (doc.getKeywords()?.includes(MARKER)) {
    console.log(`${rel}: already ornamented, skipping`);
    continue;
  }

  const pdf = await getDocument({ data: new Uint8Array(bytes), standardFontDataUrl: undefined }).promise;
  const picks = [];
  for (let n = 1; n <= pdf.numPages; n += 1) {
    if (n === 1 || n === pdf.numPages) continue;
    const page = await pdf.getPage(n);
    const found = await analyse(page);
    if (!found) continue;
    if (found.gap.height < MIN_GAP_HEIGHT || found.width < MIN_GAP_WIDTH) continue;
    // Only the foot of a sheet: a gap under a zone opener is deliberate, not a hole.
    if (found.gap.y0 > 150) continue;
    picks.push({ page: n, ...found });
  }
  console.log(`${rel}: ${picks.length} page(s) to ornament`);
  for (const pick of picks) {
    console.log(`  p${pick.page} gap ${Math.round(pick.gap.height)}pt at y${Math.round(pick.gap.y0)}–${Math.round(pick.gap.y1)}, column ${Math.round(pick.width)}pt`);
  }
  report.push({ rel, picks });
  if (dryRun) continue;

  for (const [index, pick] of picks.entries()) {
    const name = ORNAMENTS[index % ORNAMENTS.length];
    const png = await doc.embedPng(fs.readFileSync(path.join(ORNAMENT_DIR, `${name}.png`)));
    const height = Math.min(MAX_ORNAMENT_HEIGHT, Math.max(95, pick.gap.height * 0.45));
    const page = doc.getPage(pick.page - 1);
    page.drawImage(png, {
      x: pick.centre - height / 2,
      y: pick.gap.y0 + (pick.gap.height - height) * 0.55,
      width: height,
      height,
      opacity: OPACITY
    });
  }
  doc.setKeywords([MARKER, 'COSYmagazine']);
  doc.setProducer('COSYmagazine issue build');
  fs.writeFileSync(file, await doc.save());
  console.log(`${rel}: written`);
}
