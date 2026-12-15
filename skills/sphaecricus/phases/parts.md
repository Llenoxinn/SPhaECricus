# Parts

Goal: the shortest list that lets the build start, or lets two agents build without colliding.

1. Read the approved spec and the code it touches.
2. Copy [../templates/index.md](../templates/index.md) to `docs/specs/<feature>/index.md`.
3. Split into parts that each work on their own, from entry point to result, not layer by layer. Each part lists the criteria it proves and the files it owns. Every criterion belongs to exactly one part.
4. Two parts that share a file, or a table, route or config key, cannot run at the same time: give one a "blocked by".
5. Mark parts that hit a review trigger as `risky` and name who writes the tests and who writes the code.
6. List anything the code shows that the spec does not answer under Open questions. Settle those with the user before building.

One part is fine. Do not write a file per part, or restate the spec.

Show the list and wait for "go".
