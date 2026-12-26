---
name: litpi-plan
description: Write a plan file before any code. Use when the user types lit plan, or asks for a plan first.
disable-model-invocation: true
---

# Plan

Write one file, `plans/<short-name>.md`, and change nothing else. Someone with an empty head will carry it out row
by row, and LitPi will hold the steps that reach outside the project for the user. Write for that reader.

## 1. Find out before you write

Read what the task touches: the files, the project's test command, `git status --short`, the last few commits. Look
facts up. Ask only about a choice that is the user's: a name, a trade-off, a thing only they know. At most three
questions, each with the answer you would pick, for example
`Keep the old endpoint? Default: yes, nothing calls the new one yet.` Wait for the answers before you write.

If you cannot say what is true when the work is finished, the request is too vague: use
`../litpi-interview/SKILL.md`.

Every fact you could not find out becomes a question for the user, or a first row that finds it out and says what to
do for each answer. Leave none inside a row such as "handle the edge cases".

## 2. The file

```
# <what will be true when this is done>

Not in this plan: <what you will not touch, and files that were already changed by someone else>
Run charter: commit on <branch> in <folder>

- [ ] 1. <one step>
  Output: <the file or behaviour it leaves behind>
  Check: <a command or an observation that passes or fails>
```

What LitPi reads, and so what you must get right:

- A row is `- [ ] N. Title` at the left edge, outside a code block. An indented row, `* [ ]` or a row inside a
  code block does not exist for LitPi, and the run would see fewer rows than you wrote. Number the rows from 1, each
  once: a row without a number runs, but `lit skip-row 3` finds a row only by its number.
- The lines under a row are indented. LitPi reads only an indented `BLOCKED:` or `IMPOSSIBLE:` line there. `Output:`,
  `Check:` and notes are for the person who does the row.
- A line at the left edge that is not a row ends the row above it. Put notes before the first row or after the last.
- `Run charter:` is for rows that commit: one line per repository, at the left edge. The branch is the one the run
  works on, never `main` unless the user asked. The folder is relative to the project or absolute. LitPi reads the
  file for these lines once, when the user starts the plan: a line added during the run changes nothing, and one
  inside a code block does not count. Without it, every commit waits for the user. A push, tag or release is never
  allowed by it.

## 3. The rows

- One row is one step that can be checked on its own and leaves the project working. Code and its test are one row.
  When the check needs "and" between two different things, split the row. Two rows that always change together are
  one.
- For each new way to write, replace or delete something, ask what of the user's it can destroy, and settle it in the
  plan: the program's own data file named as the target (also by another path or a link), a file that is already there,
  a write that stops halfway. The row says what happens then, and its check tries it. A force option allows replacing
  an ordinary file, never the program's own data. When losing data is the purpose, say in the row and in the closing
  message what is lost and whether it can be undone. A backup copy, a question or an option that nobody asked for is
  the user's choice: offer it in the closing message, do not plan it.
- Order by what depends on what. Put each step that reaches outside the project (push, release, publish, deploy, tag,
  a message to someone) in its own row, after the whole check. LitPi holds such a step for the user, and a later row
  that needs its result cannot run. A commit is not such a step: give it a row before the whole check, so that the
  check runs on what was committed.
- A new version number is a row of its own that names its command, for a `package.json`
  `npm version <version> --no-git-tag-version`. LitPi refuses the edit of the file, but holds this command until the
  user approves it. Rows that need the number (its commit, the tag, the publish) come after it and say so.
- Write no row for what LitPi refuses outright: a `.env` or other secret, the folders `.pi/`, `.omp/` and `.git/`. A
  plan with such a row can never finish. Name it under `Not in this plan:` and in your
  closing message to the user.
- Write each `Check:` so that it can fail: a command with its exit code or output, or one thing to look at. "It
  works" and "tests pass" without a command are not checks. `../litpi-loop/SKILL.md` (step 3 and 4) says what counts.
  For a bug, the check is the reproduction, and the row begins by seeing it fail.
- Write commands that LitPi can read: literal paths, no `$(...)`, no variable as a program or a folder. It holds what
  it cannot read.
- The whole check is the last row that does work: the project's full test command, and the real thing used once. The
  run and its guard end at the first stop after every row is closed. Only rows that wait for the user may follow it.
- Cover the whole request and nothing else. If it will not fit one run, write the second plan too, or say what would
  have to give and let the user choose. Leave no item for "phase 2" on your own.

Read `references/example.md` for a filled plan and the rows that go wrong most: a migration, a commit, a step only
the user can take.

## 4. Read it back as the one who does it

Read the file as someone who has only this file. Where would they guess? Look for a name that is not defined, a path
that does not exist and is not made by an earlier row (check it), and a check you have not tried. Run each check that
only reads, now. A check for something the plan has yet to make must fail today; one that passes proves nothing, so
sharpen it. A check that pins today's behaviour is meant to pass. Then count: `grep -c "^- \[ \]" plans/<short-name>.md`
is the number of rows you meant (grep also counts a row inside a code block, which LitPi does not).

## 5. Tell the user

A few lines: what the plan does, which rows wait for the user, whether commits are allowed, and that
`yes` starts it (later: `lit start work plans/<short-name>.md`). End with that, and not with another question: LitPi
takes the next `yes` as the start. With eight or more rows, or a push, deletion or migration among
them, offer `lit crucible plans/<short-name>.md` first. Another plan with open rows in `plans/` means the user must
give the path when starting.

Write the plan in the user's language; keep `Output:`, `Check:`, `BLOCKED:` and `IMPOSSIBLE:` as they are.
Do not start the work yourself.
