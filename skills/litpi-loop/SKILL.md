---
name: litpi-loop
description: Build or fix something in small proven steps. Use when the user types "lit" and a task.
disable-model-invocation: true
---

# Loop

Finish the task and show that it works. "Done" means you saw it work, not that the code looks right.

1. **Say what done means.** Read the files the task touches. Then write one to five checks, each with a yes-or-no result:
   the normal case, one edge case, and what must not break. Do not add work the user did not ask for. If you cannot write
   the checks because the request is too vague, ask one question, or use `../litpi-interview/SKILL.md`.
2. **Look before you change.** Run `git status`. Changes that were there before you came belong to the user: do not
   revert, format, stage or stash them.
3. **For each check, in order:**
   - Make it fail first: a small test, or the command that shows the problem. A check that passes before your change
     proves nothing, so fix the check.
   - Make the smallest change that passes it. Look for something that exists first: code in this project, the standard
     library, a dependency that is already installed.
   - Run the check again and read its output.
4. **Try the real thing.** Tests are not enough for something a person uses: run the program, call the address, open the
   page (`../litpi-browser/SKILL.md`) or open the file that was made. Read `references/proof.md` for what counts.
5. **Run the project's whole test command once** at the end, and stop every server or program you started.

If the same check fails three times, stop guessing and use `../litpi-debug/SKILL.md`.

Never commit, push, publish or tag unless the user asked for it in this session.

Finish with what works now, what you could not check, and what the user has to do. Report a failure first.
