# Decisions

Why SPhaECricus works the way it does. Newest first. When an agent breaks a written rule, add an entry with the evidence: a rule that keeps being broken becomes a check in `spx` or a hook.

## 2026-12-20: v1b build

- **Grill answers** (all the recommended option): the guard covers git safety only; install and uninstall are `spx` commands; only `dex-*` links into Agentic Dev are removed; the pointer goes in `~/.claude/CLAUDE.md`, and Antigravity gets a PreInvocation reminder because it documents no global rules file; v1b is stacked on v1a; `/sphaecricus init` is dropped.
- **Skipped again: the cross-model spec check.** The approval question was cut off when the session ended, and the owner's next message was "continue". That was read as approval without the check, the same as v1a. Two specs in a row went without it. If it happens a third time, the spec phase should say how to run the check with one agent.
- **Broken rule again: risky parts are split.** Claude wrote both the tests and the code for the guard and the installer.
- **A guard that cannot decide stays silent.** Bad input or a crash gives no decision, so a guard bug cannot stop all agent work. The git hooks still stand behind it.
- **Found after the build, by probing the guard with commands outside the spec's lists:** it refused `git config core.hooksPath`, which only reads, and let `--no-verify` through on `merge`, `rebase` and `am`. Both are now in AC-1. A list of examples in a criterion hides the cases nobody wrote down, so probe past the list before handing over.
- **Install is proved, not assumed.** After setting `core.hooksPath` it makes a trial commit, and undoes the setting if the checks did not run. This is the 2026-12-15 lesson about the silent `/c/...` path, turned into code.

## 2026-12-20: v1a review fixes

- **Review findings joined the v1a spec as AC-16 to AC-27.** Why: `phases/review.md` sends accepted findings back as criteria, and `commit-msg` ties `test(AC-n)` on `feat/sphaecricus-v1a` to that spec. A second spec on the same branch could not have its own AC numbers. The 15 limit stays a rule for drafts.
- **Broken rule: risky parts are split.** Every fix hits a review trigger (hooks), yet Claude wrote both the tests and the code, because only one agent was in the session. `index.md` asks the reviewer to read the AC-16, AC-19, AC-20 and AC-22 tests closely. If this keeps happening, make the reviewer check who wrote each `test(AC-n)` commit.
- **Missed in the build: the tests depended on this machine.** They read the user's global git config, so `core.autocrlf=true` changed every test repo, and a global `core.hooksPath` from the v1b installer would have made AC-8 fail. The tests now run git with an empty global and system config. Side effect: the suite went from 148 s to 44 s.
- **Missed in the build: one git process per staged file.** A 2000-file commit took 3 min 23 s in `pre-commit`. AC-27 now holds it under 30 s, with one `git cat-file --batch`.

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
