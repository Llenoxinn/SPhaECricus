// spx install / uninstall: set up this checkout for both agents on this machine, and take it
// away again. Changes only its own entries and refuses to touch what it did not write.
import { existsSync, lstatSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = join(CHECKOUT, 'skills', 'sphaecricus');

const agents = (home) => [
  { name: 'Claude Code', root: join(home, '.claude'), skills: join(home, '.claude', 'skills') },
  { name: 'Antigravity', root: join(home, '.gemini'), skills: join(home, '.gemini', 'config', 'skills') },
];

function samePath(a, b) {
  const norm = (p) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p));
  return norm(a) === norm(b);
}

function isLink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function linksTo(path, target) {
  try {
    return isLink(path) && samePath(realpathSync(path), realpathSync(target));
  } catch {
    return false;
  }
}

function linkSkill(agent, step) {
  const at = join(agent.skills, 'sphaecricus');
  mkdirSync(agent.skills, { recursive: true });
  if (linksTo(at, SKILL)) return step.ok(`${at} already links to the skill`);
  if (existsSync(at) || isLink(at)) {
    return step.fail(`${at} exists and is not a link to ${SKILL}`, 'move it away, then run spx install again.');
  }
  symlinkSync(SKILL, at, 'junction'); // the type is used on Windows only
  step.ok(`linked ${at}`);
}

// Collects step results: one line each, and the exit code.
function steps(log) {
  let code = 0;
  return {
    ok: (message) => log(`OK ${message}`),
    skip: (message) => log(`skip ${message}`),
    fail: (message, fix) => {
      log(`FAIL ${message}`);
      log(`  Fix: ${fix}`);
      code = 1;
    },
    code: () => code,
  };
}

export function install(home, log) {
  const step = steps(log);
  for (const agent of agents(home)) {
    if (!existsSync(agent.root)) {
      step.skip(`${agent.name}: ${agent.root} not found`);
      continue;
    }
    linkSkill(agent, step);
  }
  return step.code();
}
