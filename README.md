# SPhaECricus

One spec-driven, test-first workflow for every project, shared by Claude Code and Antigravity: grill the idea, write a spec with numbered criteria, build each one test-first, and have a different model review the result.

## What is here

| Piece | What it does |
|---|---|
| [`skills/sphaecricus`](skills/sphaecricus/SKILL.md) | The workflow: one skill, with a file per phase that loads only when needed |
| [`bin/spx.mjs`](bin/spx.mjs) | The checker: is the spec valid, and does every criterion have a test commit? |
| [`git-hooks`](git-hooks/run.mjs) | Git hooks that hold the rules for any agent or person who commits |
| [`DECISIONS.md`](DECISIONS.md) | Why it works this way, and which rules were broken in real use |

## The flow

| Phase | Result |
|---|---|
| grill | Decisions settled, one question at a time |
| spec | `docs/specs/<feature>/spec.md`, checked by the other agent, approved by you |
| parts | `docs/specs/<feature>/index.md`: who builds what |
| build | A failing `test(AC-n)` commit, then the code that passes it |
| review | `docs/specs/<feature>/review.md`, by a model that did not build it |
| ship | A pull request, merged only on your yes |

Small work skips phases: a typo is just edited and checked, and a bug fix starts at a failing test.

## Checker

```bash
node bin/spx.mjs check-spec docs/specs/<feature>/spec.md
node bin/spx.mjs proof docs/specs/<feature>/spec.md
```

Both exit 1 on a problem and print a `Fix:` line.

## Git hooks

| Hook | Refuses |
|---|---|
| `pre-commit` | Agent files (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/devlog.md`, anything in `.claude/`, `.agents/`, `.remember/`, `.cursor/`, `.codex/`, `.gemini/`) in any letter case, `.env` files, binaries over 1 MB, home folder paths, known secret shapes, an invalid staged spec |
| `commit-msg` | Subjects that are not Conventional Commits, AI co-author trailers, `test(AC-n)` for a criterion the spec lacks |
| `pre-push` | Pushes to the default branch (except a new repo's first push), force-pushes |

A repo's own `.git/hooks` still run afterwards, exactly where git would run them: on Windows a file that starts with `#!` or is a program, elsewhere an executable file. `git commit --no-verify` skips all of it.

## Install

There is no installer yet: it comes in v1b, with the agent hooks. To try the git hooks in one repo:

```bash
git config core.hooksPath "<path to this repo>/git-hooks"
SPHAECRICUS_TRACE=1 git commit --allow-empty -m "chore: try the hooks"
```

The second command must print `sphaecricus: pre-commit checks ran`. If it does not, the hooks are off: git ignores a wrong hooks path without a warning. On Windows write the path as `C:/...`, not `/c/...`.

To switch the checks off in a repo: `git config sphaecricus.off true`.

## Tests

```bash
npm test
```

Needs Node 20 or later and git. There are no dependencies. Tested on Windows only so far.

## Known issues

- The `antialgorithm` skill, used for creative choices, refers to a `scripts/seed.py` that is missing from the installed copy. The grill phase skips that step.
- The installed `review-security` skill starts a subagent type that Claude Code does not have, so it is not used here.
- Only the 14 common client hooks are passed on to a repo's own `.git/hooks`. A repo hook for `reference-transaction`, `push-to-checkout`, `sendemail-validate` or `post-index-change` does not run while `core.hooksPath` points here.
- The tests ignore your global git config, but git still reads `~/.config/git/ignore`, so tests that stage agent files use `git add -f`.

## Credits

Ideas, not text, came from [conxant0/constack](https://github.com/conxant0/constack), [mattpocock/skills](https://github.com/mattpocock/skills) and [obra/superpowers](https://github.com/obra/superpowers). It replaces [Agentic-Dev](https://github.com/Llenoxinn/Agentic-Dev).
