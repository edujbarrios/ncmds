import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import fs from 'node:fs';

const run = promisify(execFile);
async function git(project: string, args: string[], timeout = 10000) {
  // Never run shell strings, prompt for credentials, or print remote URLs/stderr.
  const result = await run('git', ['--literal-pathspecs', ...args], {
    cwd: project, encoding: 'utf8', timeout, maxBuffer: 2 * 1024 * 1024, windowsHide: true,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' }
  });
  return result.stdout;
}

export function parseGitChanges(raw: string, allowed: (file: string) => boolean) {
  return raw.split('\0').filter(record => record.length > 3).map(record => ({
    status: record.slice(0, 2), path: record.slice(3)
  })).filter(item => allowed(item.path));
}

export function studioGit(project: string, docs: string) {
  const relativeDocs = path.relative(project, docs).split(path.sep).join('/');
  const allowed = (file: string) => {
    if (!file || file.includes('\\') || file.split('/').some(part => !part || part.startsWith('.'))) return false;
    return (file.startsWith(relativeDocs + '/') && /\.md$/i.test(file)) ||
      file.startsWith('public/') || file === 'config/config.yaml' || file === 'config/redirects.json' || file === 'config/semantic-index.json';
  };
  async function status() {
    try {
      const root = fs.realpathSync((await git(project, ['rev-parse', '--show-toplevel'])).trim());
      if (root !== project) return { available: false as const, reason: 'Open Studio at the Git repository root.' };
      const branch = (await git(project, ['branch', '--show-current'])).trim();
      if (!branch) return { available: false as const, reason: 'Switch to a Git branch before publishing.' };
      const raw = await git(project, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames']);
      const changes = parseGitChanges(raw, allowed);
      let origin = false;
      try { await git(project, ['remote', 'get-url', 'origin']); origin = true; } catch { /* optional remote */ }
      return { available: true as const, branch, changes, origin };
    } catch { return { available: false as const, reason: 'Initialize Git in this project to enable Git publishing.' }; }
  }
  async function commit(branch: unknown, files: unknown, message: unknown) {
    const state = await status();
    if (!state.available || state.branch !== branch) throw new Error('Git branch changed. Refresh before committing.');
    if (typeof message !== 'string' || !message.trim() || message.length > 300 || !Array.isArray(files) || !files.length || files.length > 500) throw new Error('Select files and enter a commit message.');
    const paths = [...new Set(files)];
    if (!paths.every(file => typeof file === 'string' && state.changes.some(change => change.path === file))) throw new Error('Selected changes no longer match Git status. Refresh first.');
    try {
      await git(project, ['add', '-A', '--', ...paths]);
      // --only excludes any previously staged unrelated files.
      await git(project, ['commit', '--only', '-m', message.trim(), '--', ...paths], 30000);
    } catch { throw new Error('Git commit failed. Review Git identity, hooks, and staging in your terminal. Selected files may remain staged.'); }
    return status();
  }
  async function push(branch: unknown, confirmed: unknown) {
    const state = await status();
    if (!state.available || state.branch !== branch || !state.origin || confirmed !== true) throw new Error('Refresh Git status and explicitly confirm the branch push.');
    try {
      // No force, no remote URL supplied by the UI, and never push another branch.
      await git(project, ['push', 'origin', 'HEAD:refs/heads/' + state.branch], 60000);
    } catch { throw new Error('Git push failed. Check your configured origin, credentials or branch protection in the terminal.'); }
    return status();
  }
  return { status, commit, push };
}
