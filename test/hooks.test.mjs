import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { repo, write, git, gitTry } from './helpers.mjs';

const TRACE = { ...process.env, SPHAECRICUS_TRACE: '1' };

function commit(dir, message = 'chore: test', env = TRACE) {
  const r = gitTry(dir, ['commit', '-q', '-m', message], undefined, env);
  return r;
}

function repoHook(dir, name, body) {
  const gitDir = git(dir, 'rev-parse', '--git-common-dir');
  write(join(dir, gitDir), `hooks/${name}`, `#!/bin/sh\n${body}\n`);
}

test('AC-9: SPhaECricus checks run first, then the repo hook, whose failure fails the commit', () => {
  const dir = repo({ hooks: true });
  repoHook(dir, 'pre-commit', 'echo "repo hook ran"; exit 1');
  write(dir, 'a.txt', 'hello\n');
  git(dir, 'add', 'a.txt');
  const r = commit(dir);
  assert.notEqual(r.code, 0, r.out);
  const ours = r.out.indexOf('sphaecricus: pre-commit checks ran');
  const theirs = r.out.indexOf('repo hook ran');
  assert.ok(ours >= 0, `our checks did not run:\n${r.out}`);
  assert.ok(theirs > ours, `repo hook did not run after ours:\n${r.out}`);
});

test('AC-10: with sphaecricus.off no check runs, and the repo hook still runs', () => {
  const dir = repo({ hooks: true });
  git(dir, 'config', 'sphaecricus.off', 'true');
  repoHook(dir, 'pre-commit', 'echo "repo hook ran"');
  write(dir, 'a.txt', 'hello\n');
  git(dir, 'add', 'a.txt');
  const r = commit(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /pre-commit checks ran/);
  assert.match(r.out, /repo hook ran/);
});
