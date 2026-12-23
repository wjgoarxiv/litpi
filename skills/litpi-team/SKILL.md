---
name: litpi-team
description: Split a goal into separate parts, do each, and join them. Use when the user types "lit team".
disable-model-invocation: true
---

# Team

Split one goal into parts that do not need each other, and put the results together again.

**What this program has.** With a `task` tool, give the parts to helpers that work at the same time. Without one, do
the parts yourself, one after another, each with its own notes. Say which of the two you do, in the line where you
announce the split. Never say that helpers worked when you did it yourself. Do not start another `pi` or `omp`
through the shell as a helper: while a plan runs LitPi holds that, because it cannot follow what the other program
does.

A team costs more than one worker: every part has to be written down, checked and joined. Use it when the parts
really are independent, or when a part needs its own fresh head (a review of the whole, from a view that did not
build it).

## 1. Split

Two to five parts. Each part has its own files, its own result and its own check.

- Two parts that need the same file are one part, or they work in separate git worktrees and you merge afterwards.
  Folders overlap too: `src/api` and `src/api/auth` collide.
- Files that every part wants belong to none of them: the lock file, the package list, an index that re-exports, a
  changelog, a snapshot of test output, a generated file. The join (step 5) owns them. Tell each part to leave them
  alone and to say in its answer what it needs added there.
- Cut by what can be checked on its own, not by layers (front, back, tests): parts cut by layer cannot be checked
  until the others exist.
- A part that depends on another's result is a later step, not a parallel part.
- Only one real part: say so and do the work.
- Parts that only read (a review, a survey, finding where something is used) never collide, so they split freely. A
  part that only reads gets no permission to write, and its order says so; the host may leave that unenforced.

Say the split in one line per part and start. Ask only when the goal itself is unclear.

## 2. Write the order for each part

A helper knows nothing of this session. Write the order complete, with the facts you already gathered:

```
TASK: <one sentence with the goal behind it>
FACTS: <what you know already, with paths, and what you tried that failed>
MAY CHANGE: <files> and nothing else
RESULT: <the file or the answer, in which form>
CHECK: <the command that shows it is right, and what the output must look like>
STOP WHEN: <what you can observe when this part is finished>
NOT ALLOWED: commit, push, publish, install, print keys or the environment, change a file outside MAY CHANGE
ANSWER WITH: RESULT path, CHECK output, FILES TOUCHED, NOT DONE
```

Give each part its own scratch folder under the system temp folder, and put it in MAY CHANGE. A helper that changes
the same project needs a part that never touches another part's files, or its own git worktree under the temp folder
(`git worktree add <folder> -b <branch>`). Pass what the part needs, and leave out the rest of the conversation: a
helper that gets everything tends to carry on with your old task. Read `references/orders.md` before the first order:
it has a real split, two filled orders (one that writes, one that only reads) and the shapes of work where a team is
the wrong tool.

While a plan runs, the same limits hold for helpers: a step that LitPi parks waits for the user, whoever asked for
it. Start a helper without `isolated`; LitPi refuses a helper in its own copy of the project, because it cannot see
there.

## 3. Keep a list

A compaction can drop the split from your memory. Before you start any part, write one line per part in a file in your
scratch folder: its files, its state (sent, back, checked, joined) and where its result is. Update it as parts move,
and read it first after a compaction.

## 4. Wait for results, not for messages

Do your own part, or wait for the helpers' answers to come back. A helper's "done" with no RESULT is not a result. Send
that part out once more, with the missing thing named in the order. If it again comes back without one, take that part
yourself and say so in the report.

## 5. Join

Read what came back; a summary is not the work. Then:

1. `git status --short`: files nobody was meant to touch, and files outside a part's MAY CHANGE. A part that crossed
   its line gets one short, narrow follow-up, and the repair stays with the part.
2. Take the parts in the order they depend on each other. After each, run that part's CHECK yourself. A part that
   worked in a git worktree made no commit (its order forbids that), so copy the files it names in FILES TOUCHED. A
   `git -C <worktree> diff` applied here with `git apply` also works, but it misses new files.
3. Put the shared files in order (see step 1) and run the check for the whole.
4. Use the whole once the way a user would. Only then is it done.
5. A conflict in meaning (two parts chose different names or formats) goes to the user as a question with your pick.

## 6. Report once

What is done, what is not, what the user must decide. Leave out who did what. Remove the worktrees and scratch
folders you made, and say that you did.
