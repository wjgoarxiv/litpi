---
name: litpi-handoff
description: Write HANDOFF.md so that a new session can go on with the work. Use when the user types "lit handoff".
disable-model-invocation: true
---

# Handoff

Write `HANDOFF.md` in the project folder for a reader who has seen nothing of this session and starts with an empty
head. It is a restart packet, not a report: the reader needs where things stand and what to do, and can do without
the story. Change no other file.

## What LitPi does with it

- LitPi reads the `## Next` part: the lines after that heading, up to the next line that begins with `## `. Keep the
  heading exactly `## Next`, and use `###` or bullets inside it.
- The first 1500 characters of it are shown to the next session, as data, with the date of the file. A plan that
  disagrees with it wins. Put the most important step first; the rest may be cut.
- LitPi uses the file only when it is an ordinary file (a link is ignored), 256 KB or smaller, and UTF-8.
- A new session is told that the file exists and reads it when the user wants to go on with that work. A file
  without a `## Next` part is left alone.

## Write it

1. **Read what is there.** If `HANDOFF.md` exists, decide what it is:
   - the same work, still going: keep what is still true;
   - the same work, with a state that has moved on (look at `git log` and the plan): keep only what the next reader
     would miss, and check each fact again;
   - other work, or finished work: replace it;
   - a note of another kind (the project's own format): move what is still true into the headings below, and tell
     the user what you left out. A fact that is true and recorded nowhere else has to survive.

   Write one fresh note. Do not append it to the old text, and do not make a "Previous" section. Mark an item that
   you carried over as `[PRIOR]`.
2. **Check each fact before you write it.** Read the plan and count its rows, run `git status --short` and
   `git log --oneline -5`. Where you could not check, write `[UNVERIFIED]`; where nobody knows, write `[UNKNOWN]`.
   A note with five marked gaps is usable. A single made-up fact spoils it.
3. **Use these headings, in this order:**

   ```
   # Handoff
   ## Goal
   ## Now
   ## Next
   ## Watch out
   ```

   - **Goal**: what the user wants, in one or two sentences, and the decisions they made, each with its reason, so
     that a new session keeps them.
   - **Now**: what is done, with the file, the commit or the command that shows it; what is half done; which changed
     files are not committed. A fact with nothing to look at is `[UNVERIFIED]`.
   - **Next**: numbered. The first step is one the reader can take at once: an exact command or file, and what the
     result must look like. Put a command first that confirms the note is still true (`git status --short` shows
     these two files). Then the steps after it, in order.
   - **Watch out**: each dead end, with what was tried and why it failed, so that nobody tries it again; open
     problems with the error text; steps that wait for the user, with the command and the folder, and the fact that
     you do not know whether the user answered. Keep every password, key, token, cookie and private URL out of the
     file.
4. **Read it back as the reader.** Can they say where things stand, what was done, what failed, what comes first, how
   to check, and what is unknown? If one answer is missing, add it. Cut what the reader can find by looking at the
   code.
5. Tell the user in one or two sentences what the first next step is. Say so if `git check-ignore -q HANDOFF.md`
   exits with 1, which means git does not ignore the file and a commit could carry its local detail. Leave
   `.gitignore` as it is unless the user asks.

While a plan runs, the rows that are ticked and the rows that wait are in the plan, so leave them there. Name the
plan, count its rows, and write only what the plan lacks: the reasons, the dead ends and the order you would go in.

`references/example.md` is a finished note with a dead end, a held step and an unchecked claim. Read it before the
first note, or when you are unsure how much to put in a section.
