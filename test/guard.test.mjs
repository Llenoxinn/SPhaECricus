import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spx, tmp } from './helpers.mjs';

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
  'git push origin feat/x',
  'npm test',
];

test('AC-1: the Claude guard denies git commands that skip or switch off the checks, and only those', () => {
  for (const tool of ['Bash', 'PowerShell']) {
    for (const command of DENIED) assertDenied(claude(command, tmp(), tool), `${tool}: ${command}`);
    for (const command of ALLOWED) assertNoDecision(claude(command, tmp(), tool), `${tool}: ${command}`);
  }
});
