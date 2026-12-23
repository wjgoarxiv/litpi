---
name: litpi-autoresearch
description: Improve one number by many small measured tries. Use when the user types "lit autoresearch".
disable-model-invocation: true
---

# Autoresearch

Change one thing, measure, keep it only if the number got better, and go on until the budget is used.

**Before the first try, agree with the user on**
- the number, the command that gives it, and which way is better
- what must stay true (tests pass, size, quality), as a second command
- which files may change
- the budget: number of tries, time, and money when the measuring costs something

Then:

1. Work on a separate branch or worktree, starting from a clean state. Commits there are part of this agreement; ask for
   them together with the budget.
2. **Measure the start** at least three times. The spread is the noise. A gain smaller than the noise is no gain; if the
   noise is too large, make the measuring better first.
3. Keep a table in `plans/<name>-tries.md`: number, idea, result, kept or not, what was learned.
4. **Each try**: pick the idea with the best chance per effort, with a reason why it should help. Change one thing. Run the
   second command first, then the number.
   - better by more than the noise: keep it, commit it
   - otherwise: put the files back to the last kept state, and write down why it did not help
5. After five tries without a gain, stop polishing. Read the table, look at where the time or the errors really are, and
   take a different kind of idea.
6. **Never change the measuring to win**, never fit the work to the test data, and keep some data aside that is only used at
   the end.
7. **Stop** when the budget is used, the target is reached, or there are no more ideas with a reason.

At the end measure the start and the best state again, side by side, and on the data kept aside. Report both numbers with
their spread, the changes that made the difference, and what did not work. The user decides whether it goes into the main
branch.
