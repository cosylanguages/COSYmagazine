import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import { createServer } from 'http';

let port: number;
let server: any;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const safePath = path.normalize(req.url?.split('?')[0] || '/').replace(/^(\.\.[\/\\])+/, '');
    const filePath = path.join(process.cwd(), safePath);

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
    }
  });
  await new Promise<void>((resolve) => server.listen(0, () => {
    port = server.address().port;
    resolve();
  }));
});

test.afterAll(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test.describe('COSYmagazine Newsstand & Flipbook Reader Interactive E2E Suite', () => {
  test('Desktop (1280x720): Newsstand shelf, lead cover, keyboard flip, deep links, TOC & reduced motion', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. Open the newsstand and confirm the hero furniture renders
    await page.goto(`http://localhost:${port}/index.html`);
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.ns-kicker').first()).toHaveText('COSYmagazine');
    await expect(page.locator('#ns-hero-lead .ns-hero-art')).toBeVisible();

    // 2. The featured lead cover links to an article
    const leadLink = page.locator('#ns-hero-lead .ns-hero-art');
    await expect(leadLink).toBeVisible();
    await leadLink.click();
    await page.waitForURL(/\.html/);
    await page.waitForSelector('.post-full-content');

    // The article masthead carries the ecosystem entry; the dock stays hidden.
    // The entry is intentionally revealed when the reader reaches for the masthead.
    await page.locator('.gazette-masthead').hover();
    await expect(page.locator('.gazette-masthead-links [data-ecosystem-trigger]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.cosy-eco-dock')).toBeHidden();

    // 3. Flipbook loads on a spread and flips with the keyboard.
    // Use a long-form article so the assertion does not depend on the length of today's lead.
    await page.goto(`http://localhost:${port}/replace-very-50-stronger-adjectives.html`);
    await page.waitForSelector('.post-full-content');
    const indicator = page.locator('.flipbook-indicator');
    await expect(indicator).toContainText('PAGE 1');
    await page.keyboard.press('ArrowRight');
    await expect(indicator).toContainText('PAGE 3');
    await page.keyboard.press('ArrowLeft');
    await expect(indicator).toContainText('PAGE 1');

    // 4. Table of Contents popover navigates and syncs the deep link
    await page.locator('.magazine-contents-trigger').click();
    await expect(page.locator('#magazine-contents-menu')).not.toHaveAttribute('hidden', '');
    await page.locator('.contents-item-btn[data-page="3"]').click();
    await page.waitForTimeout(200);
    expect(page.url()).toContain('#page-3');
    await expect(indicator).toContainText('PAGE 3');

    // 5. Deep link resolves directly
    await page.goto(`http://localhost:${port}/replace-very-50-stronger-adjectives.html#page-3`);
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.flipbook-indicator')).toContainText('PAGE 3');

    // 6. Toggle between flat scroll and flipbook spread modes
    const modeToggle = page.locator('.flipbook-mode-toggle');
    await modeToggle.click();
    await expect(page.locator('.post-full-content')).toHaveClass(/scroll-mode/);
    await modeToggle.click();
    await expect(page.locator('.post-full-content')).toHaveClass(/flipbook-mode/);

    // 7. Reduced motion preference must not break flipping
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.flipbook-indicator')).toContainText(/PAGE \d/);
  });

  test('Mobile (390x844): Touch navigation and localized flipbook furniture', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // French page: furniture and counter are localized
    await page.goto(`http://localhost:${port}/replace-very-50-stronger-adjectives-fr.html`);
    await page.waitForLoadState('domcontentloaded');
    const frIndicator = page.locator('.flipbook-indicator');
    await expect(frIndicator).toContainText('PAGE 1 SUR');

    // Article pages keep the ecosystem entry in the gazette masthead, revealed on hover
    await page.locator('.gazette-masthead').hover();
    const ecoTrigger = page.locator('.gazette-masthead-links [data-ecosystem-trigger]');
    await expect(ecoTrigger).toBeVisible({ timeout: 10000 });
    await expect(ecoTrigger).toContainText('Écosystème');
    await expect(page.locator('.cosy-eco-dock')).toBeHidden();

    // Dog-ear turn control advances the spread
    const dogEar = page.locator('.dog-ear-next').first();
    await expect(dogEar).toBeVisible();
    await dogEar.click();
    await page.waitForTimeout(300);
    await expect(frIndicator).not.toContainText('PAGE 1 SUR');

    // Russian page counter is localized
    await page.goto(`http://localhost:${port}/replace-very-50-stronger-adjectives-ru.html`);
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.flipbook-indicator')).toContainText('СТРАНИЦА 1 ИЗ');

    // Greek page counter is localized
    await page.goto(`http://localhost:${port}/replace-very-50-stronger-adjectives-el.html`);
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.flipbook-indicator')).toContainText('ΣΕΛΙΔΑ 1 ΑΠΟ');
  });

  test('Homepage is a story feed; the issues live on their own page', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`http://localhost:${port}/index.html`);
    await page.waitForLoadState('domcontentloaded');

    // The feed lists free articles straight away
    const cards = page.locator('#ns-grid .ns-card');
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThan(0);
    await expect(page.locator('#ns-hero-rail .ns-rail-item').first()).toBeVisible();

    // The ecosystem is one top-bar entry, not a second floating navigation.
    // It stays folded behind the publication name until the reader reaches for it.
    await page.locator('.bn-brand').first().hover();
    const ecoTrigger = page.locator('.bn-links [data-ecosystem-trigger]');
    await expect(ecoTrigger).toBeVisible({ timeout: 10000 });
    await expect(ecoTrigger).toContainText('Ecosystem');
    await expect(page.locator('.cosy-eco-dock')).toBeHidden();
    await ecoTrigger.focus();
    await page.keyboard.press('ArrowDown');
    const ecoPanel = page.locator('.cosy-eco-panel.open');
    await expect(ecoPanel).toBeVisible();
    await expect(ecoPanel.locator('.cosy-eco-card[data-key="magazine"]')).toHaveCount(0);
    await expect(ecoPanel.locator('.cosy-eco-card').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(ecoPanel).toHaveCount(0);

    // Desk filter narrows the feed
    await page.locator('#ns-desks .ns-chip').nth(1).click();
    await page.waitForTimeout(200);
    expect(await page.locator('#ns-grid .ns-card').count()).toBeGreaterThan(0);

    // Issues are a separate product, reached from the magazine promo
    await page.locator('#ns-magazine .ns-mag-cover').click();
    await page.waitForURL(/issues-catalog\.html/);
    await expect(page.locator('.cat-issue').first()).toBeVisible();
  });
});
