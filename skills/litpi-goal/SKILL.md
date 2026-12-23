---
name: litpi-goal
description: Set a finish line with checks and keep the proof beside it. Use when the user types "lit goal".
disable-model-invocation: true
---

# Goal

Write down when the work is finished, so that nobody has to feel it. A goal says what is true at the end; a plan says
what to do. LitPi has no goal ledger: the file is the record, and you are the one who checks it. Nothing sends you
back to a goal on its own, except `lit start work` on the goal file, which then keeps you going row by row.

## New goal: `lit goal <what>`

1. Say the result in one sentence: what is true afterwards that is not true now. One outcome. If there are two,
   write two goals.
2. Write one to six rows. Each row is a state, not a step: "the export opens in a spreadsheet with the right
   letters", where "fix the export" is a step. A row that begins with a verb for doing is a step; turn it into what
   holds when the step is done. Each row gets a `Check:` with a command or an observation that has a yes-or-no
   answer, and the number that decides it ("`npm test` exits 0", "the page opens in under 2 seconds, median of five
   runs"). `references/criteria.md` has pairs of vague wishes and the checks that replace them, and how to set a
   number.
3. Add a row for what must stay as it is (the existing tests, the size, the speed), with `Guard:` at the start of its
   title.
4. Run each check now. A check that fails is a good row. One that passes already proves nothing about the work:
   sharpen it, or keep it only as a guard.
5. Settle every question that only the user can answer, now, or make it a row of its own with an indented
   `BLOCKED: <the question>` line. A goal is never reached while such a row is open.
6. Show the user the sentence and the rows, and change them until the user agrees.
7. Save `plans/goal-<short-name>.md`:

   ```
   # <the sentence>

   - [ ] 1. <what is true>
     Check: `<command or observation>`
   - [ ] 2. Guard: <what must stay as it is>
     Check: `<command>`
   ```

The rows have the form of a plan, so `lit start work plans/goal-<short-name>.md` can work towards it, `lit recap`
counts them, and the numbers are the ones `lit skip-row` uses. A goal file with open rows is an open plan: while
another plan has open rows too, `lit start work` without a path starts nothing, so tell the user to give the path.
Do not begin the work in this turn. Say where the file is and how to start it.

## On the way

- Tick a row only after you ran its check and read the result. Write under it
  `  Proof: <date>, <what you saw>, at <commit>` with the short commit from `git rev-parse --short HEAD`, and the
  words "plus uncommitted changes" when files are changed and not committed. A tick with no proof line is a claim.
- A proof stays current while nothing it depends on has changed. After more work, run the cheap checks again, and any
  check whose inputs changed (`git diff --stat <commit> -- <paths>` shows that). Take the tick away when a check
  fails now, and write why under the row.
- Keep each check as it is while you work towards it. If a check turns out to be wrong, say why, show what you would
  write instead, and let the user decide. Add `  Changed: <date>, <why>` under a row the user let you change.
- When the work shows that the goal itself is wrong or too big, stop and tell the user. The sentence is the user's to
  rewrite, and one outcome has one goal file.
- The same row failing three times for the same cause, or five rounds of work without every row proven: stop, say
  what you tried, and ask.

## `lit goal` alone

Read the goal files in `plans/`, run the checks that are cheap, and report each row as proven, open, or not checked,
and for the last two why. A row is proven only with fresh proof. The goal is reached when every row is proven, no row
waits for the user, and the guard rows hold; then say so and name what the checks do not cover. With a row that waits
for the user or a check you could not run, the goal is not reached: say that first.

`references/criteria.md` shows the form of the report. Write it in the user's language.
