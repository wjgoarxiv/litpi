---
name: litpi-recap
description: Say what is done, what is open and the one next step. `lit now`, or "what do I do now?", is the short form.
disable-model-invocation: true
---

# Recap

The user was away and wants to know where things stand. For `lit now`, `lit 지금` or `lit 현황`, and for a plain question
such as "현재 상황은?", stop here and follow `references/now.md` instead: it answers about this session. The user's plain
`lit recap` shows the plans and the note without a model, and lists the steps that wait for them. Use this skill when
the user asks in their own words (`lit adhd`, `lit 어디까지`, "where was I"). When no row of a plan can go on, `lit recap`
names only the first waiting one; you name them all. Only read; change nothing, and run no tests: that costs time and
can write files. If the user wants a fresh test result, make that the next step.

## Read, in this order

1. **The plans.** Every file in `plans/` that has a row `- [ ]` at the left edge, outside a code block. Count the
   ticked and the unticked rows. A row with an indented `BLOCKED:` line waits for the user; one with `IMPOSSIBLE:`
   is given up and counts as closed. Note the date each plan file last changed
   (`git log -1 --format=%cd --date=short -- plans/<name>.md`; a plan git does not track has only the file's own
   date).
2. **Git.** `git status --short`, `git log --oneline -10` with dates (`--format="%h %ad %s" --date=short`), and
   `git worktree list`: the work may sit in another worktree, so look there too.
3. **`HANDOFF.md`**, its `## Next` part first. Compare its date with the last commits. When the note is older than a
   commit, the commits and the plan are right and the note is history.

## What is done

Done means someone can look at it: a ticked row, a commit in the log, a file you found. A note that says "tests pass"
is a claim from its date: say "the note of 12-21 says". A row ticked by an earlier session is done by the plan's
account; say so when the date matters. Do not call something done because the note says it will be, and do not
reckon how far a thing is ("about half") when there is no count.

## The one next step

Take the first that applies, and offer only that one:

1. A row with `BLOCKED: waits for approval of step N`: the step is the user's to answer with `lit approve`,
   `lit approve x` or `lit deny`, and a plain `lit recap` lists the steps. Another `BLOCKED:` row holds a question
   for the user: that question is the next step.
2. One open plan: `lit start work plans/<name>.md`. A plain `lit recap` shows whether its run is active or paused, and
   `lit resume` goes on with a paused one. With several open plans, name each with its count and its date, the newest
   first, and ask which.
3. Changes that are not committed: look at them (`git diff --stat`) and decide.
4. The first step under `## Next` of the note that the newer work has not already done.
5. Nothing: say "nothing is open".

You never offer to push, release or delete yourself. Such a step is listed under "Waits for you" as a question, and
the user's answer is the next step.

## Answer

At most eight short lines, in the user's language:

- **Done**: the last two or three finished things.
- **Open**: each plan with its count of finished rows, and changes that are not committed. A plan untouched for
  seven days or more gets "not touched since <date>: go on or close it?".
- **Waits for you**: questions and steps that need the user's yes.
- **Next**: one step, with the exact words to type or the file to open.

Write "not known" where the files do not say, and name what you could not read (no plan folder, no git).
`references/example.md` shows the form, in Korean and in English.

Do not start the next step. Wait for the user.
