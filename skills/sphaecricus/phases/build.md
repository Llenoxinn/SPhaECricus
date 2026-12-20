# Build

Goal: every criterion proven by a test that was seen failing first.

Start in a fresh session and read `spec.md` and `index.md`. Stop if the spec is not approved. Claim a part before editing.

For each criterion:

1. **Red.** Write the test through the public interface, with the spec's own values. Run it. It must fail because the behavior is missing: a typo or broken setup does not count. Commit only the test: `test(AC-n): <behavior>`.
2. **Green.** Write the least code that passes. Run all the tests. Commit: `feat(AC-n): <what>`, or `fix(AC-n)`.
3. **Tidy.** Only while green, only if it helps, in its own `refactor:` commit.

Red commits are the one exception to "every commit passes the checks". The tip of the branch must be green before review.

- **A test that passes at once proves nothing yet.** Break the code on purpose, see the test fail, restore the code, and record the break in the commit body.
- Never edit, skip or loosen a committed test to get green without asking.
- Never hard-code the test's input.
- Fake only what is slow or outside: network, clock, randomness.
- A bug fix starts with a test that reproduces the bug. Fix the cause, then look for the same mistake nearby. With no spec, use `test: ...` and `fix: ...`.
- If the spec turns out wrong or silent, stop and ask. Do not decide it in code.

**Parallel parts (Claude Code only).** For independent parts, use at most 3 subagents, each in its own worktree, on the cheapest model that can do the job. Brief each with the goal, the files, the criteria and how to check. They do not push, weaken tests or start agents. Read each diff and run the tests yourself: a report is a claim.

When a part is done, mark it `done` in `index.md`. When all are done, run the full suite and `spx proof`, then hand over to the other agent for review.
