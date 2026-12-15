import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repo, write, git, spx, spec } from './helpers.mjs';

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
