---
name: litpi-plan
description: Write a plan file before any code. Use when the user types lit plan, or asks for a plan first.
disable-model-invocation: true
---

# Plan

Write one file, `plans/<short-name>.md`, and change nothing else.

1. Read what the task touches. Look facts up; ask the user only about a choice that is theirs.
2. Write the file in this shape:

   ```
   # <what will be true when this is done>

   - [ ] 1. <one step>
     Output: <the file or behaviour it leaves behind>
     Check: <a command or an observation that passes or fails>
   - [ ] 2. <the next step>
     Output: ...
     Check: ...
   ```

   Rows start at the left edge, and the lines under a row are indented. Put rows in the order they can be done. Cover
   the whole request; do not add work nobody asked for. A push, a release or a deletion gets its own row.
   When rows commit, add one line for each repository, `Run charter: commit on <branch> in <folder>`, and say so in step 4:
   starting the plan then allows those commits. Without the line, every commit waits for the user.
3. Read the file back once and fix what a newcomer could not follow.
4. Tell the user what the plan does in a few lines, and that `lit start work plans/<short-name>.md` starts it.

Do not start the work yourself.
