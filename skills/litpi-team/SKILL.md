---
name: litpi-team
description: Split a goal into separate parts, do each, and join them. Use when the user types "lit team".
disable-model-invocation: true
---

# Team

Split one goal into parts that do not need each other, and put the results together again.

**What this program has.** With a `task` tool, give the parts to helpers that work at the same time. Without one, do the
parts yourself, one after another, each with its own notes. Say which of the two you do. Never say that helpers worked
when you did it yourself.

1. **Split.** Two to five parts. Each has its own files, its own result and its own check. Two parts that need the same file
   are one part. If there is only one real part, say so and just do the work.
2. **Say the split** to the user in one line per part, and start. Ask only when the goal itself is unclear.
3. **Write the order for each part**, complete, because a helper knows nothing of this session:

   ```
   TASK: <one sentence with the goal behind it>
   FACTS: <what you know already, with paths>
   MAY CHANGE: <files> and nothing else
   RESULT: <the file or the answer, in which form>
   CHECK: <the command that shows it is right>
   NOT ALLOWED: commit, push, publish, install, print keys or the environment
   ```

   Give each part its own temporary folder. Helpers that change the same project need parts that never touch the same file,
   or their own git worktree.
4. **Wait for results,** not for messages. When a helper gives no result, ask it once, then do that part yourself and say so.
5. **Join.** Read what came back; do not trust a summary. Look at `git status` for files nobody was meant to touch. Run each
   check yourself, then the check for the whole.
6. **Report once**: what is done, what is not, and what the user must decide. Leave out who did what.

While a plan runs, the same limits hold for helpers: a parked step waits for the user, whoever asked for it.
