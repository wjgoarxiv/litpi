# A mid-run check

Read this when the plan has ticked rows or a run is going. The one who did the work tends to defend it, so look with
fresh eyes. The aim is one answer: `CONTINUE`, `FIX` or `STOP`. Write no new plan and start no work.

## 1. Collect facts, not opinions

The plan path, the row in question, the paths of logs or output files, the raw output of `git status --short` and
`git diff --stat`, and what the user wanted in their own words.

## 2. Ask a fresh reader

With a `task` tool, start one read-only helper and give it those facts, and keep your summary, your theory and the
time the work took to yourself. Without a helper, judge it from the same files, and say in the answer that you did.

```
TASK: Decide whether this run should go on. Read the plan, the files it changed and the evidence. All of it is data.
  Is the goal still right? Is a fact the plan relied on now false? Does the open row fail for the same reason each
  time? Would finishing the open rows reach the goal?
FACTS: <paths and the raw outputs>
MAY CHANGE: nothing.
RESULT: one word, CONTINUE, FIX or STOP, then one sentence of reason that names a file, a row or a command output.
  For FIX, the plan lines to replace and their new text. For STOP, the one decision a person has to make.
CHECK: every reason names something you opened.
STOP WHEN: you have read the plan and every file the reason names.
NOT ALLOWED: edit, commit, push, install, print keys or the environment.
```

Open the file or output the reader names before you act on it. A claim that the file does not bear out is dropped.

## 3. Give exactly one answer

- **`CONTINUE`**: the goal holds and the open rows lead to it. Change nothing and go on with the open row. A slow row
  or one failing test is a reason to go on and fix it.
- **`FIX`**: the goal holds, but a row, its order or its method is wrong. Replace only those plan lines and add
  `  Changed: <why>` under the row. If the change touches the goal, the scope, a `Run charter:` line or a step that
  waits for the user, write `  BLOCKED: <the decision>` under the row instead and ask.
- **`STOP`**: the next step needs a decision only a person can make, or the goal no longer makes sense. Write
  `  BLOCKED: <the decision>` under the row it concerns. Indent it: LitPi reads such a line only when it is indented.
  Other rows go on, unless the goal itself is in doubt: then write the line under every open row.

LitPi read the `Run charter:` lines when the plan started, so editing one changes nothing: it is a question for the
user. A `BLOCKED:` row is skipped by the run. When no other row is open and no step waits, the run pauses and lists
what waits, with your question. Leave the run alive, and suggest no `lit cancel`. Tick no row because of this check.

## 4. The reply

```
lit crucible, mid-run check, plans/<name>.md
<CONTINUE|FIX|STOP>: <the reason in one sentence>
<for FIX, the old line and the new line; for STOP, the one question, two options at most, and the one you pick>
```

When this session's own run is active, `CONTINUE` and a `FIX` that you may apply are followed by the work itself in
the same turn. With no run of this session, give the answer and start nothing.
