---
name: litpi-start-work
description: Carry out an existing plan file row by row until it is done. Use when the user types lit start work.
disable-model-invocation: true
---

# Start work

The plan file is the record of progress. LitPi reads it when you stop, and sends you back while a row is open.

For each open row, in order:

1. Do the step, and only that step.
2. Run its `Check:` and read the result. If it fails, fix the cause and run it again.
3. When the check passed, change that row's `- [ ]` to `- [x]` in the plan file at once, before the next row.

When a row cannot be done, leave it unticked, write an indented line `IMPOSSIBLE: <reason>` under it, and go on with the
next row. Never tick a row whose check did not pass, never weaken a check, and never make up a missing input.

Run each step that a row asks for, also a push or a release. LitPi holds the ones that need the user's own yes: it parks
the command, says so, and shows the user the list at the end. Then write `BLOCKED: waits for approval of step <number>`
under the row and go on. When LitPi refuses a step, do not look for another way to do it.

When no row is left to do, stop. Tell the user what is done, and name each row that is not, with its reason.
