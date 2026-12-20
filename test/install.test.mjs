import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, lstatSync, realpathSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spx, tmp, ROOT } from './helpers.mjs';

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
