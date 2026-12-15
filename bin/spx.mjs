#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { checkSpec } from '../lib/spec.mjs';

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

const [cmd, arg] = process.argv.slice(2);
const commands = { 'check-spec': cmdCheckSpec };
if (!commands[cmd] || !arg) {
  console.error(USAGE);
  process.exit(2);
}
process.exit(commands[cmd](arg));
