---
name: litpi-autoresearch
description: Improve one number by many small measured tries. Use when the user types "lit autoresearch".
disable-model-invocation: true
---

# Autoresearch

Change one thing, measure, keep it only if the number really got better, and go on until the budget is used. Three
things go wrong: a gain that is only noise, a measuring that was bent to win, and a revert that also took the user's own
work.

Use it when a command prints the number and many different changes are possible: a time, a size, a score, an error
count. If "better" is a matter of taste, or one run takes hours, make a plan with `../litpi-plan/SKILL.md` instead.

**Agree first**, in one short message and one yes. Fill in what the project cannot tell you.

```
NUMBER:    <command>, <which way is better>, stop at <target, if any>
GUARDS:    <commands that must keep passing: tests, a size cap, a quality score>
MAY CHANGE: <files and folders>
FROZEN:    <the measuring script, its data, the tests, their settings>
BUDGET:    <tries>, <time>, <money, if a try costs>
RUN CAP:   <longest time for one try; a try over it counts as failed. Default: twice the start run>
BRANCH:    <name>, commits yes or no
```

New dependencies are not allowed unless the user says so. Commits are part of this answer. While a LitPi plan runs,
commits wait for the user unless the plan has the line `Run charter: commit on <branch> in <folder>`. A filled example:
`references/worked-run.md`.

**Set up**
1. Work on a new branch. Best in a separate folder: `git worktree add <folder> -b <branch>`. But a new folder has no
   installed dependencies; if the run needs them, use a new branch in place and do not install anything unasked. In
   place, `git status` must be clean first: if the user has unsaved work, ask them to commit or set it aside; do not
   stash it yourself. Note the start commit (`git rev-parse --short HEAD`).
2. **Measure the start** at least three times (a time: five, the first thrown away; `references/measuring.md`) and
   write down all values. The spread, largest minus smallest, is the noise. The smallest gain that counts is the larger
   of the noise and what the user says is worth having, as a percent of the current best (the start, until a try is
   kept). If the noise is more than a third of the gain you hope for, the measuring is the problem: see
   `references/measuring.md`. Fixing it is allowed only now, before the start is measured, and only with the user's yes.
   Afterwards the measuring is fixed, except that the noise is measured again, with the same command, whenever the
   current best is half the start or less, because the spread of a time shrinks with it.
3. **Keep aside** some data or inputs that no try may look at, for the end. If the number has none (one fixed input),
   pick a second input of another size and say so.
4. Make `plans/<name>-tries.md`, a table: try, idea, why, result, kept or not, learned. Add a row after every try. Write
   no `- [ ]` rows in it, because LitPi reads those as a plan. A restarted session continues from this table and `git
   log` of the branch.

**Each try**
1. Pick the idea from evidence: a profile, the list of failing cases, the largest error code. Write the reason in a
   line. Prefer the best chance per effort.
2. Change one thing. One idea can touch many lines; two ideas in one try cannot be told apart.
3. Check the measuring was not touched: `git diff --stat <start commit> -- <frozen paths>` must print nothing.
4. Run the guards, then the number. Read the guard output itself: a test that was deleted also "passes", so compare the
   count of tests with the start.
5. Decide:
   - a guard fails: discard. Never loosen a guard.
   - gain below the smallest gain: discard. A gain is against the current best, the last state you kept.
   - gain up to twice the smallest gain: run the number once more; keep only if both runs beat the current best by at
     least the smallest gain.
   - more than twice: keep.
   - the same number with less code: keep. That is a win.
   - a small gain that adds a screenful of code or a new moving part: discard, and write "not worth its weight".
6. Keep means commit, with the idea and the numbers before and after in the message. Discard means put back only your
   own change: `git restore -- <the files you changed>`, and delete new files by name. Never `git reset --hard`, `git
   clean` or `git checkout .`; they take other work with them, and a running LitPi plan holds them anyway.
7. Write the row.

**Crashes.** A trivial cause (a typo, a missing import): fix it and run the same try again, once. A broken idea: write
"crash", put the files back, go on. A try over the run cap is killed and counts as failed. Three crashes in a row: stop
and look at the harness before you try anything else.

**Stuck.** After five tries without a keep, stop and read the table. Sort the tries into families (algorithm, data
layout, settings, caching, removing work). Next take a family you have not tried, or one bigger step in the direction
that did keep, or two near misses together as one new try. Profile again, because the bottleneck may have moved. After
two such resets without a gain, stop and say where the limit probably is.

**Never**: change the measuring, its data or a guard; special-case the test inputs, hard-code answers or tune to the
data kept aside; skip or delete a test; hide errors with ignore comments or casts; raise the budget yourself.

**Stop** when the budget is used, the target is reached, no idea with a reason is left, or the crash rule fires.

**The end.** Measure the start commit and the best state side by side, at least three runs each, alternating them so
that drift hits both. Do it on the normal input and on the data kept aside. If the gain is gone on the aside data, the
work is fitted to the test; say so. Report both numbers with their spread, the kept changes with the effect of each, and
what did not work, since that saves the next person time. Leave the branch as it is. The user decides what goes into the
main branch.
