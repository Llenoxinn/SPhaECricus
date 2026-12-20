# Review

Goal: find what the builder could not see.

Run this in a fresh session, on a different model family from the builder's (`index.md` says who built each part). Read only `AGENTS.md`, the spec and the diff against `Base:`. Do not read the builder's summary. Edit no product code.

1. Run the full test suite and `spx proof`. Keep the output.
2. For each criterion, read its test. Would it fail if the behavior broke? If unsure, break the code, run it, restore the code.
3. Compare the diff with the spec: anything missing, extra, or listed as out of scope?
4. Hunt for states the spec did not list: empty, repeated, interrupted halfway, two at once, an error after a partial write. Report a bug only if you reproduced it.
5. If the diff touches a review trigger, run the pass in [../security.md](../security.md).

Write `docs/specs/<feature>/review.md`:

- **Verdict:** PASS or FAIL, the reviewing model, and the commit range.
- **Evidence:** the commands and their results.
- **Findings:** each with `file:line`, how to reproduce it, and a suggested fix.
- **Notes:** anything that is not a real problem. Notes never fail a review.

FAIL only for a failing suite, a missing or empty proof, out-of-scope code, a reproduced bug or a confirmed security finding.

Show the findings and wait for "fix" or "reject" on each. An accepted behavior or security finding becomes a new criterion, with approval, and goes back to the builder. Then review only the new commits, plus one full test run.

For a Bug fix or Change with no spec folder, report in the conversation and write no file.
