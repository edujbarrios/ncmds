const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');

test('static export reuses rendering, supports a base path and excludes secrets', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ncmds-static-'));
  const cli = path.join(root, 'bin/ncmds.cjs');
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: temp, encoding: 'utf8' });
  try {
    assert.equal(run('init', path.join(temp, 'project')).status, 0);
    const cwd = path.join(temp, 'project');
    const build = (...args) => spawnSync(process.execPath, [cli, 'build', ...args], { cwd, encoding: 'utf8' });
    fs.appendFileSync(path.join(cwd, 'config/config.yaml'), '\nai_chat:\n  enabled: true\n  api_key: SECRET_TEST_KEY\nsite_url: https://example.com\n');
    fs.writeFileSync(path.join(cwd, 'docs/01-index.md'), '# Welcome\n[Setup](02-getting-started.md#example)\n![Image](picture.png)');
    fs.writeFileSync(path.join(cwd, 'docs/picture.png'), 'pixel');
    fs.writeFileSync(path.join(cwd, 'docs/private.txt'), 'not public');
    const result = build('--static', '--base-path', '/manual');
    assert.equal(result.status, 0, result.stderr);
    const out = path.join(cwd, 'dist/site');
    const html = fs.readFileSync(path.join(out, 'docs/01-index/index.html'), 'utf8');
    assert.match(html, /href="\/manual\/docs\/02-getting-started\/#example"/);
    assert.match(html, /src="\/manual\/docs-assets\/picture.png"/);
    assert.match(html, /ncmds-static-search" content="\/manual\/search-index.json"/);
    assert.doesNotMatch(html, /SECRET_TEST_KEY|id="ai-chat-toggle"/);
    assert.equal(fs.existsSync(path.join(out,'docs-assets/private.txt')), false);
    assert.equal(fs.existsSync(path.join(out,'docs-assets/picture.png')), true);
    assert.equal(fs.existsSync(path.join(out,'static/search.js')), true);
    assert.match(fs.readFileSync(path.join(out,'sitemap.xml'),'utf8'), /https:\/\/example.com\/manual\/docs\/01-index\//);
    const index = JSON.parse(fs.readFileSync(path.join(out,'search-index.json'),'utf8'));
    assert.equal(index[0].url, '/manual/docs/01-index/');
    assert.equal(index.length, 2);
    assert.equal(build('--static', '--base-path', '/../bad').status, 1);
    assert.equal(fs.existsSync(path.join(out,'index.html')), true);
    const hybrid = build('--hybrid');
    assert.equal(hybrid.status, 0, hybrid.stderr);
    assert.match(fs.readFileSync(path.join(out,'docs/01-index/index.html'),'utf8'), /id="ai-chat-toggle"/);
    fs.unlinkSync(path.join(out, '.ncmds-static'));
    assert.equal(build('--static').status, 1);
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
});
