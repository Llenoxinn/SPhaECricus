import { defaultBranch } from './git.mjs';

// Decides whether an agent's shell command skips or switches off the SPhaECricus checks.
// The command is data: it is split into words here and never run.

const RULES = {
  noVerify: {
    message: 'this skips the git hooks (--no-verify)',
    fix: 'run it without --no-verify and fix what the hooks report.',
  },
  hooksOff: {
    message: 'this switches the git hooks off (core.hooksPath or sphaecricus.off)',
    fix: 'leave core.hooksPath and sphaecricus.off to the owner; ask them.',
  },
  force: {
    message: 'this force-pushes and can overwrite commits on the remote',
    fix: 'git fetch, merge the remote branch into yours, and push without force.',
  },
};

const toDefault = (branch) => ({
  message: `this pushes straight to the default branch "${branch}"`,
  fix: 'push a <type>/<name> branch instead and open a pull request.',
});

// Shell words with quotes removed: 'a b' and "a b" are one word.
function words(command) {
  const out = [];
  let word = null;
  let quote = null;
  for (const ch of command) {
    if (quote) {
      if (ch === quote) quote = null;
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      word ??= '';
    } else if (/\s/.test(ch)) {
      if (word !== null) out.push(word);
      word = null;
    } else {
      word = (word ?? '') + ch;
    }
  }
  if (word !== null) out.push(word);
  return out;
}

const isGit = (word) => /(^|[\\/])git(\.exe)?$/i.test(word);
const HOOK_KEYS = new Set(['core.hookspath', 'sphaecricus.off']);

// A short-option cluster such as -nm: true if `letter` is set before an option that takes a value.
function inCluster(word, letter, takesValue) {
  if (!/^-[A-Za-z]+$/.test(word)) return false;
  for (const ch of word.slice(1)) {
    if (ch === letter) return true;
    if (takesValue.includes(ch)) return false;
  }
  return false;
}

const PUSH_VALUE_OPTIONS = new Set(['-o', '--push-option', '--repo', '--receive-pack', '--exec']);

// The branch each refspec writes to on the remote: "src:dst" writes dst, "name" writes name.
function pushTargets(rest) {
  const positional = [];
  for (let i = 0; i < rest.length; i++) {
    if (PUSH_VALUE_OPTIONS.has(rest[i])) i++;
    else if (!rest[i].startsWith('-')) positional.push(rest[i]);
  }
  const [remote = 'origin', ...specs] = positional;
  return { remote, branches: specs.map((s) => s.slice(s.lastIndexOf(':') + 1).replace(/^refs\/heads\//, '')) };
}

function checkGit(args, cwd) {
  let i = 0;
  for (; i < args.length && args[i].startsWith('-'); i++) {
    if (args[i] === '-C') i++;
    else if (args[i] === '-c') {
      const key = (args[++i] ?? '').split('=')[0].toLowerCase();
      if (HOOK_KEYS.has(key)) return RULES.hooksOff;
    }
  }
  const [sub, ...rest] = args.slice(i);
  if (sub === 'commit') {
    if (rest.some((w) => w === '--no-verify' || inCluster(w, 'n', 'mFCct'))) return RULES.noVerify;
  } else if (sub === 'push') {
    if (rest.includes('--no-verify')) return RULES.noVerify;
    const force = (w) => ['--force', '--mirror'].includes(w) || w.startsWith('--force-with-lease') || inCluster(w, 'f', 'o') || w.startsWith('+');
    if (rest.some(force)) return RULES.force;
    const { remote, branches } = pushTargets(rest);
    if (branches.length) {
      const main = defaultBranch(remote, cwd);
      if (branches.includes(main)) return toDefault(main);
    }
  } else if (sub === 'config') {
    const reads = rest.some((w) => ['--get', '--get-all', '--get-regexp', '--list', '-l', 'get', 'list'].includes(w));
    if (!reads && rest.some((w) => HOOK_KEYS.has(w.toLowerCase()))) return RULES.hooksOff;
  }
  return null;
}

// Returns the rule a command breaks, or null.
export function judge(command, cwd) {
  const [first, ...args] = words(command);
  return first && isGit(first) ? checkGit(args, cwd) : null;
}

// Reads one agent's PreToolUse payload; returns the text to print (empty for no decision).
export function guard(agent, payloadText) {
  try {
    const p = JSON.parse(payloadText);
    if (agent !== 'claude' || !['Bash', 'PowerShell'].includes(p.tool_name)) return '';
    const rule = judge(String(p.tool_input?.command ?? ''), p.cwd);
    if (!rule) return '';
    const reason = `sphaecricus: ${rule.message}. Fix: ${rule.fix}`;
    return JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } });
  } catch {
    return ''; // a guard that cannot read its input gives no decision rather than block all work
  }
}
