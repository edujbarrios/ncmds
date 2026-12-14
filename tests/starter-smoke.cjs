const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

test('packaged starter serves an independent site and interactive UI offline', async () => {
  const project = process.env.NCMDS_STARTER_DIR;
  assert.ok(project, 'NCMDS_STARTER_DIR is required');
  process.chdir(project);
  const app = require(path.join(project, 'api/index.js'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    assert.equal((await fetch(origin + '/')).status, 200);
    assert.equal((await fetch(origin + '/static/vendor/highlight/atom-one-dark.min.css')).status, 200);
    assert.equal((await fetch(origin + '/api/ai-chat/status').then(r => r.json())).enabled, false);
    assert.equal((await fetch(origin + '/api/insights').then(r => r.json())).pages, 2);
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
    await page.goto(origin + '/docs/01-index');
    await page.getByRole('heading', { name: 'Welcome', exact: true }).waitFor();
    await page.getByRole('link', { name: 'Next: Getting started' }).click();
    await page.waitForURL('**/docs/02-getting-started');
    await page.locator('code.hljs.language-javascript').waitFor();
    await page.locator('#themeToggle').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.locator('#searchInput').fill('Welcome');
    await page.locator('.search-result-item').first().waitFor();
    await page.locator('.search-result-item').first().click();
    await page.waitForURL('**/docs/01-index');
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    assert.ok(fs.existsSync(path.join(project, 'ncmds-runtime/templates/layout.html')));
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
