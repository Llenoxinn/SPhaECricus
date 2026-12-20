import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repo, tmp, git, gitTry } from './helpers.mjs';

const empty = (dir, message) => git(dir, 'commit', '-q', '--allow-empty', '-m', message);

function withRemote(defaultBranch = 'main') {
  const bare = tmp();
  git(bare, 'init', '-q', '--bare', '-b', defaultBranch);
  const dir = repo({ hooks: true });
  if (defaultBranch !== 'main') git(dir, 'branch', '-m', defaultBranch);
  git(dir, 'remote', 'add', 'origin', bare);
  empty(dir, 'chore: root');
  return dir;
}

test('AC-15: pre-push allows the first push, then refuses the default branch and force-pushes', () => {
  const dir = withRemote();
  const first = gitTry(dir, ['push', '-q', 'origin', 'main']);
  assert.equal(first.code, 0, `first push of a new repo:\n${first.out}`);

  empty(dir, 'feat: on main');
  const direct = gitTry(dir, ['push', '-q', 'origin', 'main']);
  assert.notEqual(direct.code, 0, direct.out);
  assert.match(direct.out, /default branch/);
  assert.match(direct.out, /Fix: /);

  git(dir, 'switch', '-q', '-c', 'feat/x');
  empty(dir, 'feat: one');
  const branch = gitTry(dir, ['push', '-q', 'origin', 'feat/x']);
  assert.equal(branch.code, 0, branch.out);
  empty(dir, 'feat: two');
  const forward = gitTry(dir, ['push', '-q', 'origin', 'feat/x']);
  assert.equal(forward.code, 0, `fast-forward:\n${forward.out}`);

  git(dir, 'reset', '-q', '--hard', 'HEAD~1');
  empty(dir, 'feat: rewritten');
  const forced = gitTry(dir, ['push', '-q', '--force', 'origin', 'feat/x']);
  assert.notEqual(forced.code, 0, forced.out);
  assert.match(forced.out, /fast-forward/);
  assert.match(forced.out, /Fix: /);
});

test('AC-15: the default branch comes from origin/HEAD when it is set', () => {
  const dir = withRemote('trunk');
  assert.equal(gitTry(dir, ['push', '-q', 'origin', 'trunk']).code, 0);
  git(dir, 'remote', 'set-head', 'origin', 'trunk');
  empty(dir, 'feat: on trunk');
  const direct = gitTry(dir, ['push', '-q', 'origin', 'trunk']);
  assert.notEqual(direct.code, 0, direct.out);
  assert.match(direct.out, /default branch/);
});

test('AC-24: a push to the default branch by URL takes the default branch from origin/HEAD', () => {
  const dir = withRemote('trunk');
  assert.equal(gitTry(dir, ['push', '-q', 'origin', 'trunk']).code, 0);
  git(dir, 'remote', 'set-head', 'origin', 'trunk');
  empty(dir, 'feat: on trunk');
  const url = git(dir, 'remote', 'get-url', 'origin');
  const direct = gitTry(dir, ['push', '-q', url, 'trunk']);
  assert.notEqual(direct.code, 0, direct.out);
  assert.match(direct.out, /default branch "trunk"/);
});
