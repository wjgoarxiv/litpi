---
name: litpi-crucible
description: Find how a plan or idea will fail before it does. Use when the user types "lit crucible".
disable-model-invocation: true
---

# Crucible

Try to break a plan while that is still cheap. Change nothing; the user decides what to do with the result. Say in
your first line which job you do.

## Which job

A plan path in the prompt decides it. With several open plans in `plans/` and no path, ask which one and stop.

- **No plan, only a brief or an idea.** Make a packet for `lit plan`: read `references/packet.md`.
- **A plan with no ticked row.** The premortem below.
- **A plan with ticked rows, or a run in progress.** A mid-run check: read `references/midrun.md` and follow it
  instead of this page.

## Premortem

Assume the plan was carried out exactly as written, and it failed. Say why.

1. **Read the whole plan, then what it rests on.** Say its goal in one sentence; if you cannot, that is the first
   finding. A row that names a file, a command, a flag, a function or an account is a claim: check that it exists and
   does what the row says (read it, or `--help`). List each other assumption, said or unsaid, and mark it checked,
   likely or only hoped. Check what you can now.
2. **Look where failures hide.**
   - A fact in the plan that the project contradicts.
   - An order that cannot work: a row uses what a later row makes.
   - A check that passes while the goal is missed, or that cannot fail (`../litpi-loop/SKILL.md`, step 3).
   - A step with no way back (delete, migrate, overwrite, publish) and no copy or dry run before it.
   - Something the goal needs that no row does, or a row that does more than the goal asks.
3. **Walk the rows as LitPi would run them.** Each place where it must wait for a person is a finding, because a run
   that stops there is a run nobody planned for:
   - It refuses a version edit, a secret, and writes into `.pi/`, `.omp/` and `.git/`. A row for one can never be
     ticked.
   - It holds a push, tag, publish, deploy or release for the user, and every later row that needs its result cannot
     run.
   - It holds a commit when no `Run charter: commit on <branch> in <folder>` line names that repository and branch,
     and a charter on `main` lands commits on the user's main branch. LitPi reads the charter when the plan starts.
   - It overlooks a row that is indented or sits in a code block, and it holds a command it cannot read (`$(...)`,
     a variable as the program). `lit skip-row N` cannot find a row without a number.
   - The run and its guard end at the first stop after every row is closed, so the whole check must be the last row
     that does work. Only rows that wait for the user, such as a push, may follow it.
4. **Look back from the future.** It is three months later and it failed. Tell the stories, and let each name the
   row, file or command it starts from, or drop it. Cover: the wrong problem, something outside that changed, the
   last part that took longer than all the others, people who did not use it, a step that could not be undone. Two
   stories with a real source beat five guesses; invent no risk to reach five.
5. **Take the other sides** when they matter: the person who keeps it running, the attacker, the user with an odd
   setup, the one who pays. With a `task` tool, give each side to its own helper that sees the plan and the facts
   and nothing of the other sides.
6. **Weigh.** For each cause: how likely, how bad, how late one would notice. Keep at most five, worst first. Give
   each a way out: the exact plan lines to change, a cheap test to run first, a sign to watch for with the point to
   stop, or "accept it" with the reason.

## Answer

At most 25 lines, in the user's language; keep `go`, `go with these changes` and `stop` as words, and leave out a
part with nothing in it:

```
lit crucible, premortem, plans/<name>.md
Likely to fail because
1. <the cause, with what you saw and where> (row N). Check: <one small command or look that settles it>
The run would wait for you at
- row N: <what it needs>
Stop if you see
- <a sign during the run that the plan is wrong>
Strong, leave as it is: <what is good in the plan>
Verdict: go | go with these changes | stop. <the one thing that would change your mind>
```

If no cause survives, write "Nothing serious found" and say in one line what you checked. Offer the plan lines you
would change, and edit the plan when the user says so. Be concrete: "there may be performance issues" is no finding,
and "the list loads all 40,000 rows, `list.ts:31`" is one. `references/example.md` is a finished premortem.
