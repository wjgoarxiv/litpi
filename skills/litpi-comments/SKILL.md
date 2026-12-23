---
name: litpi-comments
description: Remove comments that say nothing and keep the useful ones. Use when the user types "lit comments".
disable-model-invocation: true
---

# Comments

Go through the comments in the named files, or in the lines changed on this branch. Change comments only, never code.

**Remove** a comment that
- says what the next line says (`// add one to the counter`)
- tells how the work went ("now uses the new parser", "fixed the bug", "as requested")
- marks a section that a function name already names
- holds old code; git keeps it
- is wrong now. When you cannot tell what is right, report it.

**Keep** a comment that
- says why: a limit, an odd order, a bug in another program, a rule with its source
- warns about something that looks like a mistake and is not
- explains a public function to people who cannot see inside
- a tool reads: licence, linter, type checker, build, test and doc markers
- is a `TODO` with a reason or a ticket. List the ones without.

**Rewrite** one that has a reason hidden in it: keep the reason, in one plain sentence, in the language and style of the
file.

If the code needs a comment to be understood, say which name or shape would make it clear; do not change it here.

Afterwards run the tests and the linter, because some comments are read by tools, and check that the diff touches only
comments. Report the number removed, kept and rewritten, and the ones you could not decide.
