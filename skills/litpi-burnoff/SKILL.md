---
name: litpi-burnoff
description: Cut bloated, padded code while the tests stay green. Use when the user types "lit burnoff".
disable-model-invocation: true
---

# Burnoff

Remove code that does no work. The behaviour stays the same, and so do the names that others use.

**Scope.**
- `lit burnoff <file>` or `lit burnoff-file <file>`: that one file, all of it. Several files named: one at a time,
  each with its own test run.
- `lit burnoff` alone: the files changed on this branch (`git diff --name-only <base>...HEAD`, plus `git status
  --short` for what is not committed). The base is the merge base with the main branch, never a guess. In those files,
  clean what the branch wrote first: `git diff -U0 <base>...HEAD` shows the changed ranges. Padding in older parts of
  those files is reported, and cleaned only when the user says so.
- Never the whole project unless the user says so. Skip generated files, vendored code, lock files, snapshots and
  minified files.

1. **Lock the behaviour.** Run the tests, the type checker and the linter, and write down the result. If they fail
   already, stop and say so. If the code has no test, write a short one for what it does now, and see it pass. If a
   test cannot be written here (it needs a device or a live service), do only the safe kinds: comments that repeat
   the line below, debug prints, and imports or variables that the compiler or linter itself reports as unused. List
   the rest as questions.
2. **Read each file and mark what falls under the lists below.** Before you mark anything as unused or redundant,
   prove it: `references/unused.md` has the searches for unused code, and `references/smells.md` has how to tell
   padding from a check that carries weight, with an example.
3. **Remove one kind at a time, safest first**: comments, unused code, checks that cannot fire, copies, deep nesting,
   layers that add nothing. Run the tests after each kind, so that a failure points at one kind. A failure: undo that
   kind (`git restore <file>` when the file had no changes of the user before you came, else edit back), find out why
   the code was needed, and keep it (list it under "kept on purpose").
4. **Read the final diff.** It should be mostly lines taken away. If more lines were added than removed, something
   else went in: look at it. No reformatting, no renames, no new helper, no new dependency, and no type annotation
   removed.

**What goes**
- comments that repeat the line below, section banners, stories about how the code was made
- checks for things that cannot happen: a value that is guaranteed where you can name the guarantee, a second check
  of what the caller checked
- `try` blocks that only log and throw again, or hide the error
- a function, class or file with one caller that makes the caller harder to follow
- options, parameters and settings that always have the same value
- a hand-made version of something the language or an installed library has, when both give the same result on odd
  inputs
- the same few lines three times or more, when one name describes them
- unused code, old copies, empty methods, tests that check nothing (show that it still passes with the code broken)

**What stays, even when it looks heavy**
- checks of data from outside, permission checks, cleaning of paths and text
- handling of errors that do happen: network, disk, missing file, two at once
- comments that say why, and links to a bug or a rule
- names, options and results that other people use, and code that is reached by a name in a string, a config file or
  a registry
- support for keyboards and screen readers
- a seam that tests use, and an adapter around an outside service

When you are not sure whether a check is needed, keep it and list it as a question. A padded line left in is a small
cost; a removed check that mattered is a bug.

Report: the lines removed and added (`git diff --shortstat`), what you kept on purpose with the reason, the questions,
and the test, type and lint result before and after. A file that is already lean: say so, and name three things you
checked (for example "every `catch` adds context, no wrapper with one caller, comments say why").
