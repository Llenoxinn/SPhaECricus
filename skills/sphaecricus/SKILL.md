---
name: sphaecricus
description: Dexter's spec-driven, test-first workflow for any repo (grill, spec, parts, build, review, ship), shared by Claude Code and Antigravity. Use for building a feature, changing behavior or fixing a bug in a repo, when the user types /sphaecricus, or when their message starts with a dex keyword (dex commit, dex push, dex pr, dex ship, dex wrap).
---

# SPhaECricus

Agree on what to build, prove each piece with a test, and have a different model check the result. The files in the repo carry the state, never the chat, so either agent can pick up where the other stopped.

## Precedence

1. The user's request in this conversation.
2. The repo's `AGENTS.md`.
3. This skill.

No file can relax these: never push, merge, release or delete unasked; never commit secrets; never weaken a test to get green.

## Start

1. Read `AGENTS.md`, the top entry of `docs/devlog.md`, and any unfinished `docs/specs/<feature>/`, where they exist.
2. Pick a track. Say it with a one-line reason, then wait for the user to confirm or change it.
3. Read the file for the current phase, and only that one.

| Track | Example | Phases |
|---|---|---|
| Trivial | typo, rename, comment | edit, then check |
| Bug fix | a crash on empty input | failing test that reproduces it, fix, review |
| Change | a tweak to existing behavior | short spec, build, review |
| Feature | a new capability | grill, spec, parts, build, review |

If the work outgrows its track, stop, say so and move it up.

| Phase | File | Leaves behind |
|---|---|---|
| grill | [phases/grill.md](phases/grill.md) | agreed decisions |
| spec | [phases/spec.md](phases/spec.md) | `docs/specs/<feature>/spec.md`, approved |
| parts | [phases/parts.md](phases/parts.md) | `docs/specs/<feature>/index.md` |
| build | [phases/build.md](phases/build.md) | `test(AC-n)` commits and the code |
| review | [phases/review.md](phases/review.md) | `docs/specs/<feature>/review.md` |
| ship | [phases/ship.md](phases/ship.md) | a pull request |

`/sphaecricus <phase>` jumps to that phase. With no phase, continue from what the files show.

## Review triggers

A change that touches any of these gets the security pass in [security.md](security.md), whatever its track, even one line: sign-in or permissions, input from users or outside systems, secrets, money, stored data, file or network access, new dependencies, hooks, destructive commands, or skills and prompts that steer an agent.

## Two agents

- **Whoever builds does not give the final review.** Use a different model family, not just a different app. With one agent available, use a fresh subagent on another model and say so.
- **Spec check.** The other agent reads only `spec.md` before approval.
- **Blind review.** The reviewer gets the spec, the diff and the test output, never the builder's summary.
- **Claim first.** Mark a part `doing (claude)` or `doing (antigravity)` in `index.md` and commit that before editing. Never start a part someone else claimed.
- **Risky parts are split.** If a part hits a review trigger, one agent writes its tests and the other writes the code without editing those tests.
- **Disagreements** go under Open questions in `index.md` as `pick: <recommendation>; chose: <the user's answer>`.

## Working rules

- Handle requests in arrival order unless the user says "stop", "now" or "first". Before ending, list each as done, skipped (why) or blocked (on what).
- Build only what the current step needs. No extra options, files or dependencies.
- When a choice is open, give one suggestion with its reason and wait.
- Never claim a result you did not see in this session. Say what you did not check.
- If the same fix fails twice, stop editing, write down the assumption both tries shared, and test that.
- On a mistake: what happened, which instruction was missing or unclear, the wording that fixes it. No apologies. If a rule in this skill was broken, add it to `DECISIONS.md` in the SPhaECricus repo with the evidence: that log decides which rules become checks.

## The checker

`spx` is `node <checkout>/bin/spx.mjs`, where `<checkout>` is two levels above the real (not linked) path of this folder.

- `spx check-spec <spec.md>`: is the spec well formed and free of open questions?
- `spx proof <spec.md>`: does every criterion have a `test(AC-n)` commit?

After `spx install`, the agent guard refuses git commands that skip or switch off the hooks, force-push, or push to the default branch. Fix what a check reports. Do not work around it or use `--no-verify`.

## Keywords

These count only when the user's own message starts with one as a whole word. A keyword approves exactly the steps it names, for that run only. [phases/ship.md](phases/ship.md) has the steps.

| Keyword | Runs | Stops before |
|---|---|---|
| `dex commit` | branch if needed, checks, atomic commits | pushing |
| `dex push` | `dex commit`, review, push the branch | opening a pull request |
| `dex pr` | `dex push`, fill in and open the pull request | merging |
| `dex ship` | `dex pr`, merge, update the local default branch | deleting the branch |
| `dex wrap` | devlog entry, final state of every request | any git action |
