// Dispatcher for every git hook when core.hooksPath points at this folder.
// 1. Runs the SPhaECricus checks for the hook (unless `git config sphaecricus.off true`).
// 2. Then runs the repo's own .git/hooks/<name>, as git would without core.hooksPath.
import { spawnSync, execFileSync } from 'node:child_process';
import { readFileSync, statSync, accessSync, openSync, readSync, closeSync, constants } from 'node:fs';
import { resolve, join } from 'node:path';
import { checks } from './checks.mjs';

const STDIN_HOOKS = new Set(['pre-push', 'post-rewrite']);
const [name, ...args] = process.argv.slice(2);
const input = STDIN_HOOKS.has(name) ? readFileSync(0, 'utf8') : undefined;
const trace = (msg) => process.env.SPHAECRICUS_TRACE && console.error(`sphaecricus: ${msg}`);

function gitOut(...a) {
  try {
    return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

if (gitOut('config', '--bool', '--get', 'sphaecricus.off') === 'true') {
  trace(`${name} checks skipped (sphaecricus.off)`);
} else if (checks[name]) {
  const problems = checks[name]({ args, input, git: gitOut });
  trace(`${name} checks ran`);
  if (problems.length) {
    for (const p of problems) {
      console.error(`sphaecricus ${name}: ${p.message}`);
      if (p.fix) console.error(`  Fix: ${p.fix}`);
    }
    process.exit(1);
  }
}

// The repo's own hook runs only where git would run it (git's is_executable): on Windows a
// file that starts with "#!" (run by sh, which honours the #! line) or "MZ" (a program, such
// as pre-commit.exe); elsewhere an executable file. Anything else is skipped, as git skips it.
function ownHook(dir) {
  const base = join(dir, name);
  for (const path of process.platform === 'win32' ? [base, `${base}.exe`] : [base]) {
    try {
      if (!statSync(path).isFile()) continue;
      if (process.platform !== 'win32') {
        accessSync(path, constants.X_OK);
        return [path, args];
      }
      const head = Buffer.alloc(2);
      const fd = openSync(path, 'r');
      readSync(fd, head, 0, 2, 0);
      closeSync(fd);
      if (head.toString('latin1') === 'MZ') return [path, args];
      if (head.toString('latin1') === '#!') return ['sh', ['-c', 'exec "$0" "$@"', path.replace(/\\/g, '/'), ...args]];
    } catch {
      // missing or not executable: try the next name
    }
  }
  return null;
}

const own = ownHook(join(resolve(gitOut('rev-parse', '--git-common-dir') || '.git'), 'hooks'));
if (own) {
  const r = spawnSync(own[0], own[1], {
    stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
    input,
  });
  process.exit(r.status ?? 1);
}
