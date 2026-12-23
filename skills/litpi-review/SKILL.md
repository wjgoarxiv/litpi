---
name: litpi-review
description: Review a change, branch or plan and report proven problems. Use when the user types "lit review".
disable-model-invocation: true
---

# Review

Find what is wrong before the user does. Change nothing unless the user also asked for fixes.

**Pick the kind.** A named diff, branch or pull request, or changed files in `git status`: review the work. A plan with no
ticked row and no change: review the plan. Neither: ask which one. Say in the first line what you review.

## A change

1. Collect the facts: what the user wanted, the diff (`git diff <base>...HEAD`, or `git diff HEAD` for changes that are
   not committed), and the whole of each changed file, not only the changed lines. Look at another branch in a separate
   worktree; do not switch the user's branch.
2. Go through the five looks in `references/lanes.md`, one after another: goal, code, security, tests, surroundings. If
   you have a `task` tool, give each look to its own read-only helper, with the text of that look and the diff.
3. Prove each finding: a command that shows it, or the exact input and the lines it passes through. Drop what you
   cannot prove, or list it as a question.
4. Run the project's tests, and use the changed thing once yourself.

## A plan

Check that it has one goal, that every row ends in something that can be checked, that the order respects what depends on
what, that a push, release or deletion has its own row, and that open questions are written down. Check that the files it
names exist. Then answer: ready, or the smallest changes that make it ready.

## Report

Worst first. For each finding: `file:line`, what goes wrong and with which input, and the smallest fix.

- **Must fix**: wrong result, lost data, security hole, or the goal is not met.
- **Should fix**: will cause trouble soon.
- **Small**: at most three of these.

End with one line: pass, fail, or not finished because of what was missing. "Pass" needs all five looks. With no
findings, say so and name what you did not check. Do not fill the list with matters of taste.
