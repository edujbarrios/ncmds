const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

test('NCMDS document graph, routes, cache and AI policy', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ncmds-test-'));
  const originalCwd = process.cwd();
  const docs = path.join(tmp, 'docs');
  fs.mkdirSync(docs);
  fs.cpSync(path.join(root, 'templates'), path.join(tmp, 'templates'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'config'));
  const yaml = require('js-yaml');
  const config = yaml.load(fs.readFileSync(path.join(root, 'config/config.yaml'), 'utf8'));
  config.site_name = 'Test';
  config.theme.toggle_enabled = true;
  config.ai_chat = { ...config.ai_chat, enabled: true, api_key: 'test-key', api_url: 'https://example.invalid/v1/chat/completions', model: 'test-model', allowed_models: ['test-model'] };
  fs.writeFileSync(path.join(tmp, 'config/config.yaml'), yaml.dump(config));
  fs.mkdirSync(path.join(docs, 'assets'));
  fs.writeFileSync(path.join(docs, 'assets/pixel.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mMAAQAABQABDQottAAAAABJRU5ErkJggg==', 'base64'));
  fs.writeFileSync(path.join(docs, '01-index.md'), '# Start\n[Later](02-guide.md#setup)\n[Duplicate](02-guide.md#setup-1)\n[Missing](missing.md)\n[Self](#start)\n![Pixel](assets/pixel.png)\n\n<script>window.unsafe = true</script>\n\n\x60\x60\x60javascript\nconst answer = 42;\n\x60\x60\x60\n');
  fs.writeFileSync(path.join(docs, '02-guide.md'), '---\ntitle: Guide\n---\n# Guide\n## Setup\n## Setup\n');
  fs.writeFileSync(path.join(docs,'03-draft.md'), '---\ndraft: true\n---\n# Draft\nprivate draft phrase');
  fs.mkdirSync(path.join(docs,'.hidden'));
  fs.writeFileSync(path.join(docs,'.hidden/private.md'),'# Hidden\nprivate hidden phrase');
  fs.mkdirSync(path.join(tmp, 'docs-other'));
  fs.writeFileSync(path.join(tmp, 'docs-other/secret.md'), '# Secret');
  fs.symlinkSync(path.join(tmp, 'docs-other/secret.md'), path.join(docs, 'secret.md'));
  let server;
  try {
    process.chdir(tmp);
    const app = require(path.join(root, 'dist/src/app.js')).default;
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const base = 'http://127.0.0.1:' + server.address().port;
    const get = async (url) => fetch(base + url);
    const homepage = await get('/');
    assert.equal(homepage.status, 200);
    const home = await homepage.text();
    assert.match(home, /class="hero-brand"/);
    assert.match(home, /src="\/static\/images\/ncmds-wordmark.svg"/);
    assert.match(home, /rel="icon" href="\/static\/images\/ncmds-mark.svg"/);
    let graph = await (await get('/api/insights')).json();
    assert.equal(graph.pages, 2);
    assert.equal(graph.incoming_counts['02-guide'], 1);
    assert.equal(graph.incoming_counts['01-index'], 0);
    assert.equal(graph.broken_links.length, 1);
    assert.equal(graph.broken_links[0].href, 'missing.md');
    assert.equal(graph.health.pages, 2);
    assert.ok(graph.health.score >= 0 && graph.health.score < 100);
    assert.ok(graph.health.issues.some(issue => issue.path === '01-index' && issue.severity === 'error'));
    assert.deepEqual(graph.graph.edges, [{ source:'01-index', target:'02-guide' }]);
    assert.equal(graph.graph.nodes.length, 2);
    assert.equal((await get('/docs/secret')).status, 404);
    assert.equal((await get('/docs/03-draft')).status, 404);
    assert.equal((await get('/docs/.hidden/private')).status, 404);
    assert.equal((await get('/docs/guide/')).status, 200);
    assert.equal((await (await get('/api/search?q=private')).json()).results.length, 0);
    assert.equal((await get('/docs/..%2Fdocs-other%2Fsecret')).status, 404);
    const report = require(path.join(root, 'dist/src/app.js')).checkDocumentation();
    assert.equal(report.errors.length, 1);
    assert.match(report.errors[0].message, /missing/);
    const { spawnSync } = require('node:child_process');
    const check = () => spawnSync(process.execPath, [path.join(root, 'bin/ncmds.cjs'), 'check', '--json'], { cwd: tmp, encoding: 'utf8' });
    const invalid = check();
    assert.equal(invalid.status, 1, invalid.stderr);
    assert.deepEqual(JSON.parse(invalid.stdout).errors, report.errors);
    const initialSearch = await (await get('/api/search?q=Setup')).json();
    assert.equal(initialSearch.results[0].path, '02-guide');
    assert.equal((await get('/api/search?limit=2junk&q=Setup')).status, 400);
    const page = await (await get('/docs/01-index')).text();
    assert.match(page, /href="\/docs\/02-guide#setup"/);
    assert.match(page, /src="\/docs-assets\/assets\/pixel.png"/);
    assert.doesNotMatch(page, /<script>window\.unsafe/);
    assert.match(page, /&lt;script&gt;window\.unsafe/);
    assert.match(page, /class="hljs language-javascript"/);
    assert.match(page, /--background-color: #0c1425/);
    assert.match(page, /rel="icon" href="\/static\/images\/ncmds-mark.svg"/);
    assert.match(page, /src="\/static\/images\/ncmds-mark.svg"/);
    assert.match(page, /id="ttsButton"/);
    assert.match(page, /id="ai-chat-toggle"/);
    assert.match(page, /aria-controls="ai-chat-window"/);
    assert.doesNotMatch(page, /cdnjs\.cloudflare\.com/);
    assert.equal((await get('/docs-assets/assets/pixel.png')).status, 200);
    assert.equal((await get('/docs-assets/..%2Fdocs-other%2Fsecret.md')).status, 404);
    const guide = await (await get('/docs/02-guide')).text();
    assert.match(guide, /id="setup-1"/);
    assert.match(guide, /href="#setup-1"/);
    assert.doesNotMatch(page, /Export Documentation|QMD only|exportAllToQMD/);
    for (const route of ['/export/config', '/export/qmd/all', '/export/qmd/bundle']) {
      assert.equal((await get(route)).status, 404);
    }
    fs.writeFileSync(path.join(docs, '04-new.md'), '# New\n');
    assert.equal((await get('/docs/04-new')).status, 200);
    fs.unlinkSync(path.join(docs, '04-new.md'));
    fs.writeFileSync(path.join(docs,'99-first.md'),'---\norder: 0\n---\n# First\n![Missing image](does-not-exist.png)');
    const first = await fetch(base + '/docs',{redirect:'manual'});
    assert.equal(first.headers.get('location'),'/docs/99-first');
    assert.ok(require(path.join(root, 'dist/src/app.js')).checkDocumentation().errors.some(e => /Local image is missing/.test(e.message)));
    // Adding or removing an asset must refresh the health report even when no Markdown changes.
    const missingImage=path.join(docs,'does-not-exist.png');
    fs.copyFileSync(path.join(docs,'assets/pixel.png'),missingImage);
    graph=await (await get('/api/insights')).json();
    assert.ok(!graph.broken_links.some(link=>link.href==='does-not-exist.png'));
    fs.unlinkSync(missingImage);
    graph=await (await get('/api/insights')).json();
    assert.ok(graph.broken_links.some(link=>link.href==='does-not-exist.png'));
    fs.unlinkSync(path.join(docs, '99-first.md'));
    fs.renameSync(path.join(docs, '02-guide.md'), path.join(docs, '03-renamed.md'));
    graph = await (await get('/api/insights')).json();
    assert.equal(graph.pages, 2);
    assert.equal(graph.broken_links.length, 3);
    fs.writeFileSync(path.join(tmp,'config/redirects.json'),JSON.stringify({'02-guide':'03-renamed','guide':'03-renamed'}));
    graph = await (await get('/api/insights')).json();
    assert.equal(graph.broken_links.length,1);
    const redirect = await fetch(base+'/docs/02-guide?ref=old',{redirect:'manual'});
    assert.equal(redirect.status,308);
    assert.equal(redirect.headers.get('location'),'/docs/03-renamed?ref=old');
    assert.equal((await get('/docs/guide')).status,200);
    fs.unlinkSync(path.join(docs, '03-renamed.md'));
    graph = await (await get('/api/insights')).json();
    assert.equal(graph.pages, 1);
    assert.ok((await (await get('/api/search?q=Setup')).json()).results.every(result => result.path === '01-index'));
    const unusual = path.join(docs, '10-a # b.md');
    fs.writeFileSync(unusual, '---\ntitle: [broken\n---\n\x60\x60\x60sh\n# Fake heading\n\x60\x60\x60\n# Real heading\nUnique phrase\n');
    const unusualSearch = await (await get('/api/search?q=Unique%20phrase')).json();
    assert.equal(unusualSearch.results[0].url, '/docs/10-a%20%23%20b');
    assert.equal(unusualSearch.results[0].title, 'Real heading');
    const unusualPage = await get(unusualSearch.results[0].url);
    assert.equal(unusualPage.status, 200);
    const unusualHtml = await unusualPage.text();
    assert.match(unusualHtml, /href="\/docs\/10-a%20%23%20b" class="nav-link active" aria-current="page"/);
    assert.match(unusualHtml, /<title>Real heading - Test<\/title>/);
    assert.ok(require(path.join(root, 'dist/src/app.js')).checkDocumentation().errors.some(e => e.file === '10-a # b.md' && /Invalid YAML/.test(e.message)));
    fs.writeFileSync(unusual, '# Updated heading\nAnother phrase');
    assert.equal((await (await get('/api/search?q=Unique%20phrase')).json()).results.length, 0);
    assert.equal((await (await get('/api/search?q=Another%20phrase')).json()).results[0].title, 'Updated heading');
    fs.unlinkSync(unusual);
    fs.writeFileSync(path.join(docs, '01-index.md'), '# Start\nValid documentation.');
    const valid = check();
    assert.equal(valid.status, 0, valid.stderr);
    assert.equal(JSON.parse(valid.stdout).errors.length, 0);
    const denied = await fetch(base + '/api/ai-chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'test', page_content: 'test', model: 'not-allowed' })
    });
    assert.equal(denied.status, 400);
    fs.writeFileSync(path.join(docs, '10-auth.md'), '# API\n## Authentication\nUse TOKEN123 for authentication.');
    const nativeFetch = globalThis.fetch;
    let providerCalls = 0;
    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith('https://example.invalid/')) {
        providerCalls++;
        const body = JSON.parse(init.body);
        assert.match(JSON.stringify(body), /TOKEN123/);
        assert.doesNotMatch(JSON.stringify(body), /CLIENT_INJECTED_TEXT/);
        return Response.json({choices:[{message:{content:'Use the token [1]'}}]});
      }
      return nativeFetch(url, init);
    };
    try {
      const response = await fetch(base + '/api/ai-chat', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ question:'Authentication token', page_path:'01-index', page_content:'CLIENT_INJECTED_TEXT', model:'test-model' }) });
      assert.equal(response.status, 200);
      const answer = await response.json();
      assert.equal(answer.sources[0].url, '/docs/10-auth#authentication');
      assert.equal(answer.answer, 'Use the token [1]');
      const missing = await fetch(base + '/api/ai-chat', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ question:'unrelatedxyz', model:'test-model', stream:true }) });
      const events = (await missing.text()).trim().split('\n').map(JSON.parse);
      assert.deepEqual(events[0].sources, []);
      assert.equal(events.at(-1).type, 'done');
      assert.equal(providerCalls, 1);
    } finally { globalThis.fetch = nativeFetch; }

  } finally {
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
