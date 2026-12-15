#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const yaml = require('js-yaml');
const root = path.resolve(__dirname, '..');
const source = 'git+https://github.com/edujbarrios/ncmds.git#main';
const [command, arg, ...rest] = process.argv.slice(2);
function write(dir, file, content) {
  const target = path.join(dir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, { flag: 'wx' });
}
function prepare(dir) {
  const runtime = path.join(dir, 'ncmds-runtime');
  if (fs.existsSync(runtime) && fs.lstatSync(runtime).isSymbolicLink()) throw Error('Refusing to overwrite a symlink');
  fs.mkdirSync(runtime, { recursive: true });
  for (const name of ['templates', 'static']) {
    const dest = path.join(runtime, name);
    if (fs.existsSync(dest) && fs.lstatSync(dest).isSymbolicLink()) throw Error('Refusing to overwrite a symlink');
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(path.join(root, name), dest, { recursive: true, filter: p => !p.endsWith('.ts') });
  }
}
function init(dir, dependency) {
  if (fs.existsSync(dir) && (fs.lstatSync(dir).isSymbolicLink() || !fs.statSync(dir).isDirectory() || fs.readdirSync(dir).length)) throw Error('Target directory must be an empty directory, not a symlink');
  fs.mkdirSync(dir, { recursive: true });
  const title = path.basename(dir).replace(/[-_]+/g, ' ').trim() || 'My Documentation';
  const name = path.basename(dir).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'my-docs';
  const config = yaml.load(fs.readFileSync(path.join(root, 'config/config.yaml'), 'utf8'));
  Object.assign(config, { site_name: title, author: 'Your team', description: 'Documentation for ' + title });
  config.logo = { ...config.logo, type: 'text', text: name.slice(0, 2).toUpperCase(), image_path: '', image_alt: title, favicon_path: '' };
  config.hero = { ...config.hero, logo_path: '', logo_alt: '', project_name: title, tagline: 'Welcome to ' + title, description: 'Write your documentation in Markdown.', badge: { enabled: false }, cards: { enabled: false }, features: [], buttons: [{ text: 'Read the docs', url: '/docs/01-index', icon: 'book', style: 'primary' }] };
  config.footer = { links: [{ title: 'Documentation', items: [{ text: 'Home', url: '/' }, { text: 'Getting started', url: '/docs/01-index' }] }] };
  config.directories = { docs: 'docs', templates: 'ncmds-runtime/templates', static: 'ncmds-runtime/static' };
  config.markdown = { allow_html: false };
  config.ai_chat = { ...config.ai_chat, enabled: false, api_key: '${LLM7_API_KEY}' };
  // New sites use a short theme configuration; presets provide the full palettes.
  config.theme = { preset: config.theme.preset || 'navy', default: 'dark', toggle_enabled: true };
  config.text_to_speech = { ...config.text_to_speech, enabled: true };
  config.export.qmd.project_name = '';
  write(dir, 'package.json', JSON.stringify({ name, version: '0.1.0', private: true, scripts: { dev: 'ncmds dev', build: 'ncmds build', start: 'ncmds start', check: 'ncmds check' }, dependencies: { ncmds: dependency }, engines: { node: '>=22' } }, null, 2) + '\n');
  write(dir, 'config/config.yaml', yaml.dump(config, { lineWidth: 100 }));
  write(dir, 'docs/01-index.md', '# Welcome\n\nThis is your documentation. Edit this file to get started.\n\n[Next: Getting started](02-getting-started.md)\n');
  write(dir, 'docs/02-getting-started.md', '# Getting started\n\nAdd Markdown files to the docs folder.\n\n## Example\n\n\`\`\`javascript\nconsole.log("Hello, documentation!");\n\`\`\`\n');
  write(dir, 'public/.gitkeep', '');
  write(dir, 'api/index.js', "module.exports = require('ncmds').default;\n");
  write(dir, 'vercel.json', JSON.stringify({ version: 2, framework: null, buildCommand: 'npm run build', routes: [{ src: '/(.*)', dest: '/api/index.js' }], functions: { 'api/index.js': { maxDuration: 10, includeFiles: '{docs/**,config/**,public/**,ncmds-runtime/**}' } } }, null, 2) + '\n');
  write(dir, '.gitignore', 'node_modules/\nncmds-runtime/\n.vercel/\n.env\n.env.*\n!.env.example\n');
  write(dir, '.env.example', '# Optional: enable AI in config/config.yaml first.\nLLM7_API_KEY=\n');
  write(dir, 'README.md', '# ' + title + '\n\nRun npm install, then npm run dev. Edit docs/ and config/config.yaml. Add assets to public/ (served at /static/). Push this project to GitHub and import it in Vercel with Framework Preset Other. Commit package-lock.json. No fork of NCMDS is needed.\n');
  console.log('Created ' + dir + '\n  cd ' + JSON.stringify(dir) + '\n  npm install\n  npm run dev\nOpen http://localhost:5000');
}
try {
  if (command === 'init') {
    if (!arg) throw Error('Usage: ncmds init <directory> [--package-source <source>]');
    if (rest.length && (rest.length !== 2 || rest[0] !== '--package-source' || !rest[1])) throw Error('Invalid options');
    init(path.resolve(arg), rest[1] || source);
  } else if (command === 'check') {
    if (arg && arg !== '--json' || rest.length) throw Error('Usage: ncmds check [--json]');
    if (!fs.existsSync(path.join(process.cwd(), 'config/config.yaml'))) throw Error('Run this inside an NCMDS project');
    const report = require(path.join(root, 'dist/src/app.js')).checkDocumentation();
    if (arg === '--json') console.log(JSON.stringify(report, null, 2));
    else {
      console.log('Checked ' + report.pages + ' Markdown pages.');
      for (const error of report.errors) console.log(error.file + ': ' + error.message);
      console.log(report.errors.length + ' errors; ' + report.orphan_docs.length + ' orphan pages.');
    }
    process.exitCode = report.errors.length ? 1 : 0;
  } else if (command === 'build' || command === 'dev' || command === 'start') {
    const cwd = process.cwd();
    const options = [arg, ...rest].filter(value => value !== undefined);
    const env = { ...process.env };
    if (command === 'build' && options.length) throw Error('Usage: ncmds build');
    while (options.length) {
      const flag = options.shift();
      const value = options.shift();
      if (flag === '--port' && value && /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535) env.PORT = value;
      else if (flag === '--host' && value && /^(?:localhost|[a-zA-Z0-9.:-]+)$/.test(value)) env.HOST = value;
      else throw Error('Usage: ncmds ' + command + ' [--port 1-65535] [--host localhost]');
    }
    if (!fs.existsSync(path.join(cwd, 'config/config.yaml'))) throw Error('Run this inside an NCMDS project');
    prepare(cwd);
    if (command !== 'build') {
      const result = spawnSync(process.execPath, [path.join(root, 'dist/src/server.js')], { cwd, env, stdio: 'inherit' });
      if (result.error) throw result.error;
      process.exitCode = result.status ?? 1;
    } else console.log('NCMDS runtime prepared for deployment.');
  } else if (command === '--version' || command === '-v') console.log(require('../package.json').version);
  else if (!command || command === '--help' || command === '-h') console.log('NCMDS: init <directory> [--package-source <source>] | dev/start [--port <port>] [--host <host>] | build | check [--json] | --version');
  else throw Error('Unknown command: ' + command + '. Run ncmds --help.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
