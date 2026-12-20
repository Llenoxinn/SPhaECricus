import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmp, write, spx, spec } from './helpers.mjs';

test('AC-1: a valid approved spec prints OK and exits 0, with LF and CRLF', () => {
  const dir = tmp();
  const lf = write(dir, 'lf/spec.md', spec());
  const crlf = write(dir, 'crlf/spec.md', spec().replace(/\n/g, '\r\n'));
  for (const p of [lf, crlf]) {
    const r = spx(['check-spec', p]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, new RegExp(`^OK ${p.replace(/\\/g, '\\\\')}`, 'm'));
  }
});

test('AC-2: an approved spec with an OPEN: line fails with its line number and a Fix', () => {
  const dir = tmp();
  const p = write(dir, 'spec.md', spec({ extra: 'OPEN: which branch is the base?' }));
  const r = spx(['check-spec', p]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /:15: /);
  assert.match(r.out, /Fix: answer the question in the spec, delete the OPEN: line, then re-run\./);
});

test('AC-3: a draft spec over 15 criteria fails with a split Fix; 15 is fine', () => {
  const dir = tmp();
  const big = spx(['check-spec', write(dir, 'big/spec.md', spec({ status: 'draft', acs: 16 }))]);
  assert.equal(big.code, 1, big.out);
  assert.match(big.out, /Fix: split into two specs of at most 15 criteria each\./);
  const ok = spx(['check-spec', write(dir, 'ok/spec.md', spec({ status: 'draft', acs: 15 }))]);
  assert.equal(ok.code, 0, ok.out);
});

test('AC-4: broken specs fail and name the problem', () => {
  const dir = tmp();
  const cases = [
    ['missing section', spec().replace('## Out of scope', '## Later'), /Out of scope/i],
    ['repeated ID', spec({ extra: '- AC-2: Given again, when y, then z.' }), /AC-2/],
    ['malformed line', spec({ extra: '- AC3 Given no colon' }), /- AC3 Given no colon/],
    ['triggers without threat model', spec({ triggers: 'auth' }), /Threat model/i],
  ];
  for (const [name, text, expect] of cases) {
    const r = spx(['check-spec', write(dir, `${name}/spec.md`, text)]);
    assert.equal(r.code, 1, `${name}: ${r.out}`);
    assert.match(r.out, expect, name);
  }
  const withThreat = spx(['check-spec', write(dir, 'threat/spec.md', spec({ triggers: 'auth', threat: true }))]);
  assert.equal(withThreat.code, 0, withThreat.out);
});

test('AC-5: shell-shaped text in a spec is never executed', async () => {
  const { existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const dir = tmp();
  const hostile = [
    '- AC-3: Given $(touch pwned1), when y, then z.',
    '- AC-4: Given `touch pwned2`, when y, then z.',
    '- AC-5: Given x; touch pwned3; echo, when y, then z.',
  ].join('\n');
  const r = spx(['check-spec', write(dir, 'spec.md', spec({ extra: hostile }))], { cwd: dir });
  assert.equal(r.code, 0, r.out);
  for (const f of ['pwned1', 'pwned2', 'pwned3']) assert.equal(existsSync(join(dir, f)), false, f);
});

test('AC-18: an approved spec with no criteria fails check-spec and proof; Status is read in any case', async () => {
  const { repo, git } = await import('./helpers.mjs');
  const dir = repo();
  write(dir, 'docs/specs/f/spec.md', spec({ acs: 0 }));
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'docs(spec): add f');
  git(dir, 'switch', '-q', '-c', 'feat/f');
  for (const cmd of ['check-spec', 'proof']) {
    const r = spx([cmd, 'docs/specs/f/spec.md'], { cwd: dir });
    assert.equal(r.code, 1, `${cmd}:\n${r.out}`);
    assert.match(r.out, /no criteria/, cmd);
  }
  const caps = spec({ status: 'Approved', extra: 'OPEN: which branch?' });
  const r = spx(['check-spec', write(tmp(), 'spec.md', caps)]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /open question/);
});
