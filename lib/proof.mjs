import { execFileSync } from 'node:child_process';
import { parseSpec } from './spec.mjs';

// Shared with the commit-msg hook, so both read a proof subject the same way.
export const PROOF_SUBJECT = /^test\((AC-\d+)\)!?:\s/;

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

// Matches every criterion in the spec with its test(AC-n) commits in Base..HEAD.
export function proof(specText, cwd = process.cwd()) {
  const spec = parseSpec(specText);
  const ids = spec.acs.map((a) => a.id).filter(Boolean);
  if (!ids.length) return { error: 'the spec has no criteria, so nothing is proven', fix: 'add criteria to the spec and get it approved first.' };
  const base = spec.base || 'main';
  let log;
  try {
    // Base is file text: resolve it to a commit first, so it can never be read as an option.
    const baseSha = git(cwd, ['rev-parse', '--verify', '--end-of-options', `${base}^{commit}`]).trim();
    log = git(cwd, ['log', '--format=%h%x00%s', `${baseSha}..HEAD`]);
  } catch {
    return { error: `cannot read commits since Base "${base}"`, fix: `set Base: in the spec to a branch that exists here, or fetch it.` };
  }
  const commits = new Map();
  for (const line of log.split('\n').filter(Boolean)) {
    const [hash, subject] = line.split('\0');
    const m = subject.match(PROOF_SUBJECT);
    if (m) commits.set(m[1], [...(commits.get(m[1]) ?? []), hash]);
  }
  return {
    proven: ids.filter((id) => commits.has(id)).map((id) => ({ id, hashes: commits.get(id) })),
    missing: ids.filter((id) => !commits.has(id)),
    unknown: [...commits.keys()].filter((id) => !ids.includes(id)),
  };
}
