---
name: litpi-review
description: Review a change, branch or plan and report proven problems. Use when the user types "lit review".
disable-model-invocation: true
---

# Review

Find what is wrong before the user does. Change nothing in the project unless the user also asked for fixes.

**Pick the kind.** A named diff, branch, commit range or pull request, or changed files in `git status`: review the
work. A plan file with no ticked row and no change: review the plan. A plan with ticked rows and a diff: review the
work, and hold it against the plan (`references/plans.md`, "Did the run follow its plan?"). Neither: ask which one.
Say in the first line what you review and against which base.

The author's account is a claim: commit messages, a pasted summary, "all tests pass". Check it. If you wrote the change
yourself in this session, say so in the first line and lean on running things, not on rereading your own reasoning. It
will read as correct to you.

## A change

1. **Collect the facts.**
   - What the user wanted: the conversation, the plan, the issue text. If nothing states it, review the code alone and
     report the goal look as `not finished: the goal is not written anywhere`.
   - The base: `git merge-base HEAD main` (or `master`, or what `git symbolic-ref --short refs/remotes/origin/HEAD`
     names). Never guess a base; say which one you used.
   - The diff: `git diff <base>...HEAD` for commits, `git diff HEAD` for work not committed, both when both exist.
     These miss new files that git does not know yet. List them with `git ls-files --others --exclude-standard` and
     read each one.
   - The whole of each changed file, not only the hunks, and for each changed name its other uses
     (`git grep -n <name>`).
   - A pull request: with `gh`, `gh pr view <number>` and `gh pr diff <number>`. Without it, ask for the branch.
   - Another branch: `git diff <base>...<branch>` and `git show <branch>:<path>` need no checkout. To run it, use a
     worktree (see `references/proof.md`). Do not switch the user's branch.
2. **Size it.** `git diff --stat <base>...HEAD`. Past about 1,500 changed lines or 40 files you cannot read everything
   with care. Skip lock files and generated output, except which dependencies they add. Read the tests and the public
   surface first, then the files with the most logic, and name what you did not read. After a reformat, `git diff -w`
   shows the real edits. Read the removed lines as closely as the added ones: a deleted check, `await` or `return` is
   the usual bug.
3. **Look five ways**, as in `references/lanes.md`: goal, code, security, tests, surroundings.
   - A change of about 200 changed lines or more, and you have a `task` tool: start the five `litpi-reviewer` helpers
     together if the tool allows it, one per look. Smaller, or no such tool: do the five looks yourself, one after
     another. Five helpers cost more than they find on thirty lines.
   - A helper knows nothing of this session. Give it the name of its look, the absolute path of `references/lanes.md`
     (it sits next to this file), what the user wanted (in words, not "see above"), and how to see the change: the
     diff command with the base filled in, or the path of a file with a long diff, saved in a temporary folder outside
     the project.
   - Merge the answers: one finding per cause, with the worst severity. Read the line behind each "must fix" yourself
     before you report it. Ask a helper that gave no result once; then do that look yourself.
4. **Prove each finding**: a command that shows it, or the exact input and the lines it passes through. Read
   `references/proof.md` for a claim about missing tests, a race, a path or a security hole, and for running the old
   code without touching the user's tree. Drop what you cannot prove, or list it as a question with the one fact that
   would settle it.
5. **Run the project's tests and use the changed thing once yourself** (the command, the page, the request), unless
   using it sends, deletes or pays for something outside the project: then say you did not. A failure that also
   happens on the base is `existing`: say so in one line, outside the findings.

When the user has fixed the findings and asks again: read only the fix, rerun the proof of each earlier finding, and
redo the looks whose premise moved. A changed test means look 4 again.

## A plan

Check that it has one goal, that each row ends in something that can be checked, that the order respects what depends
on what, that a push, release or deletion has its own row, that a new way to write or delete cannot destroy the user's
data unsaid, and that open questions are written down. Check that the files it names exist. Read `references/plans.md`
for the form of a row, the commit line, what LitPi refuses so that a row can never finish, and what makes a check
weak. Then answer: ready, or the smallest changes that make it ready.

## Report

Worst first. For each finding: `file:line`, what goes wrong and with which input, and the smallest fix.

- **Must fix**: a wrong result for a realistic input, lost or damaged data, a security hole, or the goal is not met.
- **Should fix**: will cause trouble soon, with the reason it is soon.
- The harm decides, not who knows of it. Lost data or a security hole that the author, the plan or the user already
  named is still a must fix: list it, marked `known`, until the code prevents it or the user said to leave it. The
  result is not a pass while it is open.
- **Small**: at most three. Taste, naming and "I would write it differently" never rise above this.

```
Must fix | src/cart.js:48 | unitPrice() divides by quantity: a cart with one item of quantity 0 gives NaN | return 0
```

Same cause in many places is one finding: the count and three examples. A thing that was already broken before the
change goes under `existing`, not in the list.

Then one line per look, all five, also in a review you did alone: `goal: pass`, `code: 2 findings`, `security: pass`,
`tests: not finished, <why>`, `surroundings: pass`.

End with one line: pass, fail, or not finished because of what was missing. "Pass" needs all five looks, and a look
that could not run is not a pass. With no findings, say so and name what you did not check. Do not fill the list with
matters of taste.
