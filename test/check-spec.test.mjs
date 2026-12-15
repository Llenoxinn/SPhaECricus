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
