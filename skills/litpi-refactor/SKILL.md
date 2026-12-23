---
name: litpi-refactor
description: Give code a new shape while it behaves the same. Use when the user types "lit refactor".
disable-model-invocation: true
---

# Refactor

The behaviour stays the same; only the shape changes. A bug you find on the way is reported, not fixed inside this work.

1. **Say the goal** in one sentence: what will be easier afterwards? Without an answer, say so and stop.
2. **Find the edges.** Search for every use of what you will change: calls, imports, names in text and settings, docs,
   other packages. Names that people outside this project use must keep working, or the user decides.
3. **Tests first.** Run the suite and write down the result. Where the code has no test, write tests for what it does today,
   also its odd results, before you touch it. If that is not possible, tell the user the risk and ask.
4. **Small steps.** One kind of change at a time: rename, move, pull out, put in, change the order of parameters. Run the
   tests after each step. When a step fails, undo it and take a smaller one; do not repair forward.
   Use `../litpi-structural-search/SKILL.md` for the same change in many places.
5. **Move and change apart.** Moving a function and editing it are two steps, so that the diff can be read.
6. **Finish.** Remove the old way completely: no copy, no unused export, no "old" comment. Run the full suite, the type
   checker and the linter, and compare with the result from step 3.

Show the user the new shape in a few lines, what became simpler, and the behaviour you found that looks wrong.

Stop and ask when the work grows beyond the files you named, when tests must change to pass, or when the old behaviour is
not clear.
