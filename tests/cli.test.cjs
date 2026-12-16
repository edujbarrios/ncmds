const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const cli = path.join(root, 'bin/ncmds.cjs');
const run = (args, cwd = root) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });

test('CLI validates commands and refuses to overwrite user projects', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ncmds-cli-'));
  try {
    assert.equal(run(['--help']).status, 0);
    assert.equal(run(['--version']).stdout.trim(), require('../package.json').version);
    assert.equal(run(['unknown-command']).status, 1);
    assert.equal(run(['dev', '--port', '99999']).status, 1);
    assert.equal(run(['dev', '--port', '12junk']).status, 1);
    assert.equal(run(['start', '--host']).status, 1);
    assert.equal(run(['build', '--port', '8080']).status, 1);
    const project = path.join(temp, 'my-docs');
    assert.equal(run(['init', project, '--package-source', 'file:test.tgz']).status, 0);
    const pkg = JSON.parse(fs.readFileSync(path.join(project, 'package.json'), 'utf8'));
    assert.equal(pkg.dependencies.ncmds, 'file:test.tgz');
    assert.equal(pkg.scripts.dev, 'ncmds dev');
    const config = require('js-yaml').load(fs.readFileSync(path.join(project, 'config/config.yaml'), 'utf8'));
    assert.deepEqual(Object.keys(config), ['site_name', 'author', 'description']);
    const resolved = spawnSync(process.execPath, ['-e', 'console.log(JSON.stringify(require(' + JSON.stringify(path.join(root, 'dist/src/app.js')) + ').config))'], { cwd: project, encoding: 'utf8' });
    assert.equal(resolved.status, 0, resolved.stderr);
    const effective = JSON.parse(resolved.stdout);
    assert.equal(effective.markdown.allow_html, false);
    assert.equal(effective.logo.image_path, '');
    assert.equal(effective.hero.logo_path, '');
    assert.equal(effective.hero.project_name, config.site_name);
    assert.equal(effective.ai_chat.enabled, false);
    assert.equal(effective.directories.docs, 'docs');
    assert.equal(effective.directories.templates, 'ncmds-runtime/templates');
    assert.equal(effective.theme.preset, 'navy');
    const before = fs.readFileSync(path.join(project, 'docs/01-index.md'), 'utf8');
    assert.equal(run(['init', project]).status, 1);
    assert.equal(fs.readFileSync(path.join(project, 'docs/01-index.md'), 'utf8'), before);
    if (process.platform !== 'win32') {
      const empty = path.join(temp, 'empty');
      fs.mkdirSync(empty);
      const link = path.join(temp, 'linked');
      fs.symlinkSync(empty, link);
      assert.equal(run(['init', link]).status, 1);
      assert.deepEqual(fs.readdirSync(empty), []);
    }
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});
test('official branding is self-contained SVG', () => {
  for (const name of ['ncmds-mark.svg', 'ncmds-wordmark.svg']) {
    const svg = fs.readFileSync(path.join(root, 'static/images', name), 'utf8');
    assert.match(svg, /<svg [^>]+viewBox=/);
    assert.doesNotMatch(svg, /<script|<image|<foreignObject|href=/i);
  }
});

test('brand assets use white surfaces and black marks', () => {
  for (const name of ['ncmds-mark.svg','ncmds-wordmark.svg']) {
    const svg = fs.readFileSync(path.join(root,'static/images',name),'utf8');
    assert.match(svg,/fill="#ffffff"/);
    assert.match(svg,/(fill|stroke)="#111111"/);
    assert.doesNotMatch(svg,/#2563eb|#5285e8|#93c5fd/i);
  }
});
