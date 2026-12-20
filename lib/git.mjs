import { execFileSync } from 'node:child_process';

// The remote's default branch from its HEAD; for a push by URL, which has no remote name,
// origin's; else main. Shared by the pre-push hook and the agent guard.
export function defaultBranch(remote, cwd = process.cwd()) {
  for (const name of new Set([remote, 'origin'])) {
    try {
      const ref = execFileSync('git', ['symbolic-ref', `refs/remotes/${name}/HEAD`], {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      return ref.slice(`refs/remotes/${name}/`.length);
    } catch {
      // no HEAD known for this remote, or cwd is not a repo
    }
  }
  return 'main';
}

// True when `git config sphaecricus.off true` is set for the repo at cwd.
export function optedOut(cwd = process.cwd()) {
  try {
    const value = execFileSync('git', ['config', '--bool', '--get', 'sphaecricus.off'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return value.trim() === 'true';
  } catch {
    return false; // not set, or cwd is not a repo
  }
}
