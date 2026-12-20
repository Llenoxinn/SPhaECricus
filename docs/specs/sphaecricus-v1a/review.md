# Review: SPhaECricus v1a

- **Verdict:** FAIL
- **Reviewer:** Antigravity (Orchestrator) — independent model family from builder (Claude)
- **Spec:** `docs/specs/sphaecricus-v1a/spec.md`
- **Commit range:** `432cd44..7728182` (`main..feat/sphaecricus-v1a`, 38 files, +1261 lines)
- **Date:** 2026-12-15

## Evidence

Environment: Windows, Node.js `v24.15.0`. Working tree clean before review.

1. **`npm test`** (`node --test "test/**/*.test.mjs"`) — **exit 0** (16/16 passing, 148.8s):
   - AC-1, AC-2, AC-3, AC-4, AC-5 (`test/check-spec.test.mjs`)
   - AC-6, AC-7, AC-8 (`test/proof.test.mjs`)
   - AC-9, AC-10, AC-11, AC-12, AC-13, AC-14 (`test/hooks.test.mjs`)
   - AC-15 ×2 (`test/push.test.mjs`)
2. **`node --test`** — **exit 0** (17/17 passing, includes `test/helpers.mjs` as a 0-subtest file, 74.1s).
3. **`node bin/spx.mjs check-spec docs/specs/sphaecricus-v1a/spec.md`** — **exit 0**:
   - `OK docs/specs/sphaecricus-v1a/spec.md`
4. **`node bin/spx.mjs proof docs/specs/sphaecricus-v1a/spec.md`** — **exit 0** (all 15 criteria proven):
   - `AC-1 8931df8` through `AC-15 77bd466`
5. **Spec vs. diff check:**
   - All 15 criteria (`AC-1`–`AC-15`), all documented `Changes without a test` (`skills/sphaecricus/` skill/phases/security/templates, `README.md`, `DECISIONS.md`, `antialgorithm` rule + `scripts/seed.py` known issue), and executable modes (`100755` on `bin/spx.mjs` and all 14 `git-hooks/` stubs) are present.
   - No out-of-scope v1b or Later items (agent hooks, installer, global rules pointer, `/sphaecricus init`, CI) were added.
   - Zero npm dependencies (`package.json` has no `dependencies`).
6. **Edge-case & security reproduction:** All findings below were reproduced locally against the branch code in isolated temporary directories (no product files modified).

## Findings

### Security pass findings (ranked by impact)

#### F-1 [Security — High]: Git option injection in `spx proof` via `Base:` header
- **Location:** `lib/proof.mjs:16`
- **Attacker:** Author of a cloned repository or PR who controls `docs/specs/<feature>/spec.md` (explicitly inside the Threat Model: "a cloned repo with hostile file contents").
- **Reproduce:**
  1. In a repo with only a single `chore: init` commit (zero `test(AC-n)` commits), create a spec with `Base: --format=%h%x00test(AC-1):%x20fake%n%h%x00test(AC-2):%x20fake` and run `node bin/spx.mjs proof <spec.md>`.
     - Result: exits `0` and prints `AC-1 <hash>` and `AC-2 <hash>`.
  2. Create a spec with `Base: --output=<dir>/injected` (forward slashes) and run `node bin/spx.mjs proof <spec.md>`.
     - Result: git writes a new file `<dir>/injected..HEAD` on disk containing the git log output.
- **What they gain:**
  - Complete forgery of `spx proof` without a single `test(AC-n)` commit (breaks the Threat Model guarantee of "trust that a commit passed the checks it claims").
  - Arbitrary file creation/truncation on disk (ending in `..HEAD`) from a read-only CLI command.
- **Suggested fix:** Resolve and validate `base` before `git log` using `git(cwd, ['rev-parse', '--verify', '--end-of-options', `${base}^{commit}`]).trim()`, then pass `${baseSha}..HEAD` to `git log`. Invalid or flag-shaped values throw and fall into the existing `cannot read commits since Base` error with its `Fix:` line.

#### F-2 [Security — High / Bug]: Hook dispatcher runs non-shebang/non-executable `.git/hooks/*` via `sh` and breaks non-`sh` repo hooks
- **Location:** `git-hooks/run.mjs:37-41`
- **Attacker / Threat Model impact:** Violates the Threat Model boundary ("A repo's own `.git/hooks/*` scripts run as git would run them anyway (AC-9); the dispatcher adds no new way to run repo code"). Also breaks AC-9 for legitimate non-`sh` repo hooks (Node, Python `pre-commit`, Ruby, compiled binaries such as `git-lfs` or `lefthook`).
- **Reproduce:**
  1. *(Runs what git refuses)* Put `echo ran_without_shebang > marker.txt` (no `#!` line) in `.git/hooks/pre-commit`, stage a file, and commit.
     - Without `core.hooksPath`: git refuses to run it (`cannot spawn .git/hooks/pre-commit`) and `marker.txt` is not created.
     - With `core.hooksPath`: `run.mjs` invokes `sh .git/hooks/pre-commit`, exits `0`, and creates `marker.txt`. (On POSIX, `existsSync(own)` also ignores the `+x` mode bit, so a `chmod -x` disabled hook is still executed.)
  2. *(Breaks valid non-`sh` hooks)* Put `#!/usr/bin/env node\nconsole.error("node hook ran");\nprocess.exit(0);\n` in `.git/hooks/pre-commit` and commit.
     - Without `core.hooksPath`: exits `0` and prints `node hook ran`.
     - With `core.hooksPath`: exits `1` with `sh` syntax error (`syntax error near unexpected token '"node hook ran"'`).
  3. *(Directory at hook path)* Create a directory `.git/hooks/pre-commit` and commit -> exits `1` with `Is a directory`.
- **What they gain:** Execution of disabled/non-hook files under `.git/hooks/` that git itself ignores, plus denial of service for repositories using non-`sh` hooks.
- **Suggested fix:** Confirm `statSync(own).isFile()`. On POSIX (`process.platform !== 'win32'`), verify `accessSync(own, constants.X_OK)` and run `spawnSync(own, args, ...)` directly so the OS handles `#!` and binaries. On Windows, run executable extensions directly, or verify the file begins with `#!` before invoking `spawnSync('sh', ['-c', 'exec "$1" "$@"', '_', own, ...args], ...)` so Git Bash honors the `#!` interpreter and skips plain non-shebang files.

#### F-3 [Security — High]: `pre-commit` ignores typechange (`T`) entries, bypassing all staged-file checks
- **Location:** `git-hooks/checks.mjs:28`
- **Attacker:** An agent or contributor replacing a tracked symlink with a regular file (or vice versa) to bypass AC-11 and AC-12.
- **Reproduce:**
  1. In a repo with `core.hooksPath` set, commit a symlink (`120000`) at `secret.txt`.
  2. Replace `secret.txt` in the index with a regular file (`100644`) containing a fake `ghp_<36 chars>` token (`git diff --cached --name-status` reports `T	secret.txt`).
  3. Commit (`git commit -q -m "feat: replace symlink with secret file"`).
  - Result: `--diff-filter=ACMR` excludes `T`, so `pre-commit` scans nothing and the commit succeeds (exit `0`) with the secret committed.
- **What they gain:** Full bypass of secret scanning, home-path checks, >1 MB binary blocking, agent/env checks, and `spec.md` validation on any typechanged path.
- **Suggested fix:** Replace `--diff-filter=ACMR` with `--diff-filter=d` (exclude only deletions), combined with skipping gitlinks (`160000`) per F-6.

#### F-4 [Security — Medium]: Case-sensitive agent-file, `.env`, and Windows home-path checks are bypassed on Windows/macOS
- **Location:** `git-hooks/checks.mjs:11-15`, `git-hooks/checks.mjs:34-41`
- **Attacker:** An agent or human on a case-insensitive filesystem (Windows/macOS) committing differently cased local files or a lowercase Windows home path.
- **Reproduce:**
  1. In a repo with `core.hooksPath` set on Windows, stage (`git add -f`) and commit each of: `claude.md`, `.ENV`, `.CLAUDE/settings.json`, `DOCS/devlog.md`, and a text file containing `c:\users\<name>\notes` (substitute any alphanumeric name for `<name>`).
  - Result: all 5 commits exit `0` and are committed without refusal.
- **What they gain:** Local agent instructions, `.env` files, and absolute Windows user paths enter git history despite AC-11 (while Windows/macOS tools still read `claude.md`, `.ENV`, and `.CLAUDE/` identically).
- **Suggested fix:** Compare lowercased path segments against lowercased sets in `agentFileReason`, add the `i` flag to the Windows `HOME_PATHS` regex (`/\b[A-Za-z]:[\\/]Users[\\/][A-Za-z0-9._-]+/i`), and add the `i` flag to `SPEC_PATH` so `DOCS/specs/f/spec.md` cannot bypass AC-12 on Windows/macOS.

#### F-5 [Security — Medium]: `pre-commit` leaks secrets verbatim to stderr when a staged `spec.md` contains a secret on a malformed criterion or `Triggers:` line
- **Location:** `git-hooks/checks.mjs:55-59`, `lib/spec.mjs:54`, `lib/spec.mjs:72`
- **Attacker / Threat Model impact:** Accidental secret pasted into a staged `docs/specs/<feature>/spec.md` under `## Acceptance criteria` (malformed bullet) or on `Triggers:`. Violates AC-11 ("never the secret itself") and the Threat Model ("never print a found secret").
- **Reproduce:**
  1. Stage `docs/specs/f/spec.md` with `- token: ghp_<36 chars>` (using a real-shaped fake token) under `## Acceptance criteria`.
  2. Run `git commit -m "docs(spec): add f"`.
  - Result: exits `1`, but stderr prints `sphaecricus pre-commit: docs/specs/f/spec.md:15: criterion line is not shaped "- AC-<number>: ...": - token: <FULL TOKEN>` right above `docs/specs/f/spec.md:15 looks like a GitHub token (value not shown)`.
- **What they gain:** Secret exposure in terminal output, agent chat transcripts, and hook logs.
- **Suggested fix:** Redact any substring matching `SECRETS` before printing `checkSpec` problem messages in `git-hooks/checks.mjs` (or run the secret scan first in `preCommit` and redact/omit raw line text when a secret matched).

### Functional bugs & test proof gaps

#### F-6 [Bug]: Staged git submodule (gitlink `160000`) crashes `pre-commit`
- **Location:** `git-hooks/checks.mjs:54`
- **Reproduce:**
  1. Add a submodule to a repo with `core.hooksPath` set (`git -c protocol.file.allow=always submodule add <sub-repo> submod`).
  2. Run `git commit -m "chore: add submodule"`.
  - Result: exits `1` with an uncaught Node.js stack trace (`Error: Command failed: git show :submod`) and no `Fix:` line.
- **Suggested fix:** Use `git diff --cached --raw -z --diff-filter=d`, skip content inspection when the new mode is `160000` (gitlink), and read blobs via `git cat-file blob <dstSha>` (which also eliminates `:path` revspec ambiguity for filenames starting with `<stage>:` on POSIX).

#### F-7 [Bug]: `commit-msg` skips the AC-14 proof-ID check when the subject includes breaking-change `!`
- **Location:** `git-hooks/checks.mjs:140` (and `lib/proof.mjs:4` for consistency)
- **Reproduce:**
  1. On branch `feat/f` with `docs/specs/f/spec.md` containing only `AC-1` and `AC-2` and `core.hooksPath` set, run `git commit --allow-empty -m "test(AC-9)!: stray with bang"`.
  - Result: `SUBJECT` (`checks.mjs:93`) accepts `!`, `proofId` (`checks.mjs:140`) does not match `!`, and the commit exits `0` without checking the spec.
- **Suggested fix:** Change `git-hooks/checks.mjs:140` to `/^test\((AC-\d+)\)!?:/` (and update `lib/proof.mjs:4` to `/^test\((AC-\d+)\)!?:\s/` to stay consistent).

#### F-8 [Bug]: `spx proof <path>` inspects `process.cwd()` instead of the spec file's repository
- **Location:** `bin/spx.mjs:26`
- **Reproduce:**
  1. Create a valid feature repo at `<repo>` with `docs/specs/f/spec.md` (AC-1, AC-2) and both proof commits on `feat/f`.
  2. Run `node bin/spx.mjs proof <repo>/docs/specs/f/spec.md` from `os.tmpdir()` -> exits `1` (`cannot read commits since Base "main"`).
  3. Run the same command from another git checkout (e.g. `SPhaECricus`) -> validates `<repo>`'s spec against the other repo's commits.
- **Suggested fix:** Pass `dirname(resolve(path))` as `cwd` to `proof(readFileSync(path, 'utf8'), dirname(resolve(path)))`.

#### F-9 [Bug]: `pre-push` misses `origin/HEAD` when pushing by URL or alternate remote
- **Location:** `git-hooks/checks.mjs:153-160`
- **Reproduce:**
  1. Create a bare repo with default branch `trunk`, push initial commit to `origin trunk`, run `git remote set-head origin trunk`, and commit again on `trunk`.
  2. `git push origin trunk` exits `1` (blocked).
  3. `git push <bare-repo-path> trunk` exits `0` (falls back to `'main'` because `refs/remotes/<path>/HEAD` does not exist, allowing direct push to `trunk`).
- **Suggested fix:** In `defaultBranch(remote)`, check `refs/remotes/${remote}/HEAD`, then fall back to `refs/remotes/origin/HEAD`, then `'main'`.

#### F-10 [Bug]: `commit-msg` hardcodes `#` comments and rejects valid commits when `core.commentChar` is customized
- **Location:** `git-hooks/checks.mjs:97-105`
- **Reproduce:**
  1. In a repo with `core.hooksPath` set, run `git config core.commentChar ";"`.
  2. Write `; comment line\nfeat: valid subject\n` to `msg.txt` and run `git commit --allow-empty -F msg.txt --cleanup=strip`.
  - Result: exits `1` with `subject is not a Conventional Commit: "; comment line"`.
- **Suggested fix:** Read `core.commentChar` via `git('config', '--get', 'core.commentChar')` (default `'#'`), strip lines beginning with that character, and handle the scissors line even when it appears on line 1 (no preceding `\n`).

#### F-11 [Test gap — AC-10]: AC-10 proof test omits `push` and does not verify a normally-refused commit passes when opted out
- **Location:** `test/hooks.test.mjs:31-41`
- **Reproduce:** Inspect `test/hooks.test.mjs:31-41`: the test commits a clean file (`a.txt`) with a valid subject (`chore: test`) and only asserts absence of the `SPHAECRICUS_TRACE` log string; it never tests `git push` (AC-10 requires "when a commit **or push** is made"). If `sphaecricus.off` broke specifically for `pre-push`, this test would still pass. *(Manual check during review confirmed `sphaecricus.off true` does currently allow a `main` push and forwards stdin to `.git/hooks/pre-push`.)*
- **Suggested fix:** Expand the AC-10 test to commit a normally-refused file/message (e.g., `CLAUDE.md` with a non-conventional subject) and push to `main` with a repo `.git/hooks/pre-push` hook verifying stdin delivery and exit status.

## Security pass — what else was checked and cleared

- **Entry points traced:** `spec.md` contents (`lib/spec.mjs`, `lib/proof.mjs`), CLI `<spec.md>` arg (`bin/spx.mjs`), hook shell stubs (`git-hooks/*`), dispatcher (`git-hooks/run.mjs`), staged paths/blobs (`git-hooks/checks.mjs:preCommit`), commit message & branch name (`git-hooks/checks.mjs:commitMsg`), `pre-push` remote arg & stdin (`git-hooks/checks.mjs:prePush`), and workflow prompts (`skills/sphaecricus/**/*.md`).
- **Shell execution & filename injection:** All `git` calls use `execFileSync('git', [...])` without a shell; hook stubs properly double-quote `"$(dirname "$0")/run.mjs"` and `"$@"` (verified in a checkout path containing both a space and a single quote).
- **Branch-name path traversal (`git-hooks/checks.mjs:118-121`):** Checked `feat/../../...` against `join(top, 'docs', 'specs', feature, 'spec.md')` — disproved because `git check-ref-format` forbids `..` in branch names.
- **`pre-push` remote name & SHA args (`git-hooks/checks.mjs:155, 164`):** `refs/remotes/${remote}/HEAD` cannot start with `-`; SHAs on `pre-push` stdin come from git itself.
- **Agent prompt injection (`skills/sphaecricus/SKILL.md`, `phases/ship.md`):** Precedence prevents a repo's `AGENTS.md` from relaxing the hard safety rules (`SKILL.md:16`), and `dex` keywords only trigger when the user's own message starts with them as a whole word (`SKILL.md:77`).
- **Dependencies:** None (`package.json` has zero runtime or dev dependencies).

## Notes

*(Notes never fail a review.)*

- `bin/spx.mjs:16, 26`: passing a nonexistent spec path throws an unhandled `ENOENT` stack trace instead of a clean error with a `Fix:` line.
- `lib/spec.mjs:29`: a spec with a missing `Status:` header or capitalized `Status: Approved` is treated as unapproved (`approved === false`), so `OPEN:` lines are not flagged.
- `git-hooks/checks.mjs:24`: `maxBuffer` is 256 MB; staging a binary larger than 256 MB will throw `ENOBUFS` instead of printing the `> 1 MB` `Fix:` message. Checking blob size with `git cat-file -s` before reading avoids loading huge binaries into memory.
- `git-hooks/checks.mjs:175`: `prePush` splits stdin on `\n` without stripping `\r` (git emits LF, but synthetic CRLF stdin causes `isZero(remoteSha)` to fail).
- `git-hooks/checks.mjs:12`: `AGENT_DIRS` blocks `.cursor`, `.codex`, and `.gemini` in addition to `.claude`, `.agents`, and `.remember` listed in AC-11 (consistent with the intent that agent dirs stay local; worth mentioning in the spec or README if kept).
- `git-hooks/checks.mjs:95`: `AI_TRAILER` uses `\b` word boundaries, so concatenated names like `ClaudeCode` or `CursorAI` do not match.
- `test/hooks.test.mjs:74-78`: AC-11 test checks file name and redaction of `ghToken`/`antKey`/`aws`/`alice`, but does not assert the `:line` number for secrets or include the PEM header in the redaction loop.
- `git-hooks/` stubs cover the 14 standard client hooks; less common hooks (e.g., `reference-transaction`) are not forwarded when `core.hooksPath` is set globally.
- `test/helpers.mjs` runs as an extra empty test file under bare `node --test` (17 tests vs. 16 under `npm test`).
