# Ship

Pass each gate before the next. Stop on a failed check, an open finding, a conflict or a risk of losing files: suggest a fix and wait.

1. **Branch.** Before the first edit, `git fetch origin` and branch from the default branch: `feat/<feature>` for work with a spec, else `<type>/<short-name>`. Only a new repo's root commit goes on the default branch.
2. **Commit.** One thing per commit, with a Conventional Commit subject. Keep refactors apart from behavior changes. No AI attribution or co-author trailers.
3. **Checks.** Run the project's tests and lint on the finished work, and `spx proof` when there is a spec.
4. **Review.** [review.md](review.md) says PASS and every finding has the user's answer. Only typo-level changes skip this.
5. **Push.** Only when asked: `git push -u origin <branch>`. Never force, `--all`, `--mirror` or `--tags`.
6. **Pull request.** Fill in the repo's template from the diff, the command output and the spec. The reviewer checks every field. Write `Unknown` rather than guess, and use only labels that exist. Show it, then ask: "Should I submit this, or will you?"
7. **Merge.** Report each gate with its evidence and suggest merge or hold. Merge only after a clear yes, through the pull request, with a merge commit. First run `gh repo view --json deleteBranchOnMerge`: if it fails or is not `false`, stop and tell the user. Ask before deleting a branch.

A `dex` keyword answers the questions for the steps it names. It never covers force-pushes, rewriting history, deleting branches, releases, deploys, or creating issues or labels.

## Wrap

Add an entry at the top of `docs/devlog.md`: date, model, what was done, where it stopped, open decisions, next step. Keep it under a minute to read. After a feature, also explain in plain words what was built and how to try it, defining each new term in one sentence.
