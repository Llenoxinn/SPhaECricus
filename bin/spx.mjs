#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { checkSpec } from '../lib/spec.mjs';
import { proof } from '../lib/proof.mjs';
import { guard, remind } from '../lib/guard.mjs';
import { install, uninstall } from '../lib/install.mjs';
import { homedir } from 'node:os';

const USAGE = 'usage: spx check-spec <spec.md> | spx proof <spec.md> | spx guard <claude|antigravity> | spx remind antigravity | spx install | spx uninstall';

function report(problems) {
  for (const p of problems) {
    console.log(`${p.where}: ${p.message}`);
    if (p.fix) console.log(`  Fix: ${p.fix}`);
  }
}

function readSpec(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (e) {
    report([{ where: path, message: `cannot read the spec (${e.code ?? e.message})`, fix: 'check the path; it is docs/specs/<feature>/spec.md in the repo.' }]);
    return null;
  }
}

function cmdCheckSpec(path) {
  const text = readSpec(path);
  if (text === null) return 1;
  const { problems } = checkSpec(text);
  if (problems.length) {
    report(problems.map((p) => ({ ...p, where: `${path}:${p.line ?? 1}` })));
    return 1;
  }
  console.log(`OK ${path}`);
  return 0;
}

function cmdProof(path) {
  const text = readSpec(path);
  if (text === null) return 1;
  const r = proof(text, dirname(resolve(path)));
  if (r.error) {
    report([{ where: path, message: r.error, fix: r.fix }]);
    return 1;
  }
  for (const p of r.proven) console.log(`${p.id} ${p.hashes.join(' ')}`);
  report(
    r.missing.map((id) => ({
      where: path,
      message: `missing proof for ${id}`,
      fix: `write a failing test for ${id}, commit it as test(${id}): ..., then make it pass.`,
    })),
  );
  report(
    r.unknown.map((id) => ({
      where: path,
      message: `unknown criterion ${id}: a commit claims to prove it but the spec has no ${id}`,
      fix: `add ${id} to the spec (with approval), or reword that commit subject to the right criterion.`,
    })),
  );
  return r.missing.length || r.unknown.length ? 1 : 0;
}

// Reads the agent's PreToolUse payload on stdin and prints its decision, or nothing.
function cmdGuard(agent) {
  let input = '';
  try {
    input = readFileSync(0, 'utf8');
  } catch {
    // no stdin: no decision
  }
  const out = guard(agent, input);
  if (out) console.log(out);
  return 0;
}

function cmdRemind(agent) {
  const out = remind(agent);
  if (out) console.log(out);
  return 0;
}

const [cmd, arg] = process.argv.slice(2);
const commands = { 'check-spec': cmdCheckSpec, proof: cmdProof, guard: cmdGuard, remind: cmdRemind };
const noArg = { install: () => install(homedir(), console.log), uninstall: () => uninstall(homedir(), console.log) };
if (noArg[cmd]) {
  process.exitCode = noArg[cmd]();
} else if (!commands[cmd] || !arg) {
  console.error(USAGE);
  process.exitCode = 2;
} else {
  process.exitCode = commands[cmd](arg); // exitCode, not exit(): piped output is written in full
}
