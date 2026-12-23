---
name: litpi-recap
description: After a break, say what is done, what is open and the one next step.
disable-model-invocation: true
---

# Recap

The user was away and wants to know where things stand. `lit recap` shows the plans and the note without a model. Use
this skill when the user asks in their own words. Only read; change nothing.

1. Read `HANDOFF.md`, the open plans in `plans/`, `git status`, and `git log --oneline -10`. Compare the times: when the
   note is older than the last commits, the commits are right.
2. Answer in at most eight short lines, in the user's language:
   - **Done**: the last two or three finished things.
   - **Open**: the plan with its count of finished rows, and changes that are not committed.
   - **Waits for you**: questions and steps that need the user's yes.
   - **Next**: one step, with the exact words to type or the file to open.
3. Write "not known" where the files do not say it. Do not guess how far something is, and do not call a thing done
   because a note says it will be.

Do not start the next step. Wait for the user.
