# Decisions

Why SPhaECricus works the way it does. Newest first. When an agent breaks a written rule, add an entry with the evidence: a rule that keeps being broken becomes a check in `spx` or a hook.

## 2026-12-15: v1a build

- **Red tests get their own commit.** A `test(AC-n)` commit holds only the failing test, and the code follows in the next commit. Why: the history then shows the test came first. Cost: those commits fail the suite, so only the tip of the branch has to be green.
- **A test that passes at once needs a deliberate break.** AC-5 and AC-10 passed on arrival. Each was kept only after breaking the code made it fail, and the commit body says how.
- **Broken rule: a red that failed for the wrong reason.** The first AC-11 test failed on a syntax error, because the shell that wrote the file dropped its backslashes, and it was committed before the output was read. It was corrected and the unpushed commit amended. `spx proof` cannot see this. If it happens again, make it a check.
- **A wrong hooks path turns every check off without a warning.** In the spec's manual check, bad commits went through because `core.hooksPath` was written as `/c/...`, which Git for Windows ignores. The tests missed it because Node always gives them a `C:\...` path. The v1b installer must write the `C:/...` form, then make a trial commit to prove the hooks run.
- **Skipped: the cross-model spec check.** The owner approved the v1a spec without it.

## 2026-12-15: design

1. **One skill with a file per phase, plus a short always-on pointer (v1b).** Why: it works in every project without setup, and costs little context on small tasks.
2. **Four tracks, and review triggers that ignore the track.** Why: a typo should not need a spec, but a one-line change to sign-in still needs a security look.
3. **Written rules first, checks when they fail.** Spec validity and proof per criterion are checked from the start because the rest depends on them. Why Node: it behaves the same on every system and needs no dependencies.
4. **Feature files are committed in `docs/specs/<feature>/`; agent files stay local.** Why: another agent, a worktree or a teammate sees only what is committed.
5. **The other model checks the spec and the result.** Reviews are blind, parts are claimed, and risky parts split tests from code. Why: a model tends to miss its own mistakes, and gaps in a spec cost more than bugs in code.
6. **Git hooks first, agent hooks second, CI later.** Why: git hooks cover both agents and people. They are global with a per-repo opt-out, and run the repo's own hooks afterwards.
7. **Our own short security pass.** Why: no installed security skill worked the same way in both agents.
8. **The `dex-*` skills fold into this one; the `dex` keywords stay.**
9. **Parts are a short list, not a file each.** Why: constack measured 1,913 lines of planning documents with ticket files against 56 without, with every criterion still met.
