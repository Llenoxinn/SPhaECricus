#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { checkSpec } from '../lib/spec.mjs';
import { proof } from '../lib/proof.mjs';

const USAGE = 'usage: spx check-spec <spec.md> | spx proof <spec.md>';

function report(problems) {
  for (const p of problems) {
    console.log(`${p.where}: ${p.message}`);
    if (p.fix) console.log(`  Fix: ${p.fix}`);
  }
}

function cmdCheckSpec(path) {
  const { problems } = checkSpec(readFileSync(path, 'utf8'));
  if (problems.length) {
    report(problems.map((p) => ({ ...p, where: `${path}:${p.line ?? 1}` })));
    return 1;
  }
  console.log(`OK ${path}`);
  return 0;
}

function cmdProof(path) {
  const r = proof(readFileSync(path, 'utf8'));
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

const [cmd, arg] = process.argv.slice(2);
const commands = { 'check-spec': cmdCheckSpec, proof: cmdProof };
if (!commands[cmd] || !arg) {
  console.error(USAGE);
  process.exit(2);
}
process.exit(commands[cmd](arg));
