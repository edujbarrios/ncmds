const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

test('packaged starter serves an independent site and interactive UI offline', async () => {
  const project = process.env.NCMDS_STARTER_DIR;
  assert.ok(project, 'NCMDS_STARTER_DIR is required');
  process.chdir(project);
  fs.mkdirSync(path.join(project, 'docs', 'guides', 'advanced'), { recursive: true });
  fs.writeFileSync(path.join(project, 'docs/guides/advanced/01-api.md'), '# API guide\n\n## Authentication\n\nTokens and keys.\n\n![Example diagram](pixel.png)\n');
  fs.writeFileSync(path.join(project, 'docs/guides/advanced/pixel.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mMAAQAABQABDQottAAAAABJRU5ErkJggg==', 'base64'));
  const app = require(path.join(project, 'api/index.js'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    assert.equal((await fetch(origin + '/')).status, 200);
    assert.equal((await fetch(origin + '/static/vendor/highlight/atom-one-dark.min.css')).status, 200);
    assert.equal((await fetch(origin + '/api/ai-chat/status').then(r => r.json())).enabled, false);
    assert.equal((await fetch(origin + '/api/insights').then(r => r.json())).pages, 3);
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    const external = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      if (route.request().url().startsWith(origin + '/')) return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    await page.goto(origin + '/');
    const title = page.locator('h1.hero-title');
    await title.waitFor({ state: 'visible' });
    assert.equal(await title.evaluate(el => getComputedStyle(el).opacity), '1');
    assert.equal(await page.locator('.hero-brand').count(), 0);
    assert.equal(await page.locator('link[rel="icon"]').count(), 0);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await title.evaluate(el => el.getBoundingClientRect().top >= document.querySelector('.site-header').getBoundingClientRect().bottom));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(origin + '/docs/01-index');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--background-color').trim()), '#0c1425');
    assert.equal(await page.locator('#ai-chat-toggle').count(), 0);
    assert.equal(await page.locator('#ttsButton').count(), 1);
    assert.equal(await page.locator('#ttsButton').getAttribute('aria-pressed'), 'false');
    await page.getByRole('heading', { name: 'Welcome', exact: true }).waitFor();
    await page.getByRole('link', { name: 'Next: Getting started' }).click();
    await page.waitForURL('**/docs/02-getting-started');
    await page.locator('code.hljs.language-javascript').waitFor();
    await page.locator('.code-wrap-button').click();
    assert.equal(await page.locator('.code-wrap-button').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.code-block-wrapper.code-wrap').count(), 1);
    await page.locator('.code-wrap-button').click();
    assert.equal(await page.locator('.code-block-wrapper.code-wrap').count(), 0);
    assert.equal(await page.locator('h2#example .heading-permalink').getAttribute('href'), '#example');
    await page.locator('#navFilter').fill('API guide');
    await page.locator('#navTree a', { hasText: 'API guide' }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('#navFilterStatus').innerText(), '1 page');
    await page.locator('#navTree a', { hasText: 'API guide' }).click();
    await page.waitForURL('**/docs/guides/advanced/01-api');
    assert.equal(await page.locator('.doc-breadcrumbs li[aria-current="page"]').innerText(), 'API guide');
    assert.equal(await page.locator('#navTree details[open]').count(), 2);
    await page.locator('#readingMode').click();
    assert.equal(await page.locator('#readingMode').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#sidebar').isVisible(), false);
    await page.reload();
    assert.equal(await page.locator('#readingMode').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#readingMode').getAttribute('aria-pressed'), 'false');
    await page.locator('.image-zoom').click();
    assert.equal(await page.locator('dialog.image-viewer').isVisible(), true);
    assert.equal(await page.locator('.image-viewer img').getAttribute('alt'), 'Example diagram');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('dialog.image-viewer').isVisible(), false);
    assert.equal(await page.locator('.image-zoom').evaluate(el => el === document.activeElement), true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.mobile-toc summary').click();
    await page.locator('.mobile-toc a[href="#authentication"]').click();
    assert.equal(await page.locator('.mobile-toc').getAttribute('open'), null);
    assert.equal(new URL(page.url()).hash, '#authentication');
    await page.locator('.mobile-menu-toggle').click();
    assert.equal(await page.locator('.mobile-menu-toggle').getAttribute('aria-expanded'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.mobile-menu-toggle').getAttribute('aria-expanded'), 'false');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(origin + '/docs/02-getting-started');
    await page.locator('#themeToggle').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    // A delayed obsolete request must not replace the results of a newer query.
    await page.route('**/api/search?*', async route => {
      const q = new URL(route.request().url()).searchParams.get('q');
      if (q === 'obsolete') {
        await new Promise(resolve => setTimeout(resolve, 900));
        try { await route.fulfill({ json: { results: [{ title: 'OBSOLETE', url: '/docs/02-getting-started' }] } }); } catch {}
      } else await route.continue();
    });
    const obsolete = page.waitForRequest(req => new URL(req.url()).searchParams.get('q') === 'obsolete');
    await page.locator('#searchInput').fill('obsolete');
    await obsolete;
    await page.locator('#searchInput').fill('Welcome');
    await page.locator('.search-result-item').first().waitFor();
    await page.waitForTimeout(1000);
    assert.equal(await page.getByText('OBSOLETE', { exact: true }).count(), 0);
    assert.equal(await page.locator('#searchInput').getAttribute('aria-expanded'), 'true');
    await page.locator('#searchInput').press('ArrowDown');
    assert.equal(await page.locator('#searchInput').getAttribute('aria-activedescendant'), 'searchOption-0');
    assert.equal(await page.locator('#searchOption-0').getAttribute('aria-selected'), 'true');
    await page.locator('#searchInput').press('Enter');
    await page.waitForURL('**/docs/01-index');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.locator('#themeToggle').click();
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    await page.setViewportSize({ width: 390, height: 844 });
    const mobile = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
      controlsFit: [...document.querySelectorAll('.header-nav button')].filter(el => el.getBoundingClientRect().width > 0).every(el => el.getBoundingClientRect().right <= window.innerWidth + 1)
    }));
    assert.ok(mobile.width <= mobile.viewport + 1, JSON.stringify(mobile));
    assert.ok(mobile.controlsFit, JSON.stringify(mobile));
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    assert.ok(fs.existsSync(path.join(project, 'ncmds-runtime/templates/layout.html')));
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
