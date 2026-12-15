# Security

Used at three points, whenever a change hits a review trigger. For a release or anything public-facing, offer a full audit with the `security-audit` skill as well (Claude Code only).

## In the spec: threat model

Answer in a few lines:

- **Protect:** what would hurt to lose, leak or change?
- **From:** who could try, and what can they already do?
- **Boundary:** where does data you do not control enter, and what must be true after that point?

Turn each threat that could really happen here into a criterion with a visible result, e.g. "Given a request with no session, when it calls /export, then it gets 401 and no file is written". List threats you accept, with the reason.

## In the build: attack tests

One agent writes the test that performs the attack. The other writes the code that stops it and may not edit that test.

## In the review: the pass

1. List every place in the diff where outside data enters, and follow each to where it is used.
2. Look for: a missing permission check on this path or a sibling path; data that becomes code (SQL, shell, HTML, file paths, prompts); secrets in code, logs or errors; a request that can reach internal addresses; unsafe defaults; new dependencies that are unknown or unpinned; destructive commands built from input.
3. Try to disprove each candidate. Read the code that calls it and the framework's own protection. Drop it if outside data cannot reach it.
4. Keep a finding only with all of: `file:line`, who the attacker is, the steps, what they gain, and the smallest fix.
5. Report findings by impact. If there are none, say what you checked.

Test only locally, with made-up data. Never print a secret you find: give its location and advise rotating it.
