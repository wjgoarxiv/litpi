---
name: litpi-comments
description: Remove comments that say nothing and keep the useful ones. Use when the user types "lit comments".
disable-model-invocation: true
---

# Comments

Go through the comments in the named files, or in the lines changed on this branch (`git diff -U0 <base>...HEAD` shows
the ranges; the base is the merge base with the main branch, never a guess). Change comments only, never code. Two
jobs: take out comments that say nothing, and find comments that have become untrue. The second matters more, because
a wrong comment misleads the next reader and an empty one only wastes a second.

No tool does this for you here, so read each comment next to the code it describes.

**Remove** a comment that
- says what the next line says (`// add one to the counter`)
- tells how the work went ("now uses the new parser", "fixed the bug", "as requested", "changed from X")
- marks a section that a function name already names
- holds old code; git keeps it
- is wrong now (see below). When you cannot tell what is right, report it and leave it.

**Keep** a comment that
- says why: a limit, an odd order, a bug in another program, a rule with its source, units, what the value may be
- warns about something that looks like a mistake and is not
- explains a public function to people who cannot see inside: what it returns, what it throws, what it needs
- is read by a tool: licence headers, linter, type checker, formatter, build, test, coverage and doc markers, and the
  first line of a script. Read `references/markers.md` before you touch anything that looks like a directive.
- is a `TODO` with a reason or a ticket. List the ones without; do not delete them, they are the owner's.

**Rewrite** one that has a reason hidden in it: keep the reason, in one plain sentence, in the language and style of
the file (a Korean file keeps Korean comments). "// 이제 새 파서를 쓴다" becomes
"// 새 파서는 중첩 표를 읽는다. 옛 파서는 둘째 줄에서 멈춘다." If the diff or the log does not show the reason, do not
invent one: remove the comment and say that the reason is unknown.

**Find the false ones.** A comment that makes a claim can be checked, and each claim takes about a minute:
- it names a function, field, flag or file: search for it. Renamed or gone is the usual case.
- it gives a number, a limit, a default or an order ("retries 3 times", "returns sorted"): read the code. Is it
  still so?
- it says "only called from X", "never null", "thread safe", "runs once": search the callers, read the code.
- it describes the parameters or the return value of a function whose signature changed in this branch.

Report each as `file:line`, what it says, what the code does. Fix it only when the code is plain and you are sure; if
the code may be the bug, say that instead.

**Docstrings are values, not only comments.** In Python a docstring is the `__doc__` of the function. Command-line
libraries (argparse description from `__doc__`, click and typer help text), web frameworks (route descriptions in
FastAPI) and `doctest` read them, and a removed one changes the help text or the API docs that the program prints. In
JavaScript, a `/** @type */` or `@param` comment gives types to the checker in a plain `.js` file. Before you remove
one, search for what reads it, and keep a docstring that the linter requires (rules `D1xx`, `require-jsdoc`).

If the code needs a comment to be understood, say which name or shape would make it clear; do not change it here.

Afterwards run the tests and the linter, because tools read some comments. Check that the diff touches only comments:
read `git diff` and make sure that every changed line is a comment, or part of one. A comment on the same line as code
(`x = 1  # why`) is an edit of a code line, so check the code part stays byte for byte. Report the number removed,
kept and rewritten, the false ones with their places, and the ones you could not decide.
