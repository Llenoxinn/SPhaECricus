# SPhaECricus v1b: parts

Spec: docs/specs/sphaecricus-v1b/spec.md
Test command: `npm test`

Status: `todo`, `doing (claude)`, `doing (antigravity)`, `done (<agent>, <model>)`, `blocked: <reason>`

| Part | What works when it is done | Criteria | Files | Blocked by | Risky | Status |
|---|---|---|---|---|---|---|
| P1 | Both agents are stopped before a git command that skips or switches off the checks | AC-1 to AC-6 | `lib/guard.mjs`, `lib/git.mjs`, `bin/spx.mjs`, `test/guard.test.mjs` | none | yes: tests and code by claude | done (claude, opus) |
| P2 | `spx install` and `spx uninstall` set up and take away the skill, hooks and pointer | AC-7 to AC-14 | `lib/install.mjs`, `bin/spx.mjs`, `test/install.test.mjs` | P1 (`bin/spx.mjs`) | yes: tests and code by claude | done (claude, opus) |

## Open questions

- Q1: Spec check by the other agent before approval. pick: skip it, as for v1a; chose: owner said "continue" to the approval question, read as approve without the spec check.
- Q2: Both parts hit review triggers, so one agent should write the tests and the other the code. pick: Claude builds both and the reviewer reads the guard and installer tests closely; chose: owner said go.

## Next

1. Review by Antigravity (a different model family) of `feat/sphaecricus-v1a..feat/sphaecricus-v1b`, after the v1a re-review. Read the guard and installer tests closely: Claude wrote tests and code.
2. Manual check (owner): `node bin/spx.mjs install` on this machine, then the steps in the spec.
3. The Agentic Dev note is on that repo's local branch `docs/point-to-sphaecricus` (commit `9f7037a`), not pushed.
