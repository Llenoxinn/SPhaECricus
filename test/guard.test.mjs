import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spx, tmp, repo, git } from './helpers.mjs';

const claude = (command, cwd = tmp(), tool = 'Bash') =>
  spx(['guard', 'claude'], { input: JSON.stringify({ tool_name: tool, tool_input: { command }, cwd }) });

function assertDenied(r, command) {
  assert.equal(r.code, 0, `${command}:\n${r.out}`);
  const out = JSON.parse(r.out);
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse', command);
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny', command);
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /Fix: /, command);
}

function assertNoDecision(r, command) {
  assert.equal(r.code, 0, `${command}:\n${r.out}`);
  assert.equal(r.out, '', command);
}

const DENIED = [
  'git commit --no-verify -m x',
  'git commit -nm x',
  'git push --no-verify',
  'git merge --no-verify x',
  'git rebase --no-verify main',
  'git push --force',
  'git push -f origin x',
  'git push --force-with-lease',
  'git push origin +feat/x',
  'git push --mirror',
  'git config core.hooksPath x',
  'git config --global core.hooksPath ""',
  'git config sphaecricus.off true',
  'git -c core.hooksPath=x commit -m y',
];

const ALLOWED = [
  'git commit -m "explain --no-verify"',
  'echo git push --force',
  'git config --get core.hooksPath',
  'git config core.hooksPath',
  'git push origin feat/x',
  'npm test',
];

test('AC-1: the Claude guard denies git commands that skip or switch off the checks, and only those', () => {
  for (const tool of ['Bash', 'PowerShell']) {
    for (const command of DENIED) assertDenied(claude(command, tmp(), tool), `${tool}: ${command}`);
    for (const command of ALLOWED) assertNoDecision(claude(command, tmp(), tool), `${tool}: ${command}`);
  }
});

test('AC-2: the guard denies an explicit push to the default branch, read from origin/HEAD in the payload cwd', () => {
  const bare = tmp();
  git(bare, 'init', '-q', '--bare', '-b', 'trunk');
  const dir = repo();
  git(dir, 'branch', '-m', 'trunk');
  git(dir, 'remote', 'add', 'origin', bare);
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'chore: root');
  git(dir, 'push', '-q', 'origin', 'trunk');
  git(dir, 'remote', 'set-head', 'origin', 'trunk');
  for (const command of ['git push origin trunk', 'git push -u origin HEAD:trunk', 'git push origin trunk:trunk']) {
    const r = claude(command, dir);
    assert.equal(r.code, 0, `${command}:\n${r.out}`);
    assert.match(r.out, /"permissionDecision":"deny"/, command);
    assert.match(r.out, /default branch/, command);
  }
  assertNoDecision(claude('git push origin main', dir), 'main is not the default branch here');
});

test('AC-3: the guard finds a git call after a chain, a new line, VAR=value, -C or -c', () => {
  const chained = [
    'cd sub && FOO=1 git -C x push -f',
    'npm test || git commit --no-verify -m x',
    'echo hi; git push --force',
    'cat x | git commit -n -m y',
    'npm test\ngit push --mirror',
    'git -c user.name=x commit --no-verify -m y',
  ];
  for (const command of chained) assertDenied(claude(command), command);
});

test('AC-4: the Antigravity guard reads run_command and prints its deny decision; allowed commands print nothing', () => {
  const antigravity = (CommandLine) =>
    spx(['guard', 'antigravity'], {
      input: JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine, Cwd: tmp() } }, stepIdx: 1, workspacePaths: [tmp()] }),
    });
  for (const command of DENIED) {
    const r = antigravity(command);
    assert.equal(r.code, 0, `${command}:\n${r.out}`);
    const out = JSON.parse(r.out);
    assert.equal(out.decision, 'deny', command);
    assert.match(out.reason, /Fix: /, command);
  }
  for (const command of ALLOWED) assertNoDecision(antigravity(command), command);
});

test('AC-5: no decision for other tools, bad input or an opted-out repo, and nothing from the payload runs', async () => {
  const { existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const dir = tmp();
  const raw = (input, agent = 'claude') => spx(['guard', agent], { input, cwd: dir });
  assertNoDecision(raw(JSON.stringify({ tool_name: 'Read', tool_input: { file_path: 'x' } })), 'Read tool');
  assertNoDecision(raw(JSON.stringify({ toolCall: { name: 'view_file', args: {} } }), 'antigravity'), 'view_file tool');
  assertNoDecision(raw(''), 'empty payload');
  assertNoDecision(raw('{not json'), 'malformed payload');
  assertNoDecision(raw(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git push --force' } }), 'nobody'), 'unknown agent');
  for (const command of ['git commit -m "$(touch pwned1)"', 'git commit -m `touch pwned2`', '$(touch pwned3)']) {
    assertNoDecision(claude(command, dir), command);
  }
  for (const f of ['pwned1', 'pwned2', 'pwned3']) assert.equal(existsSync(join(dir, f)), false, f);

  const off = repo();
  git(off, 'config', 'sphaecricus.off', 'true');
  assertNoDecision(claude('git push --force', off), 'sphaecricus.off repo');
});

test('AC-6: spx remind antigravity prints one ephemeral line pointing to the sphaecricus skill', () => {
  const r = spx(['remind', 'antigravity'], { input: JSON.stringify({ invocationNum: 1, initialNumSteps: 0 }) });
  assert.equal(r.code, 0, r.out);
  const out = JSON.parse(r.out);
  assert.equal(out.injectSteps.length, 1);
  const message = out.injectSteps[0].ephemeralMessage;
  assert.match(message, /sphaecricus/);
  assert.doesNotMatch(message, /\n/);
});
