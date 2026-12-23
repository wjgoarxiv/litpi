---
name: litpi-handoff
description: Write HANDOFF.md so that a new session can go on with the work. Use when the user types "lit handoff".
disable-model-invocation: true
---

# Handoff

Write `HANDOFF.md` in the project folder for a reader who has seen nothing of this session. Change no other file.

1. If the file exists, read it first. Keep what is still true, and drop what is done or wrong.
2. Check each fact before you write it: read the plan and run `git status`. Write "not checked" where you could not check.
3. Use these headings, in this order:

   ```
   # Handoff
   ## Goal
   ## Now
   ## Next
   ## Watch out
   ```

   - **Goal**: what the user wants, in one or two sentences, and the decisions they made.
   - **Now**: what is done and how it was checked, what is half done, and which changed files are not committed.
   - **Next**: the first step to take, then the ones after it, with exact paths and commands. LitPi shows up to 1500
     characters of this part when the work goes on, so put the most important step first.
   - **Watch out**: what failed and why, and what still needs the user's yes.
4. Never write a password, key or token into the file.
5. Tell the user in one or two sentences what the next step is.
