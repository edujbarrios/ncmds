import fs from 'node:fs';
import path from 'node:path';
import { config, staticSnapshot } from './app';

const marker = '.ncmds-static';
const imageExtensions = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp']);
export function normalizeBasePath(value = '/'): string {
  if (!/^\/(?:[A-Za-z0-9._~-]+\/)*[A-Za-z0-9._~-]*\/?$/.test(value) || value.includes('//') || value.split('/').some(part => part === '.' || part === '..')) {
    throw new Error('Base path must be a site path such as / or /my-docs');
  }
  return value === '/' ? '' : value.replace(/\/$/, '');
}

function copyFiles(source: string, destination: string, allow: (file: string) => boolean) {
  if (!fs.existsSync(source)) return;
  if (fs.lstatSync(source).isSymbolicLink()) return;
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) copyFiles(from, to, allow);
    else if (entry.isFile() && allow(from)) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
  }
}

export function exportStatic(options: { basePath?: string; hybrid?: boolean } = {}): string {
  const base = normalizeBasePath(options.basePath);
  const snapshot = staticSnapshot(options.hybrid === true);
  const parent = path.resolve('dist');
  const output = path.join(parent, 'site');
  fs.mkdirSync(parent, { recursive: true });
  if (fs.lstatSync(parent).isSymbolicLink()) throw new Error('Refusing to write to a symlink');
  const existing = fs.existsSync(output);
  if (existing && (fs.lstatSync(output).isSymbolicLink() || !fs.existsSync(path.join(output, marker)))) {
    throw new Error('Refusing to overwrite dist/site without a NCMDS export marker');
  }
  // Do not write into a source or template directory, even with custom paths.
  for (const source of [snapshot.docsDir, snapshot.staticDir, path.resolve('public'), path.resolve(config.directories.templates), path.resolve('config')]) {
    const relative = path.relative(output, path.resolve(source));
    const reverse = path.relative(path.resolve(source), output);
    const inside = (value: string) => !value || (!path.isAbsolute(value) && value !== '..' && !value.startsWith('..' + path.sep));
    if (inside(relative) || inside(reverse)) throw new Error('Export directory overlaps a source directory');
  }
  const stage = fs.mkdtempSync(path.join(parent, '.ncmds-site-'));
  const pageUrls = new Set(['/', '/docs', '/insights', ...snapshot.pages.map(page => page.url), ...snapshot.aliases.map(alias => alias.url)]);
  const publicUrl = (url: string) => {
    const parts = url.match(/^([^?#]*)(.*)$/);
    if (!parts) return url;
    const route = parts[1].replace(/\/$/, '') || '/';
    return base + (pageUrls.has(route) && route !== '/' ? route + '/' : route === '/' ? '/' : parts[1]) + parts[2];
  };
  const write = (relative: string, content: string) => {
    const file = path.resolve(stage, relative);
    if (!file.startsWith(stage + path.sep)) throw new Error('Unsafe export path');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  const rewriteUrl = (value: string) => /^\/(?!\/)/.test(value) ? publicUrl(value) : value;
  // A srcset URL may itself contain commas (for example a data URI).
  // Identify candidate URLs before reading their optional descriptors.
  const rewriteSrcset = (value: string) => {
    let output = '', position = 0;
    while (position < value.length) {
      const start = position;
      while (position < value.length && /[\s,]/.test(value[position])) position++;
      output += value.slice(start, position);
      const urlStart = position;
      while (position < value.length && !/\s/.test(value[position])) position++;
      const url = value.slice(urlStart, position);
      const bare = url.replace(/,+$/, '');
      output += rewriteUrl(bare) + url.slice(bare.length);
      if (bare.length !== url.length) continue;
      const descriptorStart = position;
      let parentheses = 0;
      while (position < value.length) {
        const char = value[position++];
        if (char === '(') parentheses++;
        else if (char === ')') parentheses = Math.max(0, parentheses - 1);
        else if (char === ',' && !parentheses) break;
      }
      output += value.slice(descriptorStart, position);
    }
    return output;
  };
  const transform = (html: string) => {
    // Match whole opening tags and real attribute names, not data-href or text.
    const rewritten = html.replace(/<[a-z][\w:-]*\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi, tag =>
      tag.replace(/(\s)(href|src|action|poster|srcset)(\s*=\s*)(["'])(.*?)\4/gi,
        (_match, space: string, attr: string, equals: string, quote: string, value: string) =>
          space + attr + equals + quote + (attr.toLowerCase() === 'srcset' ? rewriteSrcset(value) : rewriteUrl(value)) + quote));
    return rewritten.replace(/<head>/i, '<head><meta name="ncmds-static-search" content="' + base + '/search-index.json">');
  };
  const redirect = (url: string) => '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=' + url + '"><link rel="canonical" href="' + url + '"><a href="' + url + '">Open documentation</a>';
  try {
    copyFiles(snapshot.staticDir, path.join(stage, 'static'), file => !file.endsWith('.ts'));
    copyFiles(path.resolve('public'), path.join(stage, 'static'), () => true);
    copyFiles(snapshot.docsDir, path.join(stage, 'docs-assets'), file => imageExtensions.has(path.extname(file).toLowerCase()) ||
      (config.markdown?.allow_html === true && path.extname(file).toLowerCase() === '.svg'));
    write('index.html', transform(snapshot.home));
    write('404.html', transform(snapshot.notFound));
    const first = publicUrl(snapshot.firstUrl);
    write('docs/index.html', redirect(first));
    for (const page of snapshot.pages) {
      // The unencoded filename is used on disk; browsers request the encoded URL.
      if (page.path.split('/').some(part => !part || part === '.' || part === '..' || part.includes('\\'))) throw new Error('Unsafe document path');
      write('docs/' + page.path + '/index.html', transform(page.html));
    }
    for (const alias of snapshot.aliases) {
      write('docs/' + alias.path + '/index.html', redirect(publicUrl(alias.targetUrl)));
    }
    if (snapshot.insights) write('insights/index.html', transform(snapshot.insights));
    write('search-index.json', JSON.stringify(snapshot.search.map(item => ({ ...item, url: publicUrl(item.url) }))));
    write('.nojekyll', '');
    write(marker, 'NCMDS generated site\n');
    if (typeof config.site_url === 'string' && config.site_url) {
      const siteUrl = new URL(config.site_url);
      if (!['https:', 'http:'].includes(siteUrl.protocol) || siteUrl.username || siteUrl.password) throw new Error('Invalid site_url');
      const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const urls = ['/', ...snapshot.pages.map(page => page.url)].map(url => '<url><loc>' + escapeXml(new URL(publicUrl(url), siteUrl.origin).href) + '</loc></url>');
      write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.join('') + '</urlset>');
      write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + new URL(base + '/sitemap.xml', siteUrl.origin).href + '\n');
    }
    // Preserve the last successful export if generation fails above.
    if (existing) fs.rmSync(output, { recursive: true, force: true });
    fs.renameSync(stage, output);
    return output;
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}
