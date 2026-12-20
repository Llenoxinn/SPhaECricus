import { defaultBranch, optedOut } from './git.mjs';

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

// The simple commands in a command line, as lists of words with quotes removed. An unquoted
// ; | & or new line ends a command (&& and || too); 'a b' and "a b" are one word.
function commands(line) {
  const out = [[]];
  let word = null;
  let quote = null;
  const endWord = () => {
    if (word !== null) out[out.length - 1].push(word);
    word = null;
  };
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      word ??= '';
    } else if (';|&\n'.includes(ch)) {
      endWord();
      out.push([]);
    } else if (/\s/.test(ch)) {
      endWord();
    } else {
      word = (word ?? '') + ch;
    }
  }
  endWord();
  return out.filter((c) => c.length);
}

const isAssignment = (word) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(word);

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
  // commit, push, merge, rebase and am all take --no-verify to skip their hooks.
  if (rest.includes('--no-verify')) return RULES.noVerify;
  if (sub === 'commit') {
    if (rest.some((w) => inCluster(w, 'n', 'mFCct'))) return RULES.noVerify;
  } else if (sub === 'push') {
    const force = (w) => ['--force', '--mirror'].includes(w) || w.startsWith('--force-with-lease') || inCluster(w, 'f', 'o') || w.startsWith('+');
    if (rest.some(force)) return RULES.force;
    const { remote, branches } = pushTargets(rest);
    if (branches.length) {
      const main = defaultBranch(remote, cwd);
      if (branches.includes(main)) return toDefault(main);
    }
  } else if (sub === 'config') {
    // A write gives the key a value or uses a write option; "git config core.hooksPath" only reads it.
    const key = rest.findIndex((w) => HOOK_KEYS.has(w.toLowerCase()));
    const reads = rest.some((w) => ['--get', '--get-all', '--get-regexp', '--list', '-l', 'get', 'list'].includes(w));
    const writes = rest.some((w) => ['--unset', '--unset-all', '--add', '--replace-all', 'set', 'unset'].includes(w)) || rest.slice(key + 1).some((w) => !w.startsWith('-'));
    if (key >= 0 && !reads && writes) return RULES.hooksOff;
  }
  return null;
}

// Returns the rule a command breaks, or null.
export function judge(line, cwd) {
  for (const words of commands(line)) {
    const [first, ...args] = words.slice(words.findIndex((w) => !isAssignment(w)));
    const rule = first && isGit(first) ? checkGit(args, cwd) : null;
    if (rule) return rule;
  }
  return null;
}

// Reads one agent's PreToolUse payload; returns the text to print (empty for no decision).
// Each agent's payload shape (shell command and its folder) and deny decision.
const AGENTS = {
  claude: {
    read: (p) => ['Bash', 'PowerShell'].includes(p.tool_name) && { command: p.tool_input?.command, cwd: p.cwd },
    deny: (reason) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }),
  },
  antigravity: {
    read: (p) => p.toolCall?.name === 'run_command' && { command: p.toolCall.args?.CommandLine, cwd: p.toolCall.args?.Cwd ?? p.workspacePaths?.[0] },
    deny: (reason) => ({ decision: 'deny', reason }),
  },
};

export function guard(agent, payloadText) {
  try {
    const call = AGENTS[agent].read(JSON.parse(payloadText));
    const rule = call && judge(String(call.command ?? ''), call.cwd);
    if (!rule || optedOut(call.cwd)) return '';
    return JSON.stringify(AGENTS[agent].deny(`sphaecricus: ${rule.message}. Fix: ${rule.fix}`));
  } catch {
    return ''; // a guard that cannot read its input gives no decision rather than block all work
  }
}

// The always-on pointer to the skill. Claude gets it in ~/.claude/CLAUDE.md; Antigravity, which
// has no global rules file, gets it before each model call (its PreInvocation hook).
export const POINTER =
  'For work in a repo, follow the sphaecricus skill: grill, spec, build test-first, then review by another model. Never skip or switch off the git hooks.';

export function remind(agent) {
  return agent === 'antigravity' ? JSON.stringify({ injectSteps: [{ ephemeralMessage: POINTER }] }) : '';
}
