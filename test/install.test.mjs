import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, lstatSync, realpathSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spx, tmp, ROOT, git } from './helpers.mjs';

const SKILL = join(ROOT, 'skills', 'sphaecricus');
const same = (a, b) => realpathSync(a).toLowerCase() === realpathSync(b).toLowerCase();

// A made-up home with the agent folders asked for, and its own empty global git config.
function fakeHome({ claude = true, gemini = true } = {}) {
  const home = tmp();
  if (claude) mkdirSync(join(home, '.claude', 'skills'), { recursive: true });
  if (gemini) mkdirSync(join(home, '.gemini', 'config', 'skills'), { recursive: true });
  const gitConfig = join(tmp(), 'gitconfig');
  writeFileSync(gitConfig, '');
  return { home, gitConfig };
}

function run(cmd, { home, gitConfig }) {
  return spx([cmd], { env: { ...process.env, HOME: home, USERPROFILE: home, GIT_CONFIG_GLOBAL: gitConfig } });
}

const skillDirs = (home) => [join(home, '.claude', 'skills'), join(home, '.gemini', 'config', 'skills')];

test('AC-7: install links the skill for both agents, twice is the same, and a foreign folder is left alone', () => {
  const h = fakeHome();
  for (let i = 0; i < 2; i++) {
    const r = run('install', h);
    assert.equal(r.code, 0, `run ${i + 1}:\n${r.out}`);
    for (const dir of skillDirs(h.home)) {
      const link = join(dir, 'sphaecricus');
      assert.ok(lstatSync(link).isSymbolicLink(), `${link} is not a link`);
      assert.ok(same(link, SKILL), `${link} points elsewhere`);
    }
  }

  const foreign = fakeHome();
  const mine = join(foreign.home, '.claude', 'skills', 'sphaecricus');
  mkdirSync(mine);
  writeFileSync(join(mine, 'SKILL.md'), 'my own\n');
  const r = run('install', foreign);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /Fix: /);
  assert.ok(!lstatSync(mine).isSymbolicLink(), 'the foreign folder was replaced');
  assert.ok(existsSync(join(mine, 'SKILL.md')));
});

test('AC-8: install removes dex-* links into Agentic Dev only, and never their targets', async () => {
  const { symlinkSync, readdirSync } = await import('node:fs');
  const h = fakeHome();
  const old = tmp();
  const target = (dir, name) => {
    const p = join(old, dir, name);
    mkdirSync(p, { recursive: true });
    writeFileSync(join(p, 'SKILL.md'), `${name}\n`);
    return p;
  };
  const claudeSkills = join(h.home, '.claude', 'skills');
  const geminiSkills = join(h.home, '.gemini', 'config', 'skills');
  const flow = target('Agentic Dev/skills', 'dex-flow');
  const tdd = target('Agentic-Dev/skills', 'dex-tdd');
  const other = target('elsewhere', 'dex-other');
  symlinkSync(flow, join(claudeSkills, 'dex-flow'), 'junction');
  symlinkSync(tdd, join(geminiSkills, 'dex-tdd'), 'junction');
  symlinkSync(other, join(claudeSkills, 'dex-other'), 'junction');
  mkdirSync(join(claudeSkills, 'dex-real'));

  const r = run('install', h);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(readdirSync(claudeSkills).sort(), ['dex-other', 'dex-real', 'sphaecricus']);
  assert.deepEqual(readdirSync(geminiSkills).sort(), ['sphaecricus']);
  for (const p of [flow, tdd, other]) assert.ok(existsSync(join(p, 'SKILL.md')), `${p} was touched`);
});

const hooksPath = ({ gitConfig }) => {
  try {
    return git(tmp(), 'config', '--file', gitConfig, '--get', 'core.hooksPath');
  } catch {
    return '';
  }
};

test('AC-9: install sets the global hooks path with forward slashes and proves it with a trial commit', () => {
  const h = fakeHome();
  const r = run('install', h);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^OK git hooks/m);
  assert.equal(hooksPath(h), join(ROOT, 'git-hooks').replace(/\\/g, '/'));

  const taken = fakeHome();
  writeFileSync(taken.gitConfig, '[core]\n\thooksPath = C:/somewhere/else\n');
  const refused = run('install', taken);
  assert.equal(refused.code, 1, refused.out);
  assert.match(refused.out, /Fix: /);
  assert.equal(hooksPath(taken), 'C:/somewhere/else');
});

const ORCA_GROUP = { matcher: '*', hooks: [{ type: 'command', command: 'C:/orca/agent-hook.exe claude', timeout: 10 }] };
const CLAUDE_SETTINGS = {
  attribution: { commit: '', pr: '' },
  hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'C:/orca/agent-hook.exe claude' }] }], PreToolUse: [ORCA_GROUP] },
  model: 'opus',
};
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

test("AC-10: install adds one Claude PreToolUse guard group and keeps every other setting, Orca's hooks included", async () => {
  const { readFileSync } = await import('node:fs');
  const h = fakeHome();
  const file = join(h.home, '.claude', 'settings.json');
  writeJson(file, CLAUDE_SETTINGS);
  for (let i = 0; i < 2; i++) assert.equal(run('install', h).code, 0, `run ${i + 1}`);
  const after = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(after.attribution, CLAUDE_SETTINGS.attribution);
  assert.equal(after.model, 'opus');
  assert.deepEqual(after.hooks.SessionStart, CLAUDE_SETTINGS.hooks.SessionStart);
  assert.deepEqual(after.hooks.PreToolUse[0], ORCA_GROUP);
  const guards = after.hooks.PreToolUse.filter((g) => g.hooks.some((x) => x.command.includes('spx.mjs" guard claude')));
  assert.equal(guards.length, 1, JSON.stringify(after.hooks.PreToolUse));
  assert.equal(guards[0].matcher, 'Bash|PowerShell');

  const broken = fakeHome();
  const bad = join(broken.home, '.claude', 'settings.json');
  writeFileSync(bad, '{ "oops": ');
  const r = run('install', broken);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /Fix: /);
  assert.equal(readFileSync(bad, 'utf8'), '{ "oops": ');
});

test("AC-11: install sets the sphaecricus named hook for Antigravity and keeps Orca's", async () => {
  const { readFileSync } = await import('node:fs');
  const h = fakeHome();
  const file = join(h.home, '.gemini', 'config', 'hooks.json');
  const orca = { 'orca-status': { PreToolUse: [ORCA_GROUP], Stop: [{ type: 'command', command: 'C:/orca/stop.cmd' }] } };
  writeJson(file, orca);
  for (let i = 0; i < 2; i++) assert.equal(run('install', h).code, 0, `run ${i + 1}`);
  const after = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(after['orca-status'], orca['orca-status']);
  const ours = after.sphaecricus;
  assert.equal(ours.PreToolUse.length, 1);
  assert.equal(ours.PreToolUse[0].matcher, 'run_command');
  assert.match(ours.PreToolUse[0].hooks[0].command, /spx\.mjs" guard antigravity$/);
  assert.equal(ours.PreInvocation.length, 1);
  assert.match(ours.PreInvocation[0].command, /spx\.mjs" remind antigravity$/);

  const broken = fakeHome();
  const bad = join(broken.home, '.gemini', 'config', 'hooks.json');
  writeFileSync(bad, 'nope');
  assert.equal(run('install', broken).code, 1);
  assert.equal(readFileSync(bad, 'utf8'), 'nope');
});

test('AC-12: install keeps one sphaecricus block in CLAUDE.md and leaves the user text alone', async () => {
  const { readFileSync } = await import('node:fs');
  const blocks = (text) => text.split('<!-- sphaecricus:start -->').length - 1;

  const fresh = fakeHome();
  assert.equal(run('install', fresh).code, 0);
  const created = readFileSync(join(fresh.home, '.claude', 'CLAUDE.md'), 'utf8');
  assert.equal(blocks(created), 1);
  assert.match(created, /sphaecricus skill/);
  assert.match(created, /<!-- sphaecricus:end -->/);

  const h = fakeHome();
  const file = join(h.home, '.claude', 'CLAUDE.md');
  writeFileSync(file, '# My rules\n\nBe brief.\n');
  for (let i = 0; i < 2; i++) assert.equal(run('install', h).code, 0, `run ${i + 1}`);
  const text = readFileSync(file, 'utf8');
  assert.ok(text.startsWith('# My rules\n\nBe brief.\n'), text);
  assert.equal(blocks(text), 1, text);
});

test('AC-13: uninstall takes away everything install added and leaves every file as it was', async () => {
  const { readFileSync, symlinkSync, readdirSync } = await import('node:fs');
  const h = fakeHome();
  const files = [
    join(h.home, '.claude', 'settings.json'),
    join(h.home, '.gemini', 'config', 'hooks.json'),
    join(h.home, '.claude', 'CLAUDE.md'),
  ];
  writeJson(files[0], CLAUDE_SETTINGS);
  writeJson(files[1], { 'orca-status': { PreToolUse: [ORCA_GROUP] } });
  writeFileSync(files[2], '# My rules\n\nBe brief.\n');
  const before = files.map((f) => readFileSync(f, 'utf8'));
  const old = join(tmp(), 'Agentic Dev', 'skills', 'dex-flow');
  mkdirSync(old, { recursive: true });
  symlinkSync(old, join(h.home, '.claude', 'skills', 'dex-flow'), 'junction');

  assert.equal(run('install', h).code, 0);
  const r = run('uninstall', h);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(files.map((f) => readFileSync(f, 'utf8')), before);
  for (const dir of skillDirs(h.home)) assert.deepEqual(readdirSync(dir), [], `${dir} is not empty`);
  assert.equal(hooksPath(h), '');

  const fresh = fakeHome();
  assert.equal(run('install', fresh).code, 0);
  assert.equal(run('uninstall', fresh).code, 0);
  for (const f of ['.claude/settings.json', '.gemini/config/hooks.json', '.claude/CLAUDE.md']) {
    assert.equal(existsSync(join(fresh.home, f)), false, `${f} is left behind`);
  }

  const taken = fakeHome();
  writeFileSync(taken.gitConfig, '[core]\n\thooksPath = C:/somewhere/else\n');
  assert.equal(run('uninstall', taken).code, 0);
  assert.equal(hooksPath(taken), 'C:/somewhere/else');
});

test('AC-14: an agent folder that is missing is skipped with a line, and the rest is done', () => {
  const noGemini = fakeHome({ gemini: false });
  for (const cmd of ['install', 'uninstall']) {
    const r = run(cmd, noGemini);
    assert.equal(r.code, 0, `${cmd}:\n${r.out}`);
    assert.match(r.out, /^skip Antigravity/m, cmd);
    if (cmd === 'install') assert.ok(lstatSync(join(noGemini.home, '.claude', 'skills', 'sphaecricus')).isSymbolicLink());
  }
  assert.equal(existsSync(join(noGemini.home, '.gemini')), false, '.gemini was created');

  const noClaude = fakeHome({ claude: false });
  const r = run('install', noClaude);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^skip Claude Code/m);
  assert.match(r.out, /^OK git hooks/m);
  assert.equal(existsSync(join(noClaude.home, '.claude')), false, '.claude was created');
});
