# Grill

Goal: settle every decision that changes what gets built, before anything is written.

1. Look up facts yourself: the code, the config, the docs. Ask the user only for decisions.
2. Ask one question at a time, most consequential first. Give your recommended answer and its reason, then wait.
3. Offer only options you have checked can work here.
4. When an answer would add a new table, route, dependency or stored field, say so and put the cheapest version that reuses existing code beside it.
5. For a creative choice (a name, a look, copy, a game mechanic), use the `antialgorithm` skill if it is installed: name the obvious pick first, then offer options that differ in kind. Never use it for code, criteria or choices already made. Known issue: its `scripts/seed.py` is missing, so skip the seed step and start from the project's own context.
6. Stop when no open decision would change the build. List the decisions in a table and ask the user to confirm.

Write no spec or code until they confirm. Then go to [spec.md](spec.md) in the same session, while the answers are still at hand.
