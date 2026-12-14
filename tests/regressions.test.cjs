const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

test('NCMDS document graph, routes, cache, QMD and AI policy', async () => {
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
  config.export.qmd = { ...config.export.qmd, enabled: true, default_format: 'html' };
  fs.writeFileSync(path.join(tmp, 'config/config.yaml'), yaml.dump(config));
  fs.mkdirSync(path.join(docs, 'assets'));
  fs.writeFileSync(path.join(docs, 'assets/pixel.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mMAAQAABQABDQottAAAAABJRU5ErkJggg==', 'base64'));
  fs.writeFileSync(path.join(docs, '01-index.md'), '# Start\n[Later](02-guide.md#setup)\n[Duplicate](02-guide.md#setup-1)\n[Missing](missing.md)\n[Self](#start)\n![Pixel](assets/pixel.png)\n\n<script>window.unsafe = true</script>\n\n\x60\x60\x60javascript\nconst answer = 42;\n\x60\x60\x60\n');
  fs.writeFileSync(path.join(docs, '02-guide.md'), '---\ntitle: Guide\n---\n# Guide\n## Setup\n## Setup\n');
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
    assert.equal((await get('/')).status, 200);
    let graph = await (await get('/api/insights')).json();
    assert.equal(graph.pages, 2);
    assert.equal(graph.incoming_counts['02-guide'], 1);
    assert.equal(graph.incoming_counts['01-index'], 0);
    assert.equal(graph.broken_links.length, 1);
    assert.equal(graph.broken_links[0].href, 'missing.md');
    assert.equal((await get('/docs/secret')).status, 404);
    assert.equal((await get('/docs/..%2Fdocs-other%2Fsecret')).status, 404);
    const page = await (await get('/docs/01-index')).text();
    assert.match(page, /href="\/docs\/02-guide#setup"/);
    assert.match(page, /src="\/docs-assets\/assets\/pixel.png"/);
    assert.doesNotMatch(page, /<script>window\.unsafe/);
    assert.match(page, /&lt;script&gt;window\.unsafe/);
    assert.match(page, /class="hljs language-javascript"/);
    assert.match(page, /--background-color: #0c1425/);
    assert.match(page, /id="ttsButton"/);
    assert.match(page, /id="ai-chat-toggle"/);
    assert.match(page, /aria-controls="ai-chat-window"/);
    assert.doesNotMatch(page, /cdnjs\.cloudflare\.com/);
    assert.equal((await get('/docs-assets/assets/pixel.png')).status, 200);
    assert.equal((await get('/docs-assets/..%2Fdocs-other%2Fsecret.md')).status, 404);
    const guide = await (await get('/docs/02-guide')).text();
    assert.match(guide, /id="setup-1"/);
    assert.match(guide, /href="#setup-1"/);
    const qmd = await (await get('/export/qmd/all')).text();
    assert.match(qmd, /format: html/);
    assert.doesNotMatch(qmd, /title: Guide/);
    assert.equal((qmd.match(/^---$/gm) || []).length, 2);
    const archive = await get('/export/qmd/bundle');
    assert.equal(archive.status, 200);
    const { unzipSync, strFromU8 } = require('fflate');
    const files = unzipSync(new Uint8Array(await archive.arrayBuffer()));
    assert.ok(files['assets/docs/assets/pixel.png']);
    const portable = strFromU8(files['Test_documentation.qmd']);
    assert.match(portable, /\[Later\]\(#doc-[a-f0-9]+-[a-f0-9]+\)/);
    assert.match(portable, /!\[Pixel\]\(assets\/docs\/assets\/pixel.png\)/);
    assert.match(portable, /\{#doc-[a-f0-9]+-[a-f0-9]+\}/);
    assert.doesNotMatch(portable, /\[Later\]\(02-guide\.md/);
    fs.writeFileSync(path.join(docs, '04-new.md'), '# New\n');
    assert.equal((await get('/docs/04-new')).status, 200);
    fs.unlinkSync(path.join(docs, '04-new.md'));
    fs.renameSync(path.join(docs, '02-guide.md'), path.join(docs, '03-renamed.md'));
    graph = await (await get('/api/insights')).json();
    assert.equal(graph.pages, 2);
    assert.equal(graph.broken_links.length, 3);
    fs.unlinkSync(path.join(docs, '03-renamed.md'));
    graph = await (await get('/api/insights')).json();
    assert.equal(graph.pages, 1);
    const denied = await fetch(base + '/api/ai-chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'test', page_content: 'test', model: 'not-allowed' })
    });
    assert.equal(denied.status, 400);
  } finally {
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
