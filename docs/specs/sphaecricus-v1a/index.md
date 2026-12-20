# SPhaECricus v1a: parts

Spec: docs/specs/sphaecricus-v1a/spec.md
Test command: `npm test`

Status: `todo`, `doing (claude)`, `doing (antigravity)`, `done (<agent>, <model>)`, `blocked: <reason>`

| Part | What works when it is done | Criteria | Files | Blocked by | Risky | Status |
|---|---|---|---|---|---|---|
| P0 | The first build | AC-1 to AC-15 | all | none | yes | done (claude, opus) |
| P1 | `spx` reads only real commits and real files, and refuses empty specs | AC-16, AC-17, AC-18 | `bin/spx.mjs`, `lib/` | none | yes: tests and code by claude | done (claude, opus) |
| P2 | The hooks run repo hooks as git does, see every staged file, never print secrets, and stay fast | AC-19 to AC-27 | `git-hooks/`, `lib/proof.mjs` (AC-23 only) | none | yes: tests and code by claude | done (claude, opus) |

## Open questions

- Q1: P1 and P2 hit review triggers, so one agent should write the tests and the other the code. Only Claude was available for this round. pick: build both with Claude and ask the reviewer to read the AC-16, AC-19, AC-20 and AC-22 tests closely; chose: owner said "fix all" and go.

## Next

Re-review by Antigravity (a different model family): only the commits after `3071c92` (the review), plus one full `npm test` run, as `phases/review.md` says.
