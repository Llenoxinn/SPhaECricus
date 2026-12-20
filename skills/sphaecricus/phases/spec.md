# Spec

Goal: a file that a builder who never saw the chat can build from without guessing.

1. Copy [../templates/spec.md](../templates/spec.md) to `docs/specs/<feature>/spec.md` on the branch `feat/<feature>`.
2. Write each criterion as `- AC-<n>: Given ..., when ..., then ...`, with real values. It must describe something a user or caller could notice. Never reuse a number.
   - Inputs that behave alike are one criterion that names each case.
   - No criterion for wording, for something staying removed, or about a test. Those go under "Changes without a test".
   - More than 15 means two specs.
3. Write `OPEN: <question>` where you would have to invent an answer.
4. Fill in `Triggers:` from the review triggers in `SKILL.md`. If there are any, add `## Threat model` and turn each real threat into a criterion (see [../security.md](../security.md)).
5. Run `spx check-spec`.
6. Spec check: ask the other agent to read only `spec.md` and return at most 5 questions where a wrong guess would change the build. Put them to the user in one round, then update the spec.
7. Set `Status: approved` only after the user approves and no `OPEN:` is left. Commit it as `docs(spec): ...`.

A Change uses the same file, kept short: goal, a few criteria, out of scope.

If the scope changes later, change the spec first, get approval, then change the code.
