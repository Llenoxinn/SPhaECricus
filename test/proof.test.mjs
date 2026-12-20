import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { repo, write, git, spx, spec, tmp } from './helpers.mjs';

function featureRepo(subjects) {
  const dir = repo();
  write(dir, 'docs/specs/f/spec.md', spec());
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'docs(spec): add f');
  git(dir, 'switch', '-q', '-c', 'feat/f');
  for (const s of subjects) git(dir, 'commit', '-q', '--allow-empty', '-m', s);
  return dir;
}

const proof = (dir) => spx(['proof', 'docs/specs/f/spec.md'], { cwd: dir });

test('AC-6: every criterion with a test commit prints one line each and exits 0', () => {
  const dir = featureRepo(['test(AC-1): first', 'feat(AC-1): code', 'test(AC-2): second']);
  const r = proof(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^AC-1 [0-9a-f]{7,}/m);
  assert.match(r.out, /^AC-2 [0-9a-f]{7,}/m);
});

test('AC-7: a criterion with no test commit is listed as missing with a Fix', () => {
  const r = proof(featureRepo(['test(AC-1): first']));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /missing.*AC-2/i);
  assert.match(r.out, /Fix: write a failing test for AC-2, commit it as test\(AC-2\): \.\.\., then make it pass\./);
});

test('AC-8: a test commit for a criterion the spec does not have is named as unknown', () => {
  const r = proof(featureRepo(['test(AC-1): first', 'test(AC-2): second', 'test(AC-9): stray']));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /unknown.*AC-9/i);
});

test('AC-16: a Base shaped like a git option is refused, proves nothing and writes no file', async () => {
  const { existsSync, readdirSync } = await import('node:fs');
  const dir = featureRepo([]);
  const out = `${dir.replace(/\\/g, '/')}/injected`;
  const bases = [`--output=${out}`, '--format=%h%x00test(AC-1):%x20fake%n%h%x00test(AC-2):%x20fake'];
  for (const base of bases) {
    write(dir, 'docs/specs/f/spec.md', spec({ base }));
    const r = proof(dir);
    assert.equal(r.code, 1, `${base}:\n${r.out}`);
    assert.match(r.out, /cannot read commits since Base/);
    assert.match(r.out, /Fix: /);
    assert.doesNotMatch(r.out, /^AC-\d+ /m, base);
  }
  assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith('injected')), []);
  assert.equal(existsSync(`${out}..HEAD`), false);
});

test('AC-17: proof reads the repo that holds the spec; a missing path fails cleanly', () => {
  const dir = featureRepo(['test(AC-1): first', 'test(AC-2): second']);
  const outside = spx(['proof', join(dir, 'docs', 'specs', 'f', 'spec.md')], { cwd: tmp() });
  assert.equal(outside.code, 0, outside.out);
  assert.match(outside.out, /^AC-2 [0-9a-f]{7,}/m);

  const missing = join(dir, 'docs', 'specs', 'nope', 'spec.md');
  for (const cmd of ['check-spec', 'proof']) {
    const r = spx([cmd, missing], { cwd: dir });
    assert.equal(r.code, 1, `${cmd}:\n${r.out}`);
    assert.match(r.out, /cannot read/, cmd);
    assert.match(r.out, /Fix: /, cmd);
    assert.doesNotMatch(r.out, /^\s+at /m, `${cmd} printed a stack trace`);
  }
});
