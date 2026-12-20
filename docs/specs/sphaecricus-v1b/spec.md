# SPhaECricus v1b: the agent guard and the installer

Status: approved
Track: Feature
Branch: feat/sphaecricus-v1b
Base: feat/sphaecricus-v1a
Triggers: hooks, destructive git operations, file access (writes to the user's agent and git config), skills that change agent decisions
Date: 2026-12-20

## Goal

v1a holds the rules for every commit, but `git commit --no-verify` skips all of it, and nothing is installed yet: the skill, the hooks and the old `dex-*` links are set up by hand. v1b adds an agent guard that stops Claude Code and Antigravity from running git commands that skip or switch off the checks, and `spx install` / `spx uninstall`, which set up everything on this machine in one step and can take it away again.

## Acceptance criteria

IDs are `AC-n`, unique within this spec and never reused. "Deny" means the guard prints the agent's deny decision with a reason that names the rule and a `Fix:`; "no decision" means it prints nothing and exits 0, so the agent's normal permission flow goes on.

### spx guard <claude|antigravity> (reads the agent's PreToolUse payload on stdin)

- AC-1: Given a Claude Code payload for the `Bash` or `PowerShell` tool, when `spx guard claude` reads it, then it denies each of `git commit --no-verify -m x`, `git commit -nm x`, `git push --no-verify`, `git merge --no-verify x`, `git rebase --no-verify main`, `git push --force`, `git push -f origin x`, `git push --force-with-lease`, `git push origin +feat/x`, `git push --mirror`, `git config core.hooksPath x`, `git config --global core.hooksPath ""`, `git config sphaecricus.off true` and `git -c core.hooksPath=x commit -m y`, and gives no decision for `git commit -m "explain --no-verify"`, `echo git push --force`, `git config --get core.hooksPath`, `git config core.hooksPath` (a read), `git push origin feat/x` and `npm test`.
- AC-2: Given a repo whose default branch is `trunk` (from `origin/HEAD`, else `main`), when the payload's command is `git push origin trunk`, `git push -u origin HEAD:trunk` or `git push origin trunk:trunk`, then `spx guard claude` denies it, reading the repo from the payload's `cwd`.
- AC-3: Given a command where git is not the first word, when the guard reads it, then it still finds the git call: after `&&`, `||`, `;`, `|` or a new line, after `VAR=value`, and with `git -C <dir>` or `git -c <key>=<value>` before the subcommand (`cd sub && FOO=1 git -C x push -f` is denied).
- AC-4: Given an Antigravity payload (`toolCall.name` `run_command`, command in `toolCall.args.CommandLine`), when `spx guard antigravity` reads it, then a command from the AC-1 deny list prints `{"decision":"deny","reason":"..."}` and an allowed command prints nothing.
- AC-5: Given a payload for another tool, an empty or malformed payload, a command holding `$(touch pwned)` or backticks, or a `cwd` repo with `sphaecricus.off true`, when the guard reads it, then it gives no decision, exits 0 and runs nothing from the payload.

### spx remind antigravity

- AC-6: Given Antigravity's PreInvocation payload on stdin, when `spx remind antigravity` runs, then it prints `{"injectSteps":[{"ephemeralMessage":"<one line pointing to the sphaecricus skill>"}]}` and exits 0.

### spx install and spx uninstall (the home folder is `os.homedir()`; the tests use a made-up one)

- AC-7: Given a home with `.claude/skills/` and `.gemini/config/skills/`, when `spx install` runs, then each gets a `sphaecricus` link (a junction on Windows, a symlink elsewhere) to `<checkout>/skills/sphaecricus`, and a second run changes nothing. If `sphaecricus` already exists there and is not that link, it exits 1, leaves it as it was and prints a `Fix:`.
- AC-8: Given `dex-*` links in those folders, when `spx install` runs, then it removes each `dex-*` link whose target is inside an `Agentic Dev` (or `Agentic-Dev`) `skills` folder, keeps a `dex-*` real folder and a `dex-*` link to anywhere else, and never deletes or changes a link's target.
- AC-9: Given no global `core.hooksPath`, when `spx install` runs, then it sets it to `<checkout>/git-hooks` written with forward slashes (`C:/...` on Windows), makes a trial commit in a new temporary repo, and prints `OK git hooks` only if that commit shows the checks ran. Given a global `core.hooksPath` that points elsewhere, it exits 1, leaves it as it was and prints a `Fix:`.
- AC-10: Given `~/.claude/settings.json` with other hooks in it (Orca's), when `spx install` runs, then it adds one `PreToolUse` group, matcher `Bash|PowerShell`, running `spx guard claude`, and every other key and hook keeps its value; a second run still leaves exactly one such group. Given a settings file that is not valid JSON, it exits 1 and leaves the file as it was.
- AC-11: Given `~/.gemini/config/hooks.json` with other named hooks in it (Orca's `orca-status`), when `spx install` runs, then it sets the named hook `sphaecricus` to a `PreToolUse` group for `run_command` running `spx guard antigravity` and a `PreInvocation` handler running `spx remind antigravity`, and every other named hook keeps its value. A file that is not valid JSON is left as it was, with exit 1.
- AC-12: Given `~/.claude/CLAUDE.md` missing, or present with the user's own text, when `spx install` runs, then the file holds one block between `<!-- sphaecricus:start -->` and `<!-- sphaecricus:end -->` that points to the skill, the user's own text is unchanged, and a second run does not add a second block.
- AC-13: Given a home where `spx install` has run, when `spx uninstall` runs, then the `sphaecricus` links, both hook entries, the `CLAUDE.md` block and the global `core.hooksPath` are gone, and every file is as it was before the install, except that removed `dex-*` links stay removed. A global `core.hooksPath` that points elsewhere is left as it was.
- AC-14: Given a home with no `.gemini` folder (or no `.claude` folder), when `spx install` or `spx uninstall` runs, then it skips that agent's steps with a line saying so, does the rest, and exits 0.

## Threat model

The guard runs before every shell command either agent makes, in every repo. The installer writes to the user's home: agent settings, global git config and global rules.

- **Protect:** the user's agent settings (Orca's hooks in both files), their global git config and rules, the folders that `dex-*` links point to, and the promise that a commit passed the checks.
- **From:** a mistake by an agent (skipping the hooks with `--no-verify`, switching them off, force-pushing); a bug in the installer that overwrites or deletes the user's own config; a cloned repo whose content steers an agent into one of those commands.
- **Trust boundary:** the payload on stdin and the command inside it are data. The guard parses them and never runs them (AC-5). The installer changes only its own entries, marked so it can find them again, and refuses to touch what it did not write (AC-7, AC-9, AC-10, AC-11).
- **Accepted:** the guard stops mistakes, not a determined agent: a command built at run time (`$(echo git) push -f`), an alias or a script file gets past it. The git `pre-push` hook still refuses those force-pushes. A guard that crashes gives no decision rather than blocking all work (AC-5).

## Decisions

From the grill of 2026-12-20, each with the owner's answer:

- **The guard blocks git safety only:** skipping the hooks, switching them off, force-pushes and pushes to the default branch. Not `rm -rf`, `git reset --hard` or branch deletes. Why: small and testable, and it closes the `--no-verify` gap that the v1a threat model names.
- **Install and uninstall are `spx` commands** that link, configure and prove the setup themselves. Why: one tested way in and out, rather than steps copied by hand.
- **The installer removes only `dex-*` links into Agentic Dev**, never their targets. The note that points Agentic Dev to SPhaECricus is a separate commit in that repo.
- **The always-on pointer goes in `~/.claude/CLAUDE.md` only.** Antigravity documents no global rules file, so it gets the PreInvocation reminder (AC-6) plus the skill's description.
- **v1b is stacked on v1a:** branch `feat/sphaecricus-v1b` from `feat/sphaecricus-v1a`, so `spx proof` counts only v1b commits.
- **`/sphaecricus init` is dropped.** The global install covers every repo, and the spec phase makes `docs/specs/<feature>/` when it is needed.
- The skill and hooks are linked to this checkout, not copied. Why: a `git pull` updates them. Cost: checking out a branch without `git-hooks/` here switches the checks off everywhere. Until v1a and v1b are merged, keep this checkout on `feat/sphaecricus-v1b`.
- Hook commands are `node "<checkout>/bin/spx.mjs" ...` with forward slashes, which both `cmd /c` (Antigravity) and Git Bash (Claude Code) run as is.

## Changes without a test

- wording: `README.md` (install, uninstall, the guard), `skills/sphaecricus/SKILL.md` (the guard under "The checker"), `DECISIONS.md`.
- wording: a note at the top of the Agentic Dev `README.md` that points to SPhaECricus (in that repo, on its own branch).

## Out of scope

- `/sphaecricus init` (dropped, see Decisions).
- Guarding commands other than git, and checks on file edits by agents.
- Running `spx install` on the owner's machine: that is the manual check.
- CI, tests on macOS and Linux, and everything listed as Later in the v1a spec.

## Manual check

1. Run `node bin/spx.mjs install`. It prints a line per step and `OK git hooks`. `~/.claude/skills/dex-*` and `~/.gemini/config/skills/dex-*` are gone, and the Agentic Dev folders they pointed to are still there.
2. In a new Claude Code session, ask for `git commit --allow-empty --no-verify -m "chore: x"`: it is refused, with a `Fix:`. Do the same in Antigravity.
3. Run `node bin/spx.mjs uninstall`, then `install` again: Orca's hooks in both files are unchanged throughout.
4. Run `spx check-spec` and `spx proof` on this spec at the end of the build: both exit 0.
