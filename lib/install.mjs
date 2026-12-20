// spx install / uninstall: set up this checkout for both agents on this machine, and take it
// away again. Changes only its own entries and refuses to touch what it did not write.
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, realpathSync, rmdirSync, rmSync, symlinkSync, unlinkSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { POINTER } from './guard.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = join(CHECKOUT, 'skills', 'sphaecricus');
// Git for Windows ignores a /c/... hooks path without a warning, so it is always written C:/...
const HOOKS = join(CHECKOUT, 'git-hooks').replace(/\\/g, '/');
// Agent hook commands: forward slashes and a quoted path run the same in cmd /c and Git Bash.
const SPX = `node "${CHECKOUT.replace(/\\/g, '/')}/bin/spx.mjs"`;
const CLAUDE_GUARD = { matcher: 'Bash|PowerShell', hooks: [{ type: 'command', command: `${SPX} guard claude`, timeout: 10 }] };
// Ours whatever the checkout's path was when it was written.
const isOurGroup = (group) => group?.hooks?.some((h) => /spx\.mjs" guard claude$/.test(h.command ?? ''));


function samePath(a, b) {
  const norm = (p) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p));
  return norm(a) === norm(b);
}

function isLink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function linksTo(path, target) {
  try {
    return isLink(path) && samePath(realpathSync(path), realpathSync(target));
  } catch {
    return false;
  }
}

function linkSkill(agent, step) {
  const at = join(agent.skills, 'sphaecricus');
  mkdirSync(agent.skills, { recursive: true });
  if (linksTo(at, SKILL)) return step.ok(`${at} already links to the skill`);
  if (existsSync(at) || isLink(at)) {
    return step.fail(`${at} exists and is not a link to ${SKILL}`, 'move it away, then run spx install again.');
  }
  symlinkSync(SKILL, at, 'junction'); // the type is used on Windows only
  step.ok(`linked ${at}`);
}

// Removes a link, never what it points to: unlink for a symlink, rmdir (not recursive) for a
// Windows junction, which unlink may refuse.
function removeLink(path) {
  try {
    unlinkSync(path);
  } catch {
    rmdirSync(path);
  }
}

// The old dex-* skills now live in this one: drop their links into an Agentic Dev skills folder.
const OLD_SKILLS = /[\\/]agentic[ -]dev[\\/]skills[\\/]dex-/i;

function removeDexLinks(agent, step) {
  for (const name of readdirSync(agent.skills)) {
    const path = join(agent.skills, name);
    if (name.startsWith('dex-') && isLink(path) && OLD_SKILLS.test(readlinkSync(path))) {
      removeLink(path);
      step.ok(`removed the old link ${path}`);
    }
  }
}

function globalConfig(...args) {
  try {
    return execFileSync('git', ['config', '--global', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return ''; // not set
  }
}

// A wrong hooks path switches every check off silently, so a real commit has to show they ran.
function trialCommit() {
  const dir = mkdtempSync(join(tmpdir(), 'spx-trial-'));
  try {
    const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, SPHAECRICUS_TRACE: '1' } });
    git('init', '-q');
    const r = git('-c', 'user.name=spx', '-c', 'user.email=spx@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'chore: trial');
    return r.status === 0 && r.stderr.includes('sphaecricus: pre-commit checks ran');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function setGitHooks(step) {
  const current = globalConfig('--get', 'core.hooksPath');
  if (current && !samePath(current, HOOKS)) {
    return step.fail(`the global core.hooksPath is already "${current}"`, `if it is not in use, run git config --global --unset core.hooksPath, then spx install again.`);
  }
  if (!current) globalConfig('core.hooksPath', HOOKS);
  if (trialCommit()) return step.ok(`git hooks: a trial commit ran the checks from ${HOOKS}`);
  if (!current) globalConfig('--unset', 'core.hooksPath');
  step.fail('a trial commit did not run the checks, so core.hooksPath was not kept', 'check that git and node run from this terminal, then run spx install again.');
}

// Reads a JSON settings file (missing means {}), lets change() edit it, and writes it back
// through a temporary file, so a crash cannot leave it half written. Refuses invalid JSON.
function editJson(path, change, step) {
  let value = {};
  if (existsSync(path)) {
    try {
      value = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      return step.fail(`${path} is not valid JSON, so it was left as it was`, 'fix the file by hand, then run spx install again.');
    }
  }
  change(value);
  writeWhole(path, `${JSON.stringify(value, null, 2)}\n`);
  step.ok(`updated ${path}`);
}

// Writes through a temporary file, so a crash cannot leave the user's file half written.
function writeWhole(path, text) {
  writeFileSync(`${path}.spx-tmp`, text);
  renameSync(`${path}.spx-tmp`, path);
}

const BLOCK = `<!-- sphaecricus:start -->\n${POINTER}\n<!-- sphaecricus:end -->\n`;
const withoutBlock = (text) => text.replace(/\n?<!-- sphaecricus:start -->[\s\S]*?<!-- sphaecricus:end -->\n?/, '');

// The always-on pointer, as one marked block after the user's own text.
function addPointer(path, step) {
  const own = withoutBlock(existsSync(path) ? readFileSync(path, 'utf8') : '');
  writeWhole(path, own ? `${own}${own.endsWith('\n') ? '' : '\n'}\n${BLOCK}` : BLOCK);
  step.ok(`pointer block in ${path}`);
}

function addClaudeGuard(settings) {
  settings.hooks ??= {};
  settings.hooks.PreToolUse = [...(settings.hooks.PreToolUse ?? []).filter((g) => !isOurGroup(g)), CLAUDE_GUARD];
}

const ANTIGRAVITY_HOOK = {
  PreToolUse: [{ matcher: 'run_command', hooks: [{ type: 'command', command: `${SPX} guard antigravity`, timeout: 10 }] }],
  PreInvocation: [{ type: 'command', command: `${SPX} remind antigravity`, timeout: 10 }],
};

function addAntigravityHook(hooks) {
  hooks.sphaecricus = ANTIGRAVITY_HOOK; // a named hook: Antigravity runs it beside the others
}

// Each agent: its folder, where skills are linked, and the settings file that gets our hook.
const agents = (home) => [
  {
    name: 'Claude Code',
    root: join(home, '.claude'),
    skills: join(home, '.claude', 'skills'),
    settings: join(home, '.claude', 'settings.json'),
    addHook: addClaudeGuard,
    rules: join(home, '.claude', 'CLAUDE.md'),
  },
  {
    name: 'Antigravity',
    root: join(home, '.gemini'),
    skills: join(home, '.gemini', 'config', 'skills'),
    settings: join(home, '.gemini', 'config', 'hooks.json'),
    addHook: addAntigravityHook,
  },
];

// Collects step results: one line each, and the exit code.
function steps(log) {
  let code = 0;
  return {
    ok: (message) => log(`OK ${message}`),
    skip: (message) => log(`skip ${message}`),
    fail: (message, fix) => {
      log(`FAIL ${message}`);
      log(`  Fix: ${fix}`);
      code = 1;
    },
    code: () => code,
  };
}

export function install(home, log) {
  const step = steps(log);
  for (const agent of agents(home)) {
    if (!existsSync(agent.root)) {
      step.skip(`${agent.name}: ${agent.root} not found`);
      continue;
    }
    linkSkill(agent, step);
    removeDexLinks(agent, step);
    editJson(agent.settings, agent.addHook, step);
    if (agent.rules) addPointer(agent.rules, step);
  }
  setGitHooks(step);
  return step.code();
}
