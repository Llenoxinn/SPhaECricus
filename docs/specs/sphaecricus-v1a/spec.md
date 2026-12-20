# SPhaECricus v1a: the skill, the spec checker and the git hooks

Status: approved
Track: Feature
Branch: feat/sphaecricus-v1a
Base: main
Triggers: hooks, destructive git operations, skills that change agent decisions
Date: 2026-12-15

## Goal

One spec-driven, test-first workflow that Claude Code and Antigravity both follow in every project. v1a delivers the three pieces the rest stands on: the `sphaecricus` skill (the written workflow), the `spx` checker (a Node CLI that enforces the two backbone rules: a valid spec and a proof commit for each criterion), and global git hooks that hold the rules for any agent or human who commits.

## Acceptance criteria

IDs are `AC-n`, unique within this spec and never reused. A proof commit is `test(AC-n): <what>` holding a test that was run and seen failing before the code that makes it pass.

### spx check-spec <path to spec.md>

- AC-1: Given a spec with `Status: approved`, every required section (`## Goal`, `## Acceptance criteria`, `## Out of scope`) and well-formed criteria, when `spx check-spec` runs on it, then it prints `OK <path>` and exits 0. This holds the same for a file with LF and with CRLF line endings.
- AC-2: Given an approved spec that still holds a line starting `OPEN:`, when `spx check-spec` runs, then it exits 1 and prints the line number and `Fix: answer the question in the spec, delete the OPEN: line, then re-run.`
- AC-3: Given a draft spec with 16 criteria, when `spx check-spec` runs, then it exits 1 with `Fix: split into two specs of at most 15 criteria each.`; with 15 criteria it does not complain about size.
- AC-4: Given each of these broken specs, when `spx check-spec` runs, then it exits 1 and names the problem: a missing required section (names the section), a repeated criterion ID (names the ID), a criterion line not shaped `- AC-<number>: ` (names the line), and a `Triggers:` line other than `none` with no `## Threat model` section.
- AC-5: Given a spec file holding text shaped like shell commands (`$(rm -rf ~)`, backticks, `; echo`), when `spx check-spec` runs, then nothing from the file is executed and the result is the same as for plain text.

### spx proof <path to spec.md>

- AC-6: Given a branch where every criterion in the spec has at least one `test(AC-n):` commit between the spec's `Base:` and HEAD, when `spx proof` runs, then it prints one line per criterion with its commit hash and exits 0.
- AC-7: Given a branch missing a proof commit for AC-2, when `spx proof` runs, then it exits 1, lists `AC-2` as missing and prints `Fix: write a failing test for AC-2, commit it as test(AC-2): ..., then make it pass.`
- AC-8: Given a commit `test(AC-9): ...` on a branch whose spec has no AC-9, when `spx proof` runs, then it exits 1 and names AC-9 as unknown.

### Git hooks (installed with `core.hooksPath`)

- AC-9: Given a repo with its own `.git/hooks/pre-commit` that exits 1, when a commit is made, then the SPhaECricus checks run first, the repo's own hook runs after them, and the commit fails because of the repo's hook.
- AC-10: Given `git config sphaecricus.off true` in a repo, when a commit or push is made, then no SPhaECricus check runs and the repo's own hooks still run.
- AC-11: Given each of these staged, when a commit is made, then `pre-commit` refuses it and names the file: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/devlog.md`, a file under `.claude/`, `.agents/` or `.remember/`, a `.env` file, a binary file over 1 MB, a line holding an absolute home folder path (`C:\Users\<name>`, `/Users/<name>`, `/home/<name>`), and a line matching a known secret shape (private key header, `AKIA...`, `ghp_...`, `sk-ant-...`). For a secret it prints the file and line number and never the secret itself.
- AC-12: Given a staged `docs/specs/<feature>/spec.md`, when a commit is made, then `pre-commit` runs `spx check-spec` on it and refuses the commit when that fails.
- AC-13: Given a commit message, when a commit is made, then `commit-msg` refuses it when the subject is not Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, optional scope), and when the message has a `Co-Authored-By:` trailer naming Claude, Antigravity, Gemini or another AI tool. Each refusal prints a `Fix:` line.
- AC-14: Given a branch `feat/<feature>` with `docs/specs/<feature>/spec.md`, when a commit subject is `test(AC-n): ...` and the spec has no AC-n, then `commit-msg` refuses it and names AC-n. In a repo with no `docs/specs/` folder this check is skipped.
- AC-15: Given a push, when `pre-push` runs, then it refuses a push to the default branch (`origin/HEAD`, else `main`) unless the remote branch does not exist yet (the first push of a new repo), and refuses a push that is not a fast-forward of the remote branch (a force-push). Each refusal prints a `Fix:` line.

### From the review of 2026-12-15 (F-n is the finding in `review.md`)

- AC-16: (F-1) Given a spec whose `Base:` is shaped like a git option (`--output=<dir>/injected`, `--format=...`), when `spx proof` runs, then it exits 1 with `cannot read commits since Base` and a `Fix:` line, lists no criterion as proven, and writes no file.
- AC-17: (F-8) Given `spx proof <path>` run from a folder outside the spec's repo, when it runs, then it reads the commits of the repo that holds the spec. Given a path that does not exist, when `spx check-spec` or `spx proof` runs, then it exits 1 with `cannot read` and a `Fix:` line, and no stack trace.
- AC-18: Given an approved spec with no criteria, when `spx check-spec` or `spx proof` runs, then it exits 1 and says the spec has no criteria. Given `Status: Approved` (any case) and an `OPEN:` line, when `spx check-spec` runs, then it exits 1 as for `Status: approved`.
- AC-19: (F-2) Given a repo hook in `.git/hooks/`, when the hook event fires, then the dispatcher runs it only as git would: a file starting with `#!` runs with the interpreter it names (a `#!/usr/bin/env node` hook works), a file with no `#!` line (or, on macOS and Linux, without the executable bit) and a folder are skipped, and the event goes on.
- AC-20: (F-3, F-6) Given a staged file that replaced a symlink (a typechange) and holds a secret, when a commit is made, then `pre-commit` refuses it. Given a staged submodule, when a commit is made, then `pre-commit` skips it without an error.
- AC-21: (F-4) Given each of `claude.md`, `.ENV`, `.CLAUDE/settings.json`, `DOCS/devlog.md`, a line holding `c:\users\<name>`, and a broken `DOCS/specs/f/spec.md`, when a commit is made, then `pre-commit` refuses it as it does the usual spelling.
- AC-22: (F-5) Given a secret or a home folder path on a malformed criterion line of a staged spec, or a secret as the commit subject, when the hook refuses the commit, then its output never shows the secret or the user name.
- AC-23: (F-7) Given a subject `test(AC-9)!: ...`, when `commit-msg` runs on a branch whose spec has no AC-9, then it refuses it as it does `test(AC-9): ...`; and `spx proof` counts `test(AC-2)!: ...` as proof of AC-2.
- AC-24: (F-9) Given a push to the default branch by URL (no remote name), when `pre-push` runs, then it takes the default branch from `origin/HEAD` and refuses the push.
- AC-25: (F-10) Given `core.commentChar` set to `;`, when a commit message has a `;` comment line above a valid subject, then `commit-msg` ignores the comment and accepts it.
- AC-26: Given a staged line holding a URL whose path holds `/home/` and a name, such as `https://example.com/home/<name>/page`, when a commit is made, then `pre-commit` does not take it for a home folder path.
- AC-27: Given 2000 small staged text files, when a commit is made, then `pre-commit` finishes in under 30 seconds (it took 3 minutes 23 seconds before, one `git show` per file).

## Threat model

The hooks run on every repo on this machine, and the checker reads files that any repo, cloned from anywhere, can contain.

- **Protect:** the user's files, secrets and git history, and the user's trust that a commit passed the checks it claims.
- **From:** a cloned repo with hostile file contents (spec text, file names, commit messages); a mistake by an agent (committing a secret or agent file, force-pushing, pushing to main).
- **Trust boundary:** file contents and git data are input, never code. The checker and hooks never pass them to a shell or `eval` (AC-5) and never print a found secret (AC-11). A repo's own `.git/hooks/*` scripts run as git would run them anyway (AC-9); the dispatcher adds no new way to run repo code.
- **Not covered here:** `git commit --no-verify` skips every hook. CI (later) closes that gap.

## Decisions

- The checker is Node (ES modules, no dependencies), tested with the built-in `node:test`. Why: the same behaviour on Windows, macOS and Linux, and no `python`/`python3` or GNU/BSD `sed` differences.
- One file layout: `skills/sphaecricus/` (skill), `bin/spx.mjs` (checker), `git-hooks/` (hook scripts and dispatcher), `test/` (tests). The test command is `node --test`.
- Each git hook is a small shell stub that calls `node <repo>/git-hooks/run.mjs <hook name>`, so the logic is Node and tested; the stub only finds Node and passes the arguments.
- A strict check (proof IDs in `commit-msg`) runs only in a repo that has `docs/specs/`. The safety checks (agent files, secrets, home paths, push guards) run in every repo unless opted out.
- Every refusal prints a `Fix:` line saying how to repair it.
- Feature files live in `docs/specs/<feature>/` and are committed. Agent files stay local.
- The root commit of this repo goes on `main` (the one allowed exception). All later work, including this spec's build, is on `feat/sphaecricus-v1a`.
- Review findings join this spec as AC-16 and up, so it holds more than 15 criteria. Why: `phases/review.md` sends accepted findings back as new criteria of the same spec, and the commit-msg check ties `test(AC-n)` on this branch to this spec. The 15 limit is for writing a draft.

## Changes without a test

- wording: `skills/sphaecricus/SKILL.md` (router, tracks, review triggers, cross-agent rules, keywords) and its phase files `grill.md`, `spec.md`, `parts.md`, `build.md`, `review.md`, `ship.md`, plus `security.md` and the `spec.md` and `index.md` templates.
- wording: `README.md` and `DECISIONS.md` (the grill decisions of 2026-12-15, each with its reason).
- wording: the rule that the antialgorithm skill applies only to creative choices in grill and spec, with its missing `scripts/seed.py` noted as a known issue.
- test only (F-11): the AC-10 test also commits a file and subject that are normally refused, and pushes to the default branch, with `sphaecricus.off` set.
- test only: the tests run git with an empty global and system config, so the user's own `core.hooksPath`, `core.autocrlf` or `commit.template` cannot change their result.

## Out of scope

Left for v1b: agent hooks for Claude Code and Antigravity, the installer (links, `core.hooksPath`, hooks beside Orca's), the always-on pointer in both global rules files, `/sphaecricus init`, removing the old `dex-*` links and the note in Agentic Dev.

Later: CI (layer 3), an unattended build loop, the research and scraping step, cost tracking, a teach mode, and checking that a proof test was seen failing first (wording only in v1a).

## Manual check

1. In a throwaway repo, point `core.hooksPath` at `git-hooks/`, then try to commit `CLAUDE.md`, a fake `ghp_` token and a non-conventional message: each is refused with a `Fix:` line, and the token is not printed.
2. Set `sphaecricus.off true` there and commit the same: it goes through.
3. Run `spx check-spec` and `spx proof` on this spec at the end of the build: both exit 0.
