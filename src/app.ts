import express, { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import nunjucks from 'nunjucks';
import MarkdownIt from 'markdown-it';
import markdownItAnchor from 'markdown-it-anchor';
import hljs from 'highlight.js';
import { resolveTheme } from './theme';
import { markdownCallouts } from './callouts';
import { zipSync, strToU8 } from 'fflate';
import { rewriteQmd, qmdDocumentId, qmdHeadingId } from './qmd';

type Config = Record<string, any>;

type NavItem = {
  title: string;
  path: string;
  file: string;
  order: number;
  tags: string[];
  difficulty: string;
  owner: string;
  writer: string;
};

type DocumentData = {
  html: string;
  plain_text: string;
  metadata: Record<string, any>;
  toc: string;
  path: string;
  tags: string[];
  difficulty: string;
  owner: string;
  writer: string;
  word_count: number;
  reading_time_minutes: number;
  last_updated_display: string;
  last_updated_iso: string;
};

const ROOT_DIR = process.cwd();

const defaultConfig: Config = {
  site_name: 'NCMDS Documentation',
  author: 'edujbarrios',
  description: 'No Code Markdown Sites - Easy documentation builder',
  directories: {
    docs: 'docs',
    static: 'static',
    templates: 'templates'
  }
};

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\p{M}_\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-') || 'section';

function parseFrontMatter(raw: string): { data: Record<string, any>; content: string; error?: string } {
  // Only plain YAML frontmatter is supported. Never dispatch to executable engines.
  const match = raw.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m);
  if (!match || match.index !== 0) return { data: {}, content: raw };
  try {
    const data = yaml.load(match[1], { schema: yaml.JSON_SCHEMA });
    if (data != null && (typeof data !== 'object' || Array.isArray(data))) {
      return { data: {}, content: raw.slice(match[0].length), error: 'Frontmatter must be a YAML mapping' };
    }
    return { data: (data ?? {}) as Record<string, any>, content: raw.slice(match[0].length) };
  } catch (error) {
    const mark = (error as { mark?: { line?: number } }).mark;
    return { data: {}, content: raw.slice(match[0].length), error: 'Invalid YAML frontmatter' + (mark?.line === undefined ? '' : ' at line ' + (mark.line + 2)) };
  }
}

function deepMerge(base: any, update: any): any {
  if (!update || typeof update !== 'object') return base;
  const result = { ...base };
  for (const [key, value] of Object.entries(update)) {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) continue;
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      result[key] &&
      typeof result[key] === 'object' &&
      !Array.isArray(result[key])
    ) {
      result[key] = deepMerge(result[key], value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function resolveEnvVars(value: any): any {
  if (typeof value === 'string') {
    return value.replace(/\$\{([A-Z0-9_]+)\}/gi, (_, name) => process.env[name] ?? '');
  }
  if (Array.isArray(value)) return value.map(resolveEnvVars);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveEnvVars(v)]));
  }
  return value;
}

function loadConfig(): Config {
  const configPath = path.join(ROOT_DIR, 'config', 'config.yaml');
  if (!fs.existsSync(configPath)) return defaultConfig;
  const raw = fs.readFileSync(configPath, 'utf8');
  let parsed: unknown;
  try { parsed = yaml.load(raw, { schema: yaml.JSON_SCHEMA }); }
  catch (error) {
    const mark = (error as { mark?: { line?: number } }).mark;
    throw new Error('Invalid config/config.yaml' + (mark?.line === undefined ? '' : ' at line ' + (mark.line + 1)));
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('config/config.yaml must contain a YAML mapping');
  const resolved = resolveEnvVars(deepMerge(defaultConfig, parsed));
  for (const key of ['docs', 'templates', 'static']) {
    if (typeof resolved.directories?.[key] !== 'string' || !resolved.directories[key].trim()) throw new Error('directories.' + key + ' must be a non-empty path');
  }
  if (resolved.server?.port !== undefined && (!Number.isInteger(resolved.server.port) || resolved.server.port < 0 || resolved.server.port > 65535)) throw new Error('server.port must be an integer between 0 and 65535');
  for (const [section, key] of [['ai_chat', 'enabled'], ['text_to_speech', 'enabled'], ['markdown', 'allow_html'], ['theme', 'toggle_enabled']]) {
    const value = resolved[section]?.[key];
    if (value !== undefined && typeof value !== 'boolean') throw new Error(section + '.' + key + ' must be a boolean');
  }
  return resolved;
}

export const config = loadConfig();
config.theme = resolveTheme(config.theme);
if (process.env.LLM7_API_KEY) {
  config.ai_chat = { ...config.ai_chat, api_key: process.env.LLM7_API_KEY };
}
const md = new MarkdownIt({
  html: config.markdown?.allow_html === true,
  linkify: true,
  highlight: (code, language) => {
    if (config.features?.syntax_highlighting === false) return '';
    const lang = language.trim().toLowerCase();
    if (!lang || !hljs.getLanguage(lang)) return '';
    const highlighted = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    return '<pre><code class="hljs language-' + hljsEscape(lang) + '">' + highlighted + '</code></pre>';
  }
}).use(markdownCallouts).use(markdownItAnchor, { slugify });
function hljsEscape(value: string): string { return value.replace(/[^a-z0-9_+-]/g, ''); }

const docsDir = path.join(ROOT_DIR, config.directories?.docs ?? 'docs');
const templatesDir = path.join(ROOT_DIR, config.directories?.templates ?? 'templates');
const staticDir = path.join(ROOT_DIR, config.directories?.static ?? 'static');

const env = nunjucks.configure(templatesDir, {
  autoescape: true,
  express: undefined,
  noCache: true
});
env.addGlobal('now_year', String(new Date().getFullYear()));
function docUrl(value: string): string {
  return '/docs/' + value.split('/').map(encodeURIComponent).join('/');
}
env.addFilter('doc_url', docUrl);

function firstHeading(markdownText: string, fallback: string): string {
  const tokens = md.parse(markdownText, {});
  const heading = tokens.findIndex(token => token.type === 'heading_open');
  if (heading >= 0) {
    const inline = tokens[heading + 1];
    const title = inline?.children?.filter(token => ['text', 'code_inline'].includes(token.type)).map(token => token.content).join('').trim();
    return title || inline?.content?.trim() || fallback;
  }
  return fallback;
}

function normalizeText(value: any): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function normalizeTags(rawTags: any): string[] {
  const candidates = Array.isArray(rawTags)
    ? rawTags.map((value) => String(value).trim())
    : typeof rawTags === 'string'
      ? rawTags.split(',').map((value) => value.trim())
      : [];
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const tag of candidates) {
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  return tags;
}

function buildDocMetadata(frontMatter: Record<string, any>) {
  const defaultAuthor = normalizeText(config.author);
  const tags = normalizeTags(frontMatter.tags);
  return {
    tags: tags.length ? tags : ['documentation'],
    difficulty: normalizeText(frontMatter.difficulty) || 'general',
    owner: normalizeText(frontMatter.owner) || defaultAuthor,
    writer:
      normalizeText(frontMatter.writer ?? frontMatter.writter ?? frontMatter.author) || defaultAuthor
  };
}

function listMarkdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const result: string[] = [];
  const walk = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        result.push(fullPath);
      }
    }
  };
  walk(dir);
  return result;
}

function buildNavigation(): NavItem[] {
  const nav: NavItem[] = [];
  for (const file of listMarkdownFiles(docsDir)) {
    const safeFile = safeDocumentFile(file);
    if (!safeFile) continue;
    const relative = path.relative(docsDir, file);
    const urlPath = relative.replace(/\\/g, '/').replace(/\.md$/, '');
    const { data, content } = parseFrontMatter(fs.readFileSync(safeFile, 'utf8'));
    const fileStem = path.basename(file, '.md');
    let title = normalizeText((data as any).title) || firstHeading(content, fileStem);
    let order = Number.parseInt(String((data as any).order ?? '999'), 10);
    if (Number.isNaN(order)) order = 999;

    const prefixMatch = fileStem.match(/^(\d+)-/);
    if (prefixMatch) {
      order = Number.parseInt(prefixMatch[1], 10);
      if (title.startsWith(prefixMatch[1])) {
        title = title.slice(prefixMatch[1].length).replace(/^[-\s]+/, '') || title;
      }
    }

    const metadata = buildDocMetadata((data as Record<string, any>) ?? {});
    nav.push({
      title,
      path: urlPath,
      file: relative,
      order,
      tags: metadata.tags,
      difficulty: metadata.difficulty,
      owner: metadata.owner,
      writer: metadata.writer
    });
  }
  nav.sort((a, b) => (a.order - b.order) || a.title.localeCompare(b.title));
  return nav;
}

let navigation = buildNavigation();

type BrokenLink = {
  source: string;
  href: string;
  reason: string;
};

type DocsGraph = {
  fingerprint: string;
  search_text: Map<string, { text: string; lower: string }>;
  diagnostics: { file: string; message: string }[];
  outgoing: Map<string, Set<string>>;
  incoming: Map<string, Set<string>>;
  broken_links: BrokenLink[];
  orphan_docs: string[];
  page_word_count: Map<string, number>;
  page_reading_time_minutes: Map<string, number>;
};

let docsGraphCache: DocsGraph | null = null;

function buildToc(markdownText: string): string {
  const tokens = md.parse(markdownText, {});
  const rows: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type !== 'heading_open' || !['h1', 'h2', 'h3'].includes(token.tag)) continue;
    const id = token.attrGet('id');
    const title = tokens[i + 1]?.content?.trim();
    if (!id || !title) continue;
    rows.push(`<li class="toc-level-${token.tag.slice(1)}"><a href="#${md.utils.escapeHtml(id)}">${md.utils.escapeHtml(title)}</a></li>`);
  }
  return rows.length ? `<ul>${rows.join('')}</ul>` : '';
}

function formatDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function safeDocumentFile(candidate: string): string | null {
  try {
    const root = fs.realpathSync(docsDir);
    const file = fs.realpathSync(candidate);
    const relative = path.relative(root, file);
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) return null;
    return fs.statSync(file).isFile() && path.extname(file) === '.md' ? file : null;
  } catch {
    return null;
  }
}

type LocalImage = { file: string; url: string; archivePath: string };
const imageExtensions = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp']);
function resolveLocalImage(source: string, href: string): LocalImage | null {
  if (isExternalHref(href)) return null;
  let value: string;
  try { value = decodeURIComponent(splitHref(href).pathPart); } catch { return null; }
  const extension = path.posix.extname(value).toLowerCase();
  if (!imageExtensions.has(extension) && !(extension === '.svg' && config.markdown?.allow_html === true)) return null;
  if (value.includes('\\') || value.includes('\0')) return null;
  const isStatic = value.startsWith('/static/');
  const relative = isStatic ? value.slice(8)
    : value.startsWith('/docs-assets/') ? value.slice(13)
    : value.startsWith('/docs/') ? value.slice(6)
    : value.startsWith('/') ? '' : path.posix.join(path.posix.dirname(source), value);
  if (!relative || relative.split('/').some(part => part === '..' || part === '' || part.startsWith('.'))) return null;
  const roots = isStatic ? [path.join(ROOT_DIR, 'public'), staticDir] : [docsDir];
  for (const root of roots) {
    try {
      const actualRoot = fs.realpathSync(root);
      const file = fs.realpathSync(path.join(root, relative));
      const rel = path.relative(actualRoot, file);
      if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel) || !fs.statSync(file).isFile()) continue;
      const encoded = relative.split('/').map(encodeURIComponent).join('/');
      return { file, url: (isStatic ? '/static/' : '/docs-assets/') + encoded, archivePath: 'assets/' + (isStatic ? 'static/' : 'docs/') + relative };
    } catch { /* missing or inaccessible asset */ }
  }
  return null;
}

function resolveDocumentPath(docPath: string): string | null {
  const canonical = canonicalizeDocPath(docPath);
  const item = navigation.find((entry) => entry.path === canonical);
  return item ? safeDocumentFile(path.join(docsDir, item.file)) : null;
}

function canonicalizeDocPath(docPath: string): string {
  if (!docPath || docPath === 'index') {
    return navigation.find((item) => item.path === '01-index')?.path
      ?? navigation.find((item) => item.path === 'index')?.path
      ?? navigation[0]?.path ?? 'index';
  }
  if (navigation.some((item) => item.path === docPath)) return docPath;
  // Preserve numeric-prefix aliases only when they identify a unique document.
  const aliases = navigation.filter((item) => {
    const folder = path.posix.dirname(item.path);
    const stem = path.posix.basename(item.path).replace(/^\d+-/, '');
    return (folder === '.' ? stem : folder + '/' + stem) === docPath;
  });
  return aliases.length === 1 ? aliases[0].path : docPath;
}

function countWords(markdownText: string): number {
  const withoutCodeBlocks = markdownText.replace(/```[\s\S]*?```/g, ' ');
  const withoutInlineCode = withoutCodeBlocks.replace(/`[^`]*`/g, ' ');
  const words = withoutInlineCode
    .replace(/[#>*_[\]()-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.length;
}

function estimateReadingTimeMinutes(wordCount: number): number {
  // 200 wpm baseline; minimum 1 minute for non-empty pages
  if (wordCount <= 0) return 0;
  return Math.max(1, Math.round(wordCount / 200));
}

function getDocument(docPath: string): DocumentData | null {
  const canonicalPath = canonicalizeDocPath(docPath);
  const filePath = resolveDocumentPath(canonicalPath);
  if (!filePath) return null;

  const raw = fs.readFileSync(filePath, 'utf8');
  const { data, content } = parseFrontMatter(raw);
  const tokens = md.parse(content, {});
  for (const token of walkTokens(tokens)) {
    if (token.type === 'image') {
      const src = token.attrGet('src');
      const image = src && resolveLocalImage(canonicalPath, src);
      if (image) token.attrSet('src', image.url);
      continue;
    }
    if (token.type !== 'link_open') continue;
    const href = token.attrGet('href');
    if (!href || href.startsWith('#')) continue;
    const target = resolveHrefToDocTarget(canonicalPath, href);
    if (!target || !navigation.some((item) => item.path === target.targetDocPath)) continue;
    const query = href.split('#')[0].match(/\?.*$/)?.[0] ?? '';
    const route = target.targetDocPath.split('/').map(encodeURIComponent).join('/');
    token.attrSet('href', '/docs/' + route + query + (target.anchor ? '#' + encodeURIComponent(target.anchor) : ''));
  }
  const html = md.renderer.render(tokens, md.options, {});
  const metadata = buildDocMetadata((data as Record<string, any>) ?? {});
  const stat = fs.statSync(filePath);
  const wordCount = countWords(content);

  const title = navigation.find(item => item.path === canonicalPath)?.title || normalizeText(data.title);
  const mdMetadata: Record<string, any> = {};
  if (title) mdMetadata.title = [title];

  return {
    html,
    plain_text: content,
    metadata: mdMetadata,
    toc: buildToc(content),
    path: canonicalPath,
    tags: metadata.tags,
    difficulty: metadata.difficulty,
    owner: metadata.owner,
    writer: metadata.writer,
    word_count: wordCount,
    reading_time_minutes: estimateReadingTimeMinutes(wordCount),
    last_updated_display: formatDate(stat.mtime),
    last_updated_iso: stat.mtime.toISOString()
  };
}

type NavigationNode = { kind: 'page'; item: NavItem } | { kind: 'folder'; title: string; path: string; children: NavigationNode[] };
function folderLabel(value: string): string {
  return value.replace(/^\d+-/, '').replace(/[-_]+/g, ' ').trim() || value;
}
function navigationTree(items: NavItem[]): NavigationNode[] {
  const root: NavigationNode[] = [];
  for (const item of items) {
    const parts = item.path.split('/');
    parts.pop();
    let children = root;
    let prefix = '';
    for (const part of parts) {
      prefix = prefix ? prefix + '/' + part : part;
      let folder = children.find((node): node is Extract<NavigationNode, { kind: 'folder' }> => node.kind === 'folder' && node.path === prefix);
      if (!folder) {
        folder = { kind: 'folder', title: folderLabel(part), path: prefix, children: [] };
        children.push(folder);
      }
      children = folder.children;
    }
    children.push({ kind: 'page', item });
  }
  return root;
}
function renderTemplate(template: string, context: Record<string, any>): string {
  const active = String(context.active_doc_path ?? '');
  const items: NavItem[] = context.navigation ?? [];
  const folders = active.split('/').slice(0, -1).map(folderLabel);
  return env.render(template, { ...context, navigation_tree: navigationTree(items), breadcrumbs: folders, active_folders: active.split('/').slice(0, -1).map((_part, index, parts) => parts.slice(0, index + 1).join('/')), active_title: items.find(item => item.path === active)?.title });
}

function getDocsFingerprint(): string {
  const entries = listMarkdownFiles(docsDir).sort().flatMap((file) => {
    try {
      const stat = fs.statSync(file);
      return [[path.relative(docsDir, file), stat.size, stat.mtimeMs, stat.ctimeMs]];
    } catch { return []; }
  });
  return JSON.stringify(entries);
}

function buildHeadingSlugSet(markdownText: string): Set<string> {
  const slugs = new Set<string>();
  for (const token of md.parse(markdownText, {})) {
    if (token.type === 'heading_open') {
      const id = token.attrGet('id');
      if (id) slugs.add(id);
    }
  }
  return slugs;
}

type MarkdownToken = ReturnType<typeof md.parse>[number];
function* walkTokens(tokens: MarkdownToken[]): Generator<MarkdownToken> {
  for (const token of tokens) {
    yield token;
    if (token.children) yield* walkTokens(token.children);
  }
}

function splitHref(href: string): { pathPart: string; anchor: string } {
  const hashIndex = href.indexOf('#');
  const base = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const anchor = hashIndex >= 0 ? href.slice(hashIndex + 1).trim() : '';
  const queryIndex = base.indexOf('?');
  const pathPart = (queryIndex >= 0 ? base.slice(0, queryIndex) : base).trim();
  return { pathPart, anchor };
}

function isExternalHref(href: string): boolean {
  const trimmed = href.trim().toLowerCase();
  return (
    trimmed.startsWith('//') ||
    /^[a-z][a-z0-9+.-]*:/.test(trimmed) ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:')
  );
}

function normalizeDocPath(value: string): string {
  return value
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\.md$/i, '')
    .replace(/\/$/, '');
}

function resolveHrefToDocTarget(
  sourceDocPath: string,
  href: string
): { targetDocPath: string; anchor: string } | null {
  const trimmed = href.trim();
  if (!trimmed) return null;
  if (isExternalHref(trimmed)) return null;

  const parts = splitHref(trimmed);
  let pathPart: string;
  let anchor: string;
  try {
    pathPart = decodeURIComponent(parts.pathPart);
    anchor = decodeURIComponent(parts.anchor);
  } catch { return null; }
  // Asset links are not documentation links.
  if (pathPart && /\.[a-z0-9]+$/i.test(pathPart) && !/\.md$/i.test(pathPart)) return null;

  // Anchor-only link within the same page.
  if (!pathPart && anchor) {
    return { targetDocPath: sourceDocPath, anchor };
  }

  // Ignore absolute non-doc links (e.g. /static/..., /images/...)
  if (pathPart.startsWith('/') && !pathPart.startsWith('/docs/')) {
    return null;
  }

  let target = '';
  if (pathPart.startsWith('/docs/')) {
    target = normalizeDocPath(pathPart.slice('/docs/'.length));
  } else if (pathPart.startsWith('docs/')) {
    target = normalizeDocPath(pathPart.slice('docs/'.length));
  } else if (!pathPart) {
    target = sourceDocPath;
  } else {
    const sourceDir = path.posix.dirname(sourceDocPath.replace(/\\/g, '/'));
    const joined = path.posix.normalize(path.posix.join(sourceDir, pathPart));
    if (joined === '..' || joined.startsWith('../')) return null;
    target = normalizeDocPath(joined);
  }

  if (!target) target = sourceDocPath;
  return { targetDocPath: canonicalizeDocPath(target), anchor };
}

function getDocsGraph(): DocsGraph {
  const fingerprint = getDocsFingerprint();
  if (docsGraphCache && docsGraphCache.fingerprint === fingerprint) return docsGraphCache;

  // Rebuild navigation to reflect any doc add/remove/rename while developing locally.
  navigation = buildNavigation();

  const docPathSet = new Set(navigation.map((item) => item.path));
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();
  const broken_links: BrokenLink[] = [];
  const page_word_count = new Map<string, number>();
  const page_reading_time_minutes = new Map<string, number>();

  const headingSlugsByDoc = new Map<string, Set<string>>();
  const fileByDocPath = new Map<string, string>();
  const contentByDoc = new Map<string, string>();
  const search_text: DocsGraph['search_text'] = new Map();
  const diagnostics: DocsGraph['diagnostics'] = [];
  for (const item of navigation) {
    const file = safeDocumentFile(path.join(docsDir, item.file));
    if (file) fileByDocPath.set(item.path, file);
  }

  for (const item of navigation) {
    const source = item.path;
    const filePath = fileByDocPath.get(source);
    if (!filePath || !fs.existsSync(filePath)) continue;

    const raw = fs.readFileSync(filePath, 'utf8');
    const { content, error } = parseFrontMatter(raw);
    if (error) diagnostics.push({ file: item.file.replace(/\\/g, '/'), message: error });
    search_text.set(source, { text: content, lower: content.toLowerCase() });
    const wordCount = countWords(content);
    page_word_count.set(source, wordCount);
    page_reading_time_minutes.set(source, estimateReadingTimeMinutes(wordCount));
    headingSlugsByDoc.set(source, buildHeadingSlugSet(content));
    contentByDoc.set(source, content);
  }

  // All anchors must be indexed before checking any cross-document link.
  for (const [source, content] of contentByDoc) {
    const tokens = md.parse(content, {});
    for (const token of walkTokens(tokens)) {
      if (token.type !== 'link_open') continue;
      const href = token.attrGet('href');
      if (!href) continue;

      const resolved = resolveHrefToDocTarget(source, href);
      if (!resolved) continue;

      const { targetDocPath, anchor } = resolved;
      if (!docPathSet.has(targetDocPath) || !contentByDoc.has(targetDocPath)) {
        broken_links.push({
          source,
          href,
          reason: `Target document "${targetDocPath}" not found`
        });
        continue;
      }

      if (anchor) {
        const slugs = headingSlugsByDoc.get(targetDocPath);
        if (!slugs || !slugs.has(anchor)) {
          broken_links.push({
            source,
            href,
            reason: `Anchor "#${anchor}" not found in "${targetDocPath}"`
          });
          continue;
        }
      }

      if (source === targetDocPath) continue; // Internal anchors are not backlinks.
      if (!outgoing.has(source)) outgoing.set(source, new Set<string>());
      outgoing.get(source)!.add(targetDocPath);
    }
  }

  for (const [source, targets] of outgoing.entries()) {
    for (const target of targets) {
      if (!incoming.has(target)) incoming.set(target, new Set<string>());
      incoming.get(target)!.add(source);
    }
  }

  const orphan_docs = navigation
    .map((item) => item.path)
    .filter((docPath) => !incoming.has(docPath))
    .filter((docPath) => docPath !== navigation[0]?.path);

  docsGraphCache = {
    fingerprint,
    search_text,
    diagnostics,
    outgoing,
    incoming,
    broken_links,
    orphan_docs,
    page_word_count,
    page_reading_time_minutes
  };

  return docsGraphCache;
}

export function checkDocumentation() {
  const graph = getDocsGraph();
  const errors = [...graph.diagnostics, ...graph.broken_links.map(link => ({
    file: navigation.find(item => item.path === link.source)?.file ?? link.source,
    message: link.reason + ' (' + link.href + ')'
  }))];
  if (!navigation.length) errors.push({ file: 'docs', message: 'No Markdown documents found' });
  return { pages: navigation.length, errors, orphan_docs: graph.orphan_docs };
}

function pickPreviousNext(docPath: string): { prevDoc: NavItem | null; nextDoc: NavItem | null } {
  for (let i = 0; i < navigation.length; i += 1) {
    const navPath = navigation[i].path;
    if (navPath === docPath) {
      return {
        prevDoc: i > 0 ? navigation[i - 1] : null,
        nextDoc: i < navigation.length - 1 ? navigation[i + 1] : null
      };
    }
  }
  return { prevDoc: null, nextDoc: null };
}

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });
app.use(express.json({ limit: '1mb' }));
// User-owned assets are independent of the installed engine's templates and styles.
app.use('/static', express.static(path.join(ROOT_DIR, 'public'), { dotfiles: 'deny', index: false }));
app.use('/static', express.static(staticDir, { dotfiles: 'deny', index: false }));
app.get(/^\/docs-assets\/(.+)$/, (req: Request, res: Response) => {
  const relative = String(req.params[0] ?? '');
  const image = resolveLocalImage('', '/docs-assets/' + relative.split('/').map(encodeURIComponent).join('/'));
  if (!image) { res.sendStatus(404); return; }
  res.sendFile(image.file);
});

const exportRateLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again shortly.' }
});

app.get('/', (_req: Request, res: Response) => {
  res.status(200).send(renderTemplate('home.html', { title: config.site_name, config }));
});

app.get('/insights', (_req: Request, res: Response) => {
  const graph = getDocsGraph();

  const pages = navigation.map((item) => {
    const filePath = path.join(docsDir, item.file);
    const stat = fs.existsSync(filePath) ? fs.statSync(filePath) : null;
    return {
      title: item.title,
      path: item.path,
      last_updated_display: stat ? formatDate(stat.mtime) : '',
      last_updated_iso: stat ? stat.mtime.toISOString().slice(0, 19) : '',
      word_count: graph.page_word_count.get(item.path) ?? 0,
      reading_time_minutes: graph.page_reading_time_minutes.get(item.path) ?? 0
    };
  });

  const totalPages = pages.length;
  const totalWords = pages.reduce((sum, page) => sum + (page.word_count ?? 0), 0);
  const totalReadingMinutes = pages.reduce((sum, page) => sum + (page.reading_time_minutes ?? 0), 0);

  const recentlyUpdated = [...pages]
    .filter((page) => Boolean(page.last_updated_iso))
    .sort((a, b) => String(b.last_updated_iso).localeCompare(String(a.last_updated_iso)))
    .slice(0, 10);

  const brokenLinks = graph.broken_links.slice(0, 50);
  const orphanDocs = graph.orphan_docs.slice(0, 50);

  const content = renderTemplate('insights_content.html', {
    total_pages: totalPages,
    total_words: totalWords,
    total_reading_minutes: totalReadingMinutes,
    recently_updated: recentlyUpdated,
    broken_links: brokenLinks,
    orphan_docs: orphanDocs,
    config
  });

  res.status(200).send(
    renderTemplate('layout.html', {
      content,
      title: `Insights - ${config.site_name}`,
      toc: '',
      navigation,
      config
    })
  );
});

app.get('/api/insights', (_req: Request, res: Response) => {
  const graph = getDocsGraph();

  const incomingCounts = Object.fromEntries(
    navigation.map((item) => [item.path, graph.incoming.get(item.path)?.size ?? 0])
  );

  res.json({
    pages: navigation.length,
    broken_links: graph.broken_links,
    orphan_docs: graph.orphan_docs,
    incoming_counts: incomingCounts
  });
});

app.get('/docs', (_req: Request, res: Response) => {
  getDocsGraph();
  const first = navigation[0];
  if (first) {
    res.redirect(docUrl(first.path));
  } else {
    res.redirect('/');
  }
});

app.get(/^\/docs\/(.+)$/, (req: Request, res: Response) => {
  const graph = getDocsGraph();
  const docPath = String(req.params[0] ?? '');
  const doc = getDocument(docPath);
  if (!doc) {
    res.status(404).send(
      renderTemplate('404.html', { title: `404 - ${config.site_name}`, config, navigation })
    );
    return;
  }

  const metadataTitle = Array.isArray(doc.metadata.title) ? doc.metadata.title[0] : '';
  const title = metadataTitle ? `${metadataTitle} - ${config.site_name}` : config.site_name;
  const canonicalPath = canonicalizeDocPath(docPath);
  const { prevDoc, nextDoc } = pickPreviousNext(canonicalPath);

  const backlinkPaths = Array.from(graph.incoming.get(doc.path) ?? []);
  const docBacklinks = backlinkPaths
    .map((p) => navigation.find((n) => n.path === p))
    .filter(Boolean) as NavItem[];
  docBacklinks.sort((a, b) => a.title.localeCompare(b.title));

  res.status(200).send(
    renderTemplate('layout.html', {
      content: doc.html,
      title,
      toc: doc.toc,
      navigation,
      prev_doc: prevDoc,
      next_doc: nextDoc,
      doc_last_updated: doc.last_updated_display,
      doc_last_updated_iso: doc.last_updated_iso,
      doc_tags: doc.tags,
      doc_difficulty: doc.difficulty,
      doc_owner: doc.owner,
      doc_writer: doc.writer,
      doc_word_count: doc.word_count,
      doc_reading_time_minutes: doc.reading_time_minutes,
      doc_backlinks: docBacklinks,
      active_doc_path: canonicalPath,
      config
    })
  );
});

app.get('/api/search', (req: Request, res: Response) => {
  const graph = getDocsGraph();

  const query = String(req.query.q ?? '').trim();
  const tagFilter = String(req.query.tag ?? '').trim().toLowerCase();
  const difficultyFilter = String(req.query.difficulty ?? '').trim().toLowerCase();
  const ownerFilter = String(req.query.owner ?? '').trim().toLowerCase();
  const writerFilter = String(req.query.writer ?? '').trim().toLowerCase();
  const limitValue = String(req.query.limit ?? '10');
  const limitRaw = Number(limitValue);

  if (!/^\d+$/.test(limitValue) || !Number.isSafeInteger(limitRaw)) {
    res.status(400).json({ error: 'Invalid limit parameter. It must be an integer.' });
    return;
  }

  const limit = Math.max(1, Math.min(limitRaw, 100));
  if (!query && !tagFilter && !difficultyFilter && !ownerFilter && !writerFilter) {
    res.json({ results: [], query });
    return;
  }

  interface ResultWithScore {
    title: string;
    path: string;
    url: string;
    title_match: boolean;
    tags: string[];
    difficulty: string;
    owner: string;
    writer: string;
    context: string;
    relevance_score: number;
  }

  const results: ResultWithScore[] = [];
  const queryLower = query.toLowerCase();

  for (const navItem of navigation) {
    const indexed = graph.search_text.get(navItem.path);
    if (!indexed) continue;
    const doc = navItem;

    const tagsLower = doc.tags.map((tag) => tag.toLowerCase());
    if (tagFilter && !tagsLower.includes(tagFilter)) continue;
    if (difficultyFilter && doc.difficulty.toLowerCase() !== difficultyFilter) continue;
    if (ownerFilter && doc.owner.toLowerCase() !== ownerFilter) continue;
    if (writerFilter && doc.writer.toLowerCase() !== writerFilter) continue;

    const plainText = indexed.text;
    const plainLower = indexed.lower;

    const titleMatch = query ? navItem.title.toLowerCase().includes(queryLower) : false;
    const contentMatch = query ? plainLower.includes(queryLower) : false;
    const tagMatch = query ? doc.tags.some((tag) => tag.toLowerCase().includes(queryLower)) : false;
    const metadataMatch = query
      ? doc.difficulty.toLowerCase().includes(queryLower) ||
        doc.owner.toLowerCase().includes(queryLower) ||
        doc.writer.toLowerCase().includes(queryLower)
      : false;

    if (query && !(titleMatch || contentMatch || tagMatch || metadataMatch)) continue;

    let context = '';
    if (contentMatch) {
      const pos = plainLower.indexOf(queryLower);
      const start = Math.max(0, pos - 80);
      const end = Math.min(plainText.length, pos + query.length + 80);
      context = `${start > 0 ? '...' : ''}${plainText.slice(start, end).trim()}${end < plainText.length ? '...' : ''}`;
    } else if (tagMatch) {
      context = `Matched in tags: ${doc.tags.join(', ')}`;
    } else if (metadataMatch) {
      context = `Matched in metadata (difficulty: ${doc.difficulty}, owner: ${doc.owner}, writer: ${doc.writer})`;
    }

    // Calculate relevance score: title matches are prioritized over content matches
    let relevance_score = 0;
    if (titleMatch) relevance_score += 100;
    if (tagMatch) relevance_score += 50;
    if (metadataMatch) relevance_score += 25;
    if (contentMatch) relevance_score += 10;

    results.push({
      title: navItem.title,
      path: navItem.path,
      url: docUrl(navItem.path),
      title_match: titleMatch,
      tags: doc.tags,
      difficulty: doc.difficulty,
      owner: doc.owner,
      writer: doc.writer,
      context,
      relevance_score
    });
  }

  // Sort by relevance score (descending), then by title (ascending)
  results.sort((a, b) => b.relevance_score - a.relevance_score || a.title.localeCompare(b.title));

  // Remove relevance_score before sending response
  const finalResults = results.slice(0, limit).map(({ relevance_score: _, ...rest }) => rest);

  res.json({ results: finalResults, query });
});

app.get('/api/ai-chat/status', (_req: Request, res: Response) => {
  const enabled = Boolean(config.ai_chat?.enabled);
  const apiKeyConfigured = Boolean(config.ai_chat?.api_key);
  const defaultModel = config.ai_chat?.model ?? 'gpt-4o-mini';

  res.json({ enabled, configured: apiKeyConfigured, default_model: defaultModel });
});

const aiRateLimiter = rateLimit({
  windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many AI requests. Please try again shortly.' }
});

function allowedAiModels(): string[] {
  const defaultModel = String(config.ai_chat?.model ?? 'gpt-4o-mini');
  const configured = config.ai_chat?.allowed_models;
  return Array.isArray(configured) && configured.every((m: unknown) => typeof m === 'string')
    ? [...new Set([defaultModel, ...configured.filter((m: string) => m.trim())])] : [defaultModel];
}

app.get('/api/ai-chat/models', aiRateLimiter, async (_req: Request, res: Response) => {
  if (!config.ai_chat?.enabled) {
    res.status(403).json({ error: 'AI chat is not enabled' });
    return;
  }

  const apiUrl = String(config.ai_chat?.api_url ?? '');
  const apiKey = String(config.ai_chat?.api_key ?? '');

  if (!apiKey) {
    res.status(500).json({ error: 'API key not configured' });
    return;
  }

  if (!apiUrl) {
    res.status(500).json({ error: 'API URL not configured' });
    return;
  }

  const modelsUrl = apiUrl.replace(/\/chat\/completions\/?$/, '/models');

  try {
    const response = await fetch(modelsUrl, {
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${apiKey}`
      }
    });

    if (!response.ok) {
      throw new Error('Failed to fetch models');
    }

    const payload = await response.json() as any;
    const models = Array.isArray(payload.data)
      ? payload.data.filter((model: any) => allowedAiModels().includes(model?.id)).map((model: any) => ({ id: model.id, name: model.id }))
      : [];

    res.json({ models: models.length ? models : allowedAiModels().map(id => ({ id, name: id })), success: true });
  } catch {
    res.json({
      models: allowedAiModels().map(id => ({ id, name: id })),
      success: true,
      fallback: true
    });
  }
});

app.post('/api/ai-chat', aiRateLimiter, async (req: Request, res: Response) => {
  if (!config.ai_chat?.enabled) {
    res.status(403).json({ error: 'AI chat is not enabled' });
    return;
  }

  const apiUrl = String(config.ai_chat?.api_url ?? '');
  const apiKey = String(config.ai_chat?.api_key ?? '');
  const defaultModel = String(config.ai_chat?.model ?? 'gpt-4o-mini');

  if (!apiKey) {
    res.status(500).json({ error: 'API key not configured' });
    return;
  }

  if (!apiUrl) {
    res.status(500).json({ error: 'API URL not configured' });
    return;
  }

  const { question, page_content: pageContentRaw, model } = req.body ?? {};

  if (typeof question !== 'string' || !question.trim()) {
    res.status(400).json({ error: 'Field "question" must be a non-empty string' });
    return;
  }

  if (question.length > 4000) {
    res.status(400).json({ error: 'Question exceeds 4000 characters' });
    return;
  }
  if (typeof pageContentRaw !== 'string') {
    res.status(400).json({ error: 'Field "page_content" must be a string' });
    return;
  }

  const maxLength = Number(config.ai_chat?.behavior?.context_max_length ?? 8000);
  const pageContent = pageContentRaw.length > maxLength ? `${pageContentRaw.slice(0, maxLength)}...` : pageContentRaw;

  const systemPrompt = String(config.ai_chat?.behavior?.system_prompt ?? 'You are a helpful documentation assistant.');
  const temperature = Number(config.ai_chat?.behavior?.temperature ?? 0.7);
  const maxTokens = Number(config.ai_chat?.behavior?.max_tokens ?? 1000);

  const selectedModel = typeof model === 'string' && model.trim() ? model.trim() : defaultModel;
  if (!allowedAiModels().includes(selectedModel)) {
    res.status(400).json({ error: 'Model is not allowed' });
    return;
  }

  try {
    const response = await fetch(apiUrl, {
      signal: AbortSignal.timeout(8000),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: selectedModel,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Page content:\n${pageContent}\n\nQuestion:\n${question.trim()}`
          }
        ],
        temperature,
        max_tokens: maxTokens
      })
    });

    if (!response.ok) {
      throw new Error('AI provider returned an error');
    }

    const payload = await response.json() as any;
    const answer = payload?.choices?.[0]?.message?.content;

    if (!answer || typeof answer !== 'string') {
      throw new Error('Invalid AI response format');
    }

    res.json({ answer, success: true });
  } catch (error: any) {
    res.status(502).json({ error: 'AI provider request failed', success: false });
  }
});

app.get('/export/config', (_req: Request, res: Response) => {
  res.json({
    qmd_enabled: Boolean(config.export?.qmd?.enabled ?? true),
    qmd_button_text: String(config.export?.qmd?.button_text ?? 'Export Documentation'),
    show_on_all_pages: Boolean(config.export?.show_on_all_pages ?? true)
  });
});

function createQmdExport(includeAssets: boolean) {
  getDocsGraph();
  const projectName = String(config.export?.qmd?.project_name || config.site_name || 'Documentation');
  const requestedFormat = String(config.export?.qmd?.default_format ?? 'pdf');
  const format = ['pdf', 'html', 'docx', 'gfm'].includes(requestedFormat) ? requestedFormat : 'pdf';
  const chunks = ['---', yaml.dump({ title: projectName, format, execute: { enabled: false } }).trimEnd(), '---', ''];
  const files: Record<string, Uint8Array> = Object.create(null);
  const maxBytes = process.env.VERCEL ? 3 * 1024 * 1024 : 32 * 1024 * 1024;
  let totalBytes = 0;
  const docs = navigation.flatMap(item => {
    const file = safeDocumentFile(path.join(docsDir, item.file));
    if (!file) return [];
    const { content } = parseFrontMatter(fs.readFileSync(file, 'utf8'));
    return [{ item, content, tokens: md.parse(content, {}) }];
  });
  const docPaths = new Set(docs.map(doc => doc.item.path));
  const headings = new Map(docs.map(doc => [doc.item.path, buildHeadingSlugSet(doc.content)]));
  for (const { item, content, tokens } of docs) {
    chunks.push('# ' + item.title.replace(/[\r\n]/g, ' ') + ' {#' + qmdDocumentId(item.path) + '}', '');
    chunks.push(rewriteQmd(content, tokens, item.path, (href, isImage) => {
      if (!isImage) {
        const target = resolveHrefToDocTarget(item.path, href);
        if (target && docPaths.has(target.targetDocPath) && (!target.anchor || headings.get(target.targetDocPath)?.has(target.anchor))) {
          return '#' + (target.anchor ? qmdHeadingId(target.targetDocPath, target.anchor) : qmdDocumentId(target.targetDocPath));
        }
      }
      const image = resolveLocalImage(item.path, href);
      if (!image) return href;
      if (includeAssets && !files[image.archivePath]) {
        const size = fs.statSync(image.file).size;
        totalBytes += size;
        if (totalBytes > maxBytes) throw new RangeError('QMD bundle exceeds the size limit');
        files[image.archivePath] = fs.readFileSync(image.file);
      }
      return image.archivePath.split('/').map(encodeURIComponent).join('/');
    }), '');
  }
  const qmd = chunks.join('\n');
  const filename = (projectName.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'documentation') + '_documentation';
  if (includeAssets) {
    const document = strToU8(qmd);
    if (totalBytes + document.byteLength > maxBytes) throw new RangeError('QMD bundle exceeds the size limit');
    files[filename + '.qmd'] = document;
    files['README.txt'] = strToU8('Extract the whole ZIP, then run: quarto render ' + filename + '.qmd\nLocal Markdown images are included; external URLs and unsupported link syntax may require manual review.\nReview untrusted source before rendering.\n');
  }
  return { filename, qmd, files };
}

app.get('/export/qmd/all', exportRateLimiter, (_req: Request, res: Response) => {
  if (config.export?.qmd?.enabled === false) { res.status(403).json({ error: 'QMD export is disabled' }); return; }
  const { filename, qmd } = createQmdExport(false);
  res.attachment(filename + '.qmd');
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.status(200).send(qmd);
});

app.get('/export/qmd/bundle', exportRateLimiter, (_req: Request, res: Response) => {
  if (config.export?.qmd?.enabled === false) { res.status(403).json({ error: 'QMD export is disabled' }); return; }
  try {
    const { filename, files } = createQmdExport(true);
    const archive = zipSync(files, { level: 0 });
    if (archive.byteLength > (process.env.VERCEL ? 3 : 32) * 1024 * 1024) throw new RangeError('QMD bundle exceeds the size limit');
    res.attachment(filename + '.zip');
    res.type('application/zip').send(Buffer.from(archive));
  } catch (error) {
    if (error instanceof RangeError) { res.status(413).json({ error: 'QMD bundle is too large; use the raw QMD export or reduce asset sizes.' }); return; }
    res.status(500).json({ error: 'Could not create QMD bundle' });
  }
});

export default app;
