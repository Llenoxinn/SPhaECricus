// Dispatcher for every git hook when core.hooksPath points at this folder.
// 1. Runs the SPhaECricus checks for the hook (unless `git config sphaecricus.off true`).
// 2. Then runs the repo's own .git/hooks/<name>, as git would without core.hooksPath.
import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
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

const own = join(resolve(gitOut('rev-parse', '--git-common-dir') || '.git'), 'hooks', name);
if (existsSync(own)) {
  const r = spawnSync('sh', [own, ...args], {
    stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
    input,
  });
  process.exit(r.status ?? 1);
}
