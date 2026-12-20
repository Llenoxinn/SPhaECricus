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

```bash
node bin/spx.mjs install
```

It prints one line per step, for each agent whose folder exists (`~/.claude`, `~/.gemini`):

| Step | What changes |
|---|---|
| Skill | `sphaecricus` is linked into `~/.claude/skills` and `~/.gemini/config/skills` |
| Old skills | `dex-*` links into Agentic Dev are removed; the folders they point to stay |
| Agent guard | A `PreToolUse` hook in `~/.claude/settings.json`, and a `sphaecricus` named hook in `~/.gemini/config/hooks.json`. Other hooks, such as Orca's, are kept |
| Pointer | A marked block in `~/.claude/CLAUDE.md`; Antigravity gets the same line before each model call |
| Git hooks | The global `core.hooksPath` points at `git-hooks/`, proved by a trial commit (`OK git hooks`) |

It refuses to overwrite what it did not write: a `sphaecricus` folder of your own, another global `core.hooksPath`, a settings file that is not valid JSON. Each refusal prints a `Fix:`. Running it twice changes nothing.

`node bin/spx.mjs uninstall` takes it all away again. The `dex-*` links stay removed.

The skill and hooks are linked to this checkout, so checking out a branch without `git-hooks/` here switches the checks off everywhere.

To switch the checks off in a repo: `git config sphaecricus.off true`. The agent guard also stays out of that repo.

## Agent guard

Before either agent runs a shell command, `spx guard` reads it and refuses a git command that skips the hooks (`--no-verify`, `commit -n`), switches them off (`core.hooksPath`, `sphaecricus.off`), force-pushes, or pushes straight to the default branch. It stops mistakes, not a determined agent: a command built at run time gets past it, and the git `pre-push` hook is still there behind it.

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
