# Reviewing a plan

A plan is good when someone who has not seen the conversation could run it and know, at each row, whether it worked.
You read it; you do not run it and you do not tick anything. Edit the file only when the user asked you to.

## The form LitPi reads

```
# <what will be true when this is done>

- [ ] 1. <one step>
  Output: <the file or behaviour it leaves behind>
  Check: <a command or an observation that passes or fails>
```

- A row starts at the left edge with `- [ ] N.`, outside a code block. Everything under it is indented. A row that
  is indented or written with `*` does not exist for LitPi. A row without a number runs, but `lit skip-row N` cannot
  find it. A line at the left edge that is not a row ends the row above it, so a `BLOCKED:` or `IMPOSSIBLE:` line
  written below such a line is not seen as part of that row.
- When rows commit, the plan has one `Run charter: commit on <branch> in <folder>` line per repository, at the left
  edge. Without it every commit waits for the user. A commit row with no such line is a finding. So is a charter line
  for the main branch that the user did not mean to allow. LitPi reads the file for these lines once, when the user
  starts the plan. One that is indented, quoted or inside a code block grants nothing.
- A push, a release, a tag or a deletion has its own row. Those wait for the user's own yes, so a plan that needs one
  in the middle should say which later rows depend on it.

## What to check, in this order

1. **The goal**: the first line says what will be true, in a way you can test. "Improve the importer" is a wish.
2. **Each check can fail.** "Verify it works" cannot. A command with an exit code, a file with a field, a page with
   a text can. Ask: what would the check print if the step had done nothing? If it would still pass, the check is
   too weak (a grep for a word the old code also has, a test that passes before the step, a type check for a
   behaviour).
3. **Each row is one step.** Two verbs, or more than about five files, or a Check that needs three commands: split
   it. A row that hides a design decision ("choose the best approach") is a question that has to be answered before
   the plan starts.
4. **The order**: a row that needs the output of a later row, a test written after the code it tests, a migration
   before the code that reads it.
5. **The files and commands it names exist**: `git ls-files <path>`, `command -v <tool>`, the script in the project's
   settings. A plan that names a missing test script fails at row 3.
6. **Nothing extra**: a row that nobody asked for, or work that the request does not need.
7. **A row that can never finish.** LitPi refuses these outright, and nobody can approve them: a change of a version
   number, a secret such as `.env`, and the folders `.pi/`, `.omp/` and `.git/`. A row that needs one has to say what
   it leaves for the user. A Check written with `$(...)`, or a variable as the program or the folder, is held for the
   user because LitPi cannot read it.
8. **What cannot happen here**: an account, a device, a key the machine does not have. Such a row should say what it
   leaves for the user instead of pretending to check it.
9. **The end**: does the last Check show the goal from line 1, over the whole suite and the real surface? The run
   and its guard end at the first stop after every row is closed. Only rows that wait for the user may follow it.

## Did the run follow its plan?

For work that was done from a plan, read the ticked rows against the diff and the log:

- The `Output:` of each ticked row is there, and its `Check:` passes when you run it now (if it is safe to run). A
  tick with neither is a finding.
- The author's report names every `BLOCKED:` and `IMPOSSIBLE:` row. One that is missing there is a finding.
- No `Changed:` line and no edited `Check:` (`git log -p -- plans/<name>.md`) made a check weaker.
- Each commit sits on a branch the charter names, and holds only files that its row speaks of.

## An example, filled in

Weak:

```
- [ ] 3. Fix the date bug and add tests
  Output: working dates
  Check: tests pass
```

Better:

```
- [ ] 3. Make parseDate reject 2024-02-30 as an error, not read it as March 1
  Output: src/date.js rejects impossible dates; test/date.test.js has the case
  Check: node --test test/date.test.js passes, and fails when the new check in src/date.js is removed
```

The first row has two steps, an output nobody can look at, and a check that an empty test suite would also pass. The
second names the behaviour and the files, and its check can fail.

## The answer

`ready`, or `change these`: the findings worst first, each with the row number and the smallest text that fixes it.
Leave rows that are fine as they are. If a choice belongs to the user (what to do about a push in the middle), ask it
as a question.
