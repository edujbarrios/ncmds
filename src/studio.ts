import express, { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import yaml from 'js-yaml';
import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import { markdownCallouts } from './callouts';
import { slugify } from './slug';
import { studioGit } from './studio-git';
import { readRedirects, retargetRedirects } from './redirects';
import { resolveTheme } from './theme';
import { settingsModel, patchSettings } from './studio-settings';

const engine = path.resolve(__dirname, '../..');
const MAX_DOC = 2 * 1024 * 1024;
const MAX_IMAGE = 5 * 1024 * 1024;
const metadataKeys = ['title', 'tags', 'difficulty', 'owner', 'writer', 'order', 'draft', 'description'] as const;
const md = new MarkdownIt({ html: false, linkify: true }).use(markdownCallouts).use(anchor, { slugify });
const digest = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
class StudioError extends Error { constructor(public status: number, message: string) { super(message); } }

function relativePath(value: unknown, extension?: string): string {
  if (typeof value !== 'string' || value.length > 500 || !value || value.includes('\\') || /[\u0000-\u001f]/.test(value) || /[:*?"<>|]/.test(value) ||
    value.split('/').some(part => !part || part === '.' || part === '..' || part.startsWith('.'))) throw new StudioError(400, 'Invalid project-relative path');
  if (extension && !value.endsWith(extension)) throw new StudioError(400, 'Markdown files must end in ' + extension);
  return value;
}
// Reject symlinks in every existing component. All writes stay in the selected project.
function safePath(root: string, relative: string, createParents = false): string {
  const segments = relativePath(relative).split('/');
  let current = root;
  if (fs.lstatSync(root).isSymbolicLink()) throw new StudioError(403, 'Symlink directories are not supported');
  for (let i = 0; i < segments.length; i++) {
    current = path.join(current, segments[i]);
    let stat: fs.Stats | undefined;
    try { stat = fs.lstatSync(current); } catch (error: any) { if (error.code !== 'ENOENT') throw error; }
    if (stat?.isSymbolicLink()) throw new StudioError(403, 'Symlink paths are not supported');
    if (i < segments.length - 1) {
      if (stat && !stat.isDirectory()) throw new StudioError(400, 'Parent is not a directory');
      if (!stat && createParents) fs.mkdirSync(current);
    }
  }
  return current;
}
function entries(root: string): string[] {
  const result: string[] = [];
  if (!fs.existsSync(root)) return result;
  function walk(dir: string, prefix: string) {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      if (item.name.startsWith('.') || item.isSymbolicLink()) continue;
      const relative = prefix + item.name;
      if (item.isDirectory()) walk(path.join(dir, item.name), relative + '/');
      else if (item.isFile() && item.name.endsWith('.md')) result.push(relative);
    }
  }
  walk(root, '');
  return result.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
function readText(file: string): string {
  if (!fs.existsSync(file)) throw new StudioError(404, 'File not found');
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_DOC) throw new StudioError(400, 'File is not a supported text document');
  return fs.readFileSync(file, 'utf8');
}
function writeAtomic(file: string, value: string, mode?:number) {
  const temp = path.join(path.dirname(file), '.ncmds-' + crypto.randomBytes(8).toString('hex'));
  try { fs.writeFileSync(temp, value, { flag: 'wx', ...(mode===undefined?{}:{mode}) }); fs.renameSync(temp, file); }
  finally { fs.rmSync(temp, { force: true }); }
}
function requireVersion(raw: string, version: unknown) {
  if (typeof version !== 'string' || version !== digest(raw)) throw new StudioError(409, 'The file changed on disk. Reload before saving.');
}
function parseDocument(raw: string): { metadata: Record<string, any>; content: string; error: boolean } {
  const match = raw.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m);
  if (!match || match.index !== 0) return { metadata: {} as Record<string, any>, content: raw, error: false };
  try {
    const data = yaml.load(match[1], { schema: yaml.JSON_SCHEMA });
    if (data != null && (typeof data !== 'object' || Array.isArray(data))) throw new Error();
    return { metadata: (data ?? {}) as Record<string, any>, content: raw.slice(match[0].length), error: false };
  } catch { return { metadata: {}, content: raw, error: true }; }
}
function configMapping(raw: string): Record<string, any> {
  const value = yaml.load(raw, { schema: yaml.JSON_SCHEMA });
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new StudioError(400, 'Configuration must be a YAML mapping');
  return value as Record<string, any>;
}
function boundedString(value: unknown, limit: number, name: string) {
  if (typeof value !== 'string' || value.length > limit) throw new StudioError(400, 'Invalid ' + name);
  return value;
}

export function createStudioApp(projectDirectory: string, token: string) {
  const project = fs.realpathSync(projectDirectory);
  const configFile = safePath(project, 'config/config.yaml');
  const initialConfig = configMapping(readText(configFile));
  const docs = safePath(project, relativePath(initialConfig.directories?.docs ?? 'docs'), true);
  fs.mkdirSync(docs, { recursive: true });
  const publicDir = safePath(project, 'public', true);
  fs.mkdirSync(publicDir, { recursive: true });
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    // Loopback only, plus host/origin validation against DNS rebinding.
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host ?? '')) { res.sendStatus(403); return; }
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) { res.sendStatus(403); return; }
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self' about:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'" });
    next();
  });
  app.use('/api', (req, res, next) => {
    const supplied = Buffer.from(req.headers.authorization ?? '');
    const expected = Buffer.from('Bearer ' + token);
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) { res.status(401).json({ error: 'Invalid Studio session' }); return; }
    next();
  });
  app.use('/api', express.json({ limit: '8mb' }));
  const fileFor = (value: unknown, parents = false) => safePath(docs, relativePath(value, '.md'), parents);
  const docResponse = (name: string) => {
    const raw = readText(fileFor(name));
    const parsed = parseDocument(raw);
    const metadata = Object.fromEntries(metadataKeys.filter(key => Object.hasOwn(parsed.metadata, key)).map(key => [key, parsed.metadata[key]]));
    return { path: name, raw, metadata, metadataError: parsed.error, version: digest(raw) };
  };

  app.get('/api/documents', (_req, res) => res.json({ documents: entries(docs) }));
  app.get('/api/document', (req, res) => res.json(docResponse(relativePath(req.query.path, '.md'))));
  app.post('/api/document', (req, res) => {
    const name = relativePath(req.body?.path, '.md');
    const file = fileFor(name, true);
    if (fs.existsSync(file)) throw new StudioError(409, 'Document already exists');
    const content = boundedString(req.body?.raw ?? '# New document\n', MAX_DOC, 'Markdown');
    if (Buffer.byteLength(content) > MAX_DOC) throw new StudioError(400,'Markdown is too large');
    fs.writeFileSync(file, content, { flag: 'wx' });
    res.status(201).json(docResponse(name));
  });
  app.put('/api/document', (req, res) => {
    const name = relativePath(req.body?.path, '.md');
    const file = fileFor(name);
    requireVersion(readText(file), req.body?.version);
    let raw = boundedString(req.body?.raw, MAX_DOC, 'Markdown');
    if (req.body?.metadata !== undefined) {
      const parsed = parseDocument(raw);
      if (parsed.error || !req.body.metadata || typeof req.body.metadata !== 'object' || Array.isArray(req.body.metadata)) throw new StudioError(400, 'Fix the YAML frontmatter before editing metadata');
      const metadata = { ...parsed.metadata };
      for (const key of metadataKeys) {
        if (!Object.hasOwn(req.body.metadata, key)) continue;
        const value = req.body.metadata[key];
        if (key === 'draft') {
          if (typeof value !== 'boolean') throw new StudioError(400, 'Invalid draft setting');
          if (value) metadata.draft = true; else delete metadata.draft;
        } else if (value === '' || value === null) delete metadata[key];
        else if (key === 'order') {
          if (!Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 99999) throw new StudioError(400, 'Invalid order');
          metadata[key] = Number(value);
        } else if (key === 'tags') metadata.tags = boundedString(value, 500, 'tags').split(',').map(tag => tag.trim()).filter(Boolean);
        else metadata[key] = boundedString(value, 300, key);
      }
      raw = Object.keys(metadata).length ? '---\n' + yaml.dump(metadata, { lineWidth: 100 }) + '---\n' + parsed.content : parsed.content;
    }
    if (Buffer.byteLength(raw) > MAX_DOC) throw new StudioError(400,'Markdown is too large');
    writeAtomic(file, raw);
    res.json(docResponse(name));
  });
  app.post('/api/document/move', (req, res) => {
    const from = relativePath(req.body?.path, '.md');
    const to = relativePath(req.body?.destination, '.md');
    const source = fileFor(from);
    const raw = readText(source);
    requireVersion(raw, req.body?.version);
    const parsed = parseDocument(raw);
    // Relative outgoing references need a source-aware migration. Refuse an unsafe
    // cross-directory move rather than silently publishing broken links or images.
    if (path.posix.dirname(from) !== path.posix.dirname(to)) {
      const relativeHref = (href: string) => Boolean(href) && !/^(?:[\/#?]|[a-z][a-z0-9+.-]*:)/i.test(href);
      const tokens = md.parse(parsed.content, {});
      const hasRelative = tokens.some(token => (token.children ?? []).some(child => {
        const href = child.type === 'image' ? child.attrGet('src') : child.type === 'link_open' ? child.attrGet('href') : null;
        return href !== null && relativeHref(href);
      }));
      if (parsed.error || hasRelative || /<[^>]+(?:href|src)\s*=/i.test(parsed.content)) {
        throw new StudioError(409, 'Moving across folders could break relative links or images. Convert them to site-root links before moving.');
      }
    }
    const dest = fileFor(to, true);
    if (fs.existsSync(dest)) throw new StudioError(409, 'Destination already exists');
    const redirectsFile = safePath(project, 'config/redirects.json');
    const originalRedirects = fs.existsSync(redirectsFile) ? readText(redirectsFile) : null;
    const fromRoute = from.slice(0, -3), toRoute = to.slice(0, -3);
    const numericAlias = (route: string) => {
      const dir = path.posix.dirname(route), stem = path.posix.basename(route).replace(/^\d+-/, '');
      return dir === '.' ? stem : dir + '/' + stem;
    };
    const previousAlias = numericAlias(fromRoute);
    const docRoutes = entries(docs).map(name => name.slice(0, -3));
    const previousAliases = previousAlias !== fromRoute && !docRoutes.includes(previousAlias) &&
      docRoutes.filter(route => numericAlias(route) === previousAlias).length === 1 ? [previousAlias] : [];
    const nextRedirects = retargetRedirects(readRedirects(redirectsFile), fromRoute, toRoute, previousAliases);
    fs.linkSync(source, dest); // no-overwrite move, even if a file appears concurrently
    let changedRedirects = false;
    try {
      writeAtomic(redirectsFile, JSON.stringify(Object.fromEntries(nextRedirects), null, 2) + '\n');
      changedRedirects = true;
      fs.unlinkSync(source);
    } catch (error) {
      // Restore the original document and redirect map if moving fails.
      if (changedRedirects) {
        if (originalRedirects === null) fs.unlinkSync(redirectsFile);
        else writeAtomic(redirectsFile, originalRedirects);
      }
      fs.unlinkSync(dest);
      throw error;
    }
    res.json(docResponse(to));
  });
  app.delete('/api/document', (req, res) => {
    const file = fileFor(req.body?.path);
    requireVersion(readText(file), req.body?.version);
    fs.unlinkSync(file);
    res.json({ success: true });
  });

  const sourceCheckout = fs.existsSync(path.join(project,'templates','layout.html'));
  function settings() {
    const file = safePath(project,'config/config.yaml');
    const raw = readText(file);
    let semanticIndexPresent=false;
    try {const index=safePath(project,'config/semantic-index.json');semanticIndexPresent=fs.lstatSync(index).isFile();}catch {/* An unavailable index should not block other settings. */}
    return { version:digest(raw), ...settingsModel(configMapping(raw),sourceCheckout), semanticIndexPresent };
  }
  app.get('/api/settings', (_req,res) => res.json(settings()));
  app.put('/api/settings', (req,res) => {
    const file = safePath(project,'config/config.yaml'), raw = readText(file);
    requireVersion(raw,req.body?.version);
    let changes = req.body?.changes;
    if (changes===undefined) {
      // Compatibility with the original local settings dialog.
      const legacy=req.body??{};
      changes={};
      for (const [key,value] of Object.entries({site_name:legacy.site_name,author:legacy.author,description:legacy.description,'theme.preset':legacy.preset,'theme.default':legacy.mode})) if(value!==undefined)changes[key]=value;
      for (const key of ['search','sidebar','toc','insights','backlinks','reading_preferences']) if(Object.hasOwn(legacy.sections??{},key)) changes['sections.'+key]=legacy.sections[key];
    }
    let next:string;
    try {next=patchSettings(raw,changes,sourceCheckout);}
    catch(error) {throw new StudioError(400,error instanceof Error?error.message:'Invalid settings');}
    if (Buffer.byteLength(next)>MAX_DOC) throw new StudioError(400,'Configuration is too large');
    if (next!==raw) {
      const mode=fs.statSync(file).mode & 0o777;
      // Preserve restrictive permissions where the YAML stores local credentials.
      writeAtomic(file,next,mode);
    }
    res.json(settings());
  });

  const imageTypes: Record<string, string> = { '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.bmp':'image/bmp' };
  app.post('/api/image', (req, res) => {
    const name = relativePath(req.body?.name);
    if (name.includes('/')) throw new StudioError(400, 'Use an image filename');
    const extension = path.extname(name).toLowerCase();
    if (!Object.hasOwn(imageTypes, extension)) throw new StudioError(400, 'Use a PNG, JPEG, GIF, WebP, AVIF or BMP image');
    const encoded = boundedString(req.body?.data, Math.ceil(MAX_IMAGE / 3) * 4, 'image');
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) throw new StudioError(400, 'Invalid image encoding');
    const data = Buffer.from(encoded, 'base64');
    if (!data.length || data.length > MAX_IMAGE) throw new StudioError(400, 'Image exceeds 5 MB');
    const target = safePath(publicDir, 'images/' + name, true);
    if (fs.existsSync(target)) throw new StudioError(409, 'Image already exists');
    fs.writeFileSync(target, data, { flag: 'wx' });
    res.status(201).json({ url: '/static/images/' + encodeURIComponent(name) });
  });

  app.post('/api/blocks', (req, res) => {
    const raw = boundedString(req.body?.raw, MAX_DOC, 'Markdown');
    const parsed = parseDocument(raw);
    if (parsed.error) throw new StudioError(400, 'Fix frontmatter in Markdown mode before using visual blocks.');
    const content = parsed.content, offset = raw.length - content.length;
    const offsets = [0];
    for (let i = 0; i < content.length; i++) if (content[i] === '\n') offsets.push(i + 1);
    const starts = new Map<number, string>();
    for (const token of md.parse(content, {})) {
      if (token.level !== 0 || !token.map) continue;
      const start = offsets[token.map[0]];
      if (start !== undefined && !starts.has(start)) starts.set(start, token.type.replace(/_open$/, ''));
    }
    const ordered = [...starts.keys()].sort((a,b) => a-b);
    if (content.trim() && !ordered.length) { ordered.push(0); starts.set(0, 'markdown'); }
    const prefix = raw.slice(0, offset + (ordered[0] ?? content.length));
    const blocks = ordered.map((start, i) => ({ type: starts.get(start), raw: content.slice(start, ordered[i+1] ?? content.length) }));
    if (blocks.length > 500) throw new StudioError(400, 'This document has too many visual blocks. Use Markdown mode.');
    res.json({ prefix, blocks });
  });

  const publisher = studioGit(project, docs);
  let gitBusy = false;
  app.get('/api/git', async (_req, res) => res.json(await publisher.status()));
  for (const action of ['commit','push'] as const) {
    app.post('/api/git/' + action, async (req, res) => {
      if (gitBusy) throw new StudioError(409, 'Git operation already running');
      gitBusy = true;
      try {
        res.json(action === 'commit'
          ? await publisher.commit(req.body?.branch, req.body?.files, req.body?.message)
          : await publisher.push(req.body?.branch, req.body?.confirmed));
      } catch (error) {
        throw new StudioError(400, error instanceof Error ? error.message : 'Git operation failed');
      } finally { gitBusy = false; }
    });
  }

  app.post('/api/preview', (req, res) => {
    const name = relativePath(req.body?.path ?? 'preview.md', '.md');
    const raw = boundedString(req.body?.raw, MAX_DOC, 'Markdown');
    const parsed = parseDocument(raw);
    const config = configMapping(readText(configFile));
    const theme = resolveTheme({ preset: 'navy', ...config.theme });
    const palette = theme.default === 'light' ? theme.light : theme.dark;
    const tokens = md.parse(parsed.content, {});
    for (const token of tokens) for (const child of token.children ?? []) {
      if (child.type !== 'image') continue;
      const href = child.attrGet('src') ?? '';
      try {
        const uri = decodeURIComponent(href.split(/[?#]/)[0]);
        const root = uri.startsWith('/static/') ? publicDir : docs;
        const relative = uri.startsWith('/static/') ? uri.slice(8) : path.posix.normalize(path.posix.join(path.posix.dirname(name), uri));
        const type = imageTypes[path.extname(relative).toLowerCase()];
        if (!type || /^(https?:|\/\/|data:)/i.test(uri)) throw new Error();
        const file = safePath(root, relative);
        if (!fs.statSync(file).isFile() || fs.statSync(file).size > MAX_IMAGE) throw new Error();
        child.attrSet('src', 'data:' + type + ';base64,' + fs.readFileSync(file).toString('base64'));
      } catch { child.attrSet('src', ''); }
    }
    res.json({ html: md.renderer.render(tokens, md.options, {}), palette });
  });

  let building = false;
  app.post('/api/build', async (req, res) => {
    if (building) { res.status(409).json({ error: 'A build is already running' }); return; }
    const mode = req.body?.mode === 'index' ? 'index' : req.body?.mode === 'check' ? 'check' : req.body?.mode === 'hybrid' ? 'hybrid' : req.body?.mode === 'static' ? 'static' : '';
    if (!mode) throw new StudioError(400, 'Unknown build mode');
    if(mode==='index'&&req.body?.confirmed!==true)throw new StudioError(400,'Confirm semantic indexing before making provider requests');
    building = true;
    try {
      const args = mode === 'check' || mode === 'index' ? [mode] : ['build', '--' + mode];
      const result = await new Promise<{status:number; output:string}>((resolve, reject) => {
        const child = spawn(process.execPath, [path.join(engine,'bin/ncmds.cjs'), ...args], { cwd: project, windowsHide: true });
        let output = '';
        const append = (data: Buffer) => { output = (output + data.toString()).slice(-20000); };
        child.stdout.on('data', append); child.stderr.on('data', append);
        const timer = setTimeout(() => child.kill(), mode==='index'?16*60*1000:120000);
        child.once('error', error => { clearTimeout(timer); reject(error); });
        child.once('close', code => { clearTimeout(timer); resolve({ status: code ?? 1, output }); });
      });
      res.status(result.status === 0 ? 200 : 422).json(result);
    } finally { building = false; }
  });
  app.use('/api', (_req,res) => res.sendStatus(404));
  app.use(express.static(path.join(engine,'studio'), { dotfiles:'deny', index:'index.html' }));
  app.use((error: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = error instanceof StudioError ? error.status : error?.status === 413 ? 413 : error?.code === 'EEXIST' ? 409 : 400;
    res.status(status).json({ error: error instanceof StudioError ? error.message : 'Project operation failed. Check the file or configuration.' });
  });
  return app;
}

export function startStudio(port = 5001, project = process.cwd()) {
  const token = crypto.randomBytes(32).toString('hex');
  const app = createStudioApp(project, token);
  const server = app.listen(port, '127.0.0.1', () => {
    console.log('NCMDS Studio — open http://127.0.0.1:' + port + '/#' + token);
    console.log('Studio is local only. Stop with Ctrl+C.');
  });
  return server;
}
