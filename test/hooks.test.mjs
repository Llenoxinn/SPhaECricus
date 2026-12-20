import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { repo, write, git, gitTry } from './helpers.mjs';

const require = createRequire(import.meta.url);
const TRACE = { ...process.env, SPHAECRICUS_TRACE: '1' };

function commit(dir, message = 'chore: test', env = TRACE) {
  const r = gitTry(dir, ['commit', '-q', '-m', message], undefined, env);
  return r;
}

function repoHook(dir, name, body, shebang = '#!/bin/sh\n') {
  const { chmodSync } = require('node:fs');
  const path = write(join(dir, git(dir, 'rev-parse', '--git-common-dir')), `hooks/${name}`, `${shebang}${body}\n`);
  chmodSync(path, 0o755);
  return path;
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

  write(dir, 'CLAUDE.md', 'rules\n');
  git(dir, 'add', '-f', 'CLAUDE.md');
  const refusedNormally = commit(dir, 'update stuff');
  assert.equal(refusedNormally.code, 0, refusedNormally.out);

  const { tmp } = require('./helpers.mjs');
  const bare = tmp();
  git(bare, 'init', '-q', '--bare', '-b', 'main');
  git(dir, 'remote', 'add', 'origin', bare);
  repoHook(dir, 'pre-push', 'cat > pushed-refs.txt');
  assert.equal(gitTry(dir, ['push', '-q', 'origin', 'main'], undefined, TRACE).code, 0);
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'chore: on main');
  const toMain = gitTry(dir, ['push', '-q', 'origin', 'main'], undefined, TRACE);
  assert.equal(toMain.code, 0, toMain.out);
  assert.doesNotMatch(toMain.out, /pre-push checks ran/);
  const { readFileSync } = require('node:fs');
  assert.match(readFileSync(join(dir, 'pushed-refs.txt'), 'utf8'), /^refs\/heads\/main [0-9a-f]+ refs\/heads\/main /);
});

test('AC-11: pre-commit refuses agent files, .env, big binaries, home paths and secrets, never printing the secret', async () => {
  const { writeFileSync } = await import('node:fs');
  const dir = repo({ hooks: true });
  const ghToken = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const antKey = 'sk-ant-' + 'api03-abcdefghijklmnopqrstuvwxyz0123';
  const aws = 'AKIA' + 'ABCDEFGHIJKLMNOP';
  const pem = '-----BEGIN ' + 'RSA PRIVATE KEY-----';
  const cases = [
    ['AGENTS.md', 'rules\n'],
    ['CLAUDE.md', 'rules\n'],
    ['GEMINI.md', 'rules\n'],
    ['docs/devlog.md', 'log\n'],
    ['.claude/settings.json', '{}\n'],
    ['.agents/workflows/x.md', 'x\n'],
    ['.remember/now.md', 'x\n'],
    ['.env', 'A=1\n'],
    ['big.bin', Buffer.concat([Buffer.from([0]), Buffer.alloc(1024 * 1024 + 10, 1)])],
    ['win.txt', 'see C:\\Users\\' + 'alice\\notes\n'],
    ['mac.txt', 'see /Users/' + 'alice/notes\n'],
    ['linux.txt', 'see /home/' + 'alice/notes\n'],
    ['gh.txt', `first\ntoken = ${ghToken}\n`, 2],
    ['ant.txt', `key=${antKey}\n`, 1],
    ['aws.txt', `one\ntwo\nid ${aws}\n`, 3],
    ['pem.txt', `${pem}\nabc\n`, 1],
  ];
  for (const [file, content, secretLine] of cases) {
    write(dir, file, '');
    writeFileSync(join(dir, file), content);
    git(dir, 'add', '-f', file);
    const r = commit(dir);
    assert.notEqual(r.code, 0, `${file} was not refused:\n${r.out}`);
    assert.ok(r.out.includes(file), `${file} not named:\n${r.out}`);
    assert.match(r.out, /Fix: /, file);
    if (secretLine) assert.ok(r.out.includes(`${file}:${secretLine} `), `${file}: line ${secretLine} not named:\n${r.out}`);
    for (const secret of [ghToken, antKey, aws, pem, 'alice']) {
      assert.ok(!r.out.includes(secret), `${file}: output leaked ${secret}`);
    }
    git(dir, 'rm', '-q', '--cached', file);
  }
  write(dir, 'ok.txt', 'placeholder C:\\Users\\<name> and ghp_... are fine\n');
  git(dir, 'add', 'ok.txt');
  const ok = commit(dir);
  assert.equal(ok.code, 0, ok.out);
});

test('AC-12: pre-commit runs check-spec on a staged spec and refuses a broken one', async () => {
  const { spec } = await import('./helpers.mjs');
  const dir = repo({ hooks: true });
  write(dir, 'docs/specs/f/spec.md', spec({ extra: 'OPEN: not decided' }));
  git(dir, 'add', '.');
  const bad = commit(dir, 'docs(spec): add f');
  assert.notEqual(bad.code, 0, bad.out);
  assert.match(bad.out, /docs\/specs\/f\/spec\.md:15/);
  assert.match(bad.out, /Fix: answer the question/);
  write(dir, 'docs/specs/f/spec.md', spec());
  git(dir, 'add', '.');
  const good = commit(dir, 'docs(spec): add f');
  assert.equal(good.code, 0, good.out);
});

test('AC-13: commit-msg refuses non-conventional subjects and AI co-author trailers', () => {
  const dir = repo({ hooks: true });
  const tries = [
    ['update stuff', false],
    ['Feat: capital type', false],
    ['feat: add login', true],
    ['fix(auth): handle empty email', true],
    ['chore!: drop node 18', true],
    ['feat: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>', false],
    ['feat: x\n\nCo-authored-by: Gemini <gemini@google.com>', false],
    ['feat: x\n\nCo-Authored-By: Antigravity Agent <a@b.c>', false],
    ['feat: x\n\nCo-Authored-By: Jane Doe <jane@example.com>', true],
  ];
  for (const [message, allowed] of tries) {
    const r = gitTry(dir, ['commit', '-q', '--allow-empty', '-m', message]);
    assert.equal(r.code === 0, allowed, `${JSON.stringify(message)}:\n${r.out}`);
    if (!allowed) assert.match(r.out, /Fix: /, message);
  }
});

test('AC-14: commit-msg refuses test(AC-n) when the branch spec has no AC-n; skipped without docs/specs', async () => {
  const { spec } = await import('./helpers.mjs');
  const dir = repo({ hooks: true });
  write(dir, 'docs/specs/f/spec.md', spec());
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'docs(spec): add f');
  git(dir, 'switch', '-q', '-c', 'feat/f');
  const known = gitTry(dir, ['commit', '-q', '--allow-empty', '-m', 'test(AC-2): second']);
  assert.equal(known.code, 0, known.out);
  const unknown = gitTry(dir, ['commit', '-q', '--allow-empty', '-m', 'test(AC-7): stray']);
  assert.notEqual(unknown.code, 0, unknown.out);
  assert.match(unknown.out, /AC-7/);
  assert.match(unknown.out, /Fix: /);

  const plain = repo({ hooks: true });
  git(plain, 'switch', '-q', '-c', 'feat/f');
  const skipped = gitTry(plain, ['commit', '-q', '--allow-empty', '-m', 'test(AC-7): no specs here']);
  assert.equal(skipped.code, 0, skipped.out);
});

test('AC-19: repo hooks run as git runs them: #! is honoured, no #! and folders are skipped', async () => {
  const { existsSync, rmSync, mkdirSync } = await import('node:fs');
  const dir = repo({ hooks: true });
  const stage = (n) => {
    write(dir, `f${n}.txt`, `${n}\n`);
    git(dir, 'add', `f${n}.txt`);
  };

  const plain = repoHook(dir, 'pre-commit', 'echo ran > marker.txt', '');
  stage(1);
  const noShebang = commit(dir);
  assert.equal(noShebang.code, 0, noShebang.out);
  assert.equal(existsSync(join(dir, 'marker.txt')), false, 'a hook with no #! line was run');

  repoHook(dir, 'pre-commit', 'console.error("node hook ran");', '#!/usr/bin/env node\n');
  stage(2);
  const node = commit(dir);
  assert.equal(node.code, 0, node.out);
  assert.match(node.out, /node hook ran/);

  rmSync(plain);
  mkdirSync(plain);
  stage(3);
  const folder = commit(dir);
  assert.equal(folder.code, 0, folder.out);
});

test('AC-20: pre-commit checks a file that replaced a symlink, and skips a submodule', () => {
  const dir = repo({ hooks: true });
  const token = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const blob = (text) => gitTry(dir, ['hash-object', '-w', '--stdin'], text).out.trim();
  const link = blob('target');
  git(dir, 'update-index', '--add', '--cacheinfo', `120000,${link},secret.txt`);
  assert.equal(commit(dir, 'chore: add a link').code, 0);

  git(dir, 'update-index', '--cacheinfo', `100644,${blob(`token = ${token}\n`)},secret.txt`);
  const typechange = commit(dir, 'feat: replace the link');
  assert.notEqual(typechange.code, 0, `typechange was not checked:\n${typechange.out}`);
  assert.ok(typechange.out.includes('secret.txt'), typechange.out);
  assert.ok(!typechange.out.includes(token), 'the token was printed');
  git(dir, 'update-index', '--cacheinfo', `120000,${link},secret.txt`);

  git(dir, 'update-index', '--add', '--cacheinfo', `160000,${git(dir, 'rev-parse', 'HEAD')},submod`);
  const submodule = commit(dir, 'chore: add a submodule');
  assert.equal(submodule.code, 0, submodule.out);
});

test('AC-21: pre-commit refuses other spellings of agent files, .env, Windows home paths and spec paths', async () => {
  const { spec } = await import('./helpers.mjs');
  const dir = repo({ hooks: true });
  const cases = [
    ['claude.md', 'rules\n'],
    ['.ENV', 'A=1\n'],
    ['.CLAUDE/settings.json', '{}\n'],
    ['DOCS/devlog.md', 'log\n'],
    ['low.txt', 'see c:\\users\\' + 'alice\\notes\n'],
    ['DOCS/specs/f/spec.md', spec({ extra: 'OPEN: not decided' })],
  ];
  for (const [file, content] of cases) {
    write(dir, file, content);
    git(dir, 'add', '-f', file);
    const r = commit(dir);
    assert.notEqual(r.code, 0, `${file} was not refused:\n${r.out}`);
    assert.ok(r.out.includes(file), `${file} not named:\n${r.out}`);
    git(dir, 'rm', '-q', '--cached', file);
  }
});

test('AC-22: no refusal prints a secret or a user name, from a spec line or a commit subject', async () => {
  const { spec } = await import('./helpers.mjs');
  const dir = repo({ hooks: true });
  const token = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const extra = `- token: ${token}\n- see C:\\Users\\` + 'alice\\notes';
  write(dir, 'docs/specs/f/spec.md', spec({ extra }));
  git(dir, 'add', '.');
  const specLine = commit(dir, 'docs(spec): add f');
  assert.notEqual(specLine.code, 0, specLine.out);
  assert.match(specLine.out, /not shaped/);
  assert.ok(!specLine.out.includes(token), `token printed:\n${specLine.out}`);
  assert.ok(!specLine.out.includes('alice'), `user name printed:\n${specLine.out}`);

  const subject = gitTry(dir, ['commit', '-q', '--allow-empty', '-m', token]);
  assert.notEqual(subject.code, 0, subject.out);
  assert.ok(!subject.out.includes(token), `token printed:\n${subject.out}`);
});

test('AC-23: test(AC-n)!: is checked against the spec and counts as proof', async () => {
  const { spec, spx } = await import('./helpers.mjs');
  const dir = repo({ hooks: true });
  write(dir, 'docs/specs/f/spec.md', spec());
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'docs(spec): add f');
  git(dir, 'switch', '-q', '-c', 'feat/f');
  const stray = gitTry(dir, ['commit', '-q', '--allow-empty', '-m', 'test(AC-9)!: stray']);
  assert.notEqual(stray.code, 0, stray.out);
  assert.match(stray.out, /AC-9/);

  git(dir, 'commit', '-q', '--allow-empty', '-m', 'test(AC-1): first');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'test(AC-2)!: second');
  const r = spx(['proof', 'docs/specs/f/spec.md'], { cwd: dir });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^AC-2 [0-9a-f]{7,}/m);
});

test('AC-25: commit-msg skips comment lines that use core.commentChar', () => {
  const dir = repo({ hooks: true });
  git(dir, 'config', 'core.commentChar', ';');
  const file = write(dir, '../msg-ac25.txt', '; a comment line\nfeat: valid subject\n');
  const r = gitTry(dir, ['commit', '-q', '--allow-empty', '--cleanup=strip', '-F', file]);
  assert.equal(r.code, 0, r.out);
  assert.equal(git(dir, 'log', '-1', '--format=%s'), 'feat: valid subject');
});

test('AC-26: a URL whose path holds /home/<name> is not a home folder path', () => {
  const dir = repo({ hooks: true });
  write(dir, 'links.md', 'see https://example.com/home/' + 'alice/page and http://x.org/Users/' + 'bob\n');
  git(dir, 'add', 'links.md');
  const r = commit(dir, 'docs: add links');
  assert.equal(r.code, 0, r.out);
});

test('AC-27: pre-commit checks 2000 staged files in under 30 seconds', async () => {
  const { writeFileSync } = await import('node:fs');
  const dir = repo({ hooks: true });
  for (let i = 0; i < 2000; i++) writeFileSync(join(dir, `f${i}.txt`), `line ${i}\n`);
  git(dir, 'add', '.');
  const start = Date.now();
  const r = commit(dir, 'chore: many files');
  const seconds = (Date.now() - start) / 1000;
  assert.equal(r.code, 0, r.out);
  assert.ok(seconds < 30, `took ${seconds} s`);
});
