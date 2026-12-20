import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SPX = join(ROOT, 'bin', 'spx.mjs');
export const HOOKS = join(ROOT, 'git-hooks');

// Every git the tests start, directly or through spx and the hooks, sees no global or
// system config: a user's own core.hooksPath or core.autocrlf must not change a result.
const emptyConfig = join(mkdtempSync(join(tmpdir(), 'spx-config-')), 'gitconfig');
writeFileSync(emptyConfig, '');
process.env.GIT_CONFIG_GLOBAL = emptyConfig;
process.env.GIT_CONFIG_NOSYSTEM = '1';

export function tmp() {
  return mkdtempSync(join(tmpdir(), 'spx-'));
}

export function write(dir, rel, text) {
  const p = join(dir, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text);
  return p;
}

export function spx(args, opts = {}) {
  const r = spawnSync(process.execPath, [SPX, ...args], { encoding: 'utf8', ...opts });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

export function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

export function gitTry(cwd, args, input, env = process.env) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', input, env });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

export function repo({ hooks = false } = {}) {
  const dir = tmp();
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test');
  git(dir, 'config', 'user.email', 'test@example.com');
  git(dir, 'config', 'commit.gpgsign', 'false');
  if (hooks) git(dir, 'config', 'core.hooksPath', HOOKS);
  return dir;
}

export function spec({ status = 'approved', base = 'main', triggers = 'none', acs = 2, extra = '', threat = false } = {}) {
  const lines = [];
  for (let i = 1; i <= acs; i++) lines.push(`- AC-${i}: Given x${i}, when y, then z.`);
  return [
    '# Example',
    '',
    `Status: ${status}`,
    `Base: ${base}`,
    `Triggers: ${triggers}`,
    '',
    '## Goal',
    '',
    'Do a thing.',
    '',
    '## Acceptance criteria',
    '',
    ...lines,
    extra,
    '',
    ...(threat ? ['## Threat model', '', 'Protect the thing.', ''] : []),
    '## Out of scope',
    '',
    'Other things.',
    '',
  ].join('\n');
}
