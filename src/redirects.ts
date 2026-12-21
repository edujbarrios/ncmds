import fs from 'node:fs';

/** Git-tracked, project-relative document routes, without /docs/ or .md. */
function validRoute(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 1000 &&
    !/[\\\u0000-\u001f]/.test(value) && value.split('/').every(part => part && !part.startsWith('.'));
}

export function readRedirects(file: string): Map<string, string> {
  if (!fs.existsSync(file)) return new Map();
  const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('config/redirects.json must be an object');
  const redirects = new Map<string, string>();
  for (const [from, to] of Object.entries(raw)) {
    if (!validRoute(from) || !validRoute(to) || from === to) throw new Error('Invalid document redirect');
    redirects.set(from, to);
  }
  return redirects;
}

/** Preserve old links after consecutive renames, including renaming back. */
export function retargetRedirects(redirects: Map<string, string>, from: string, to: string, previousAliases: string[] = []) {
  if (!validRoute(from) || !validRoute(to) || from === to) throw new Error('Invalid document redirect');
  const next = new Map(redirects);
  next.delete(to);
  for (const [alias, target] of next) if (target === from) next.set(alias, to);
  next.set(from, to);
  for (const alias of previousAliases) if (alias !== to && validRoute(alias) && !next.has(alias)) next.set(alias, to);
  return next;
}
