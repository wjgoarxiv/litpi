---
name: litpi-burnoff
description: Cut bloated, padded code while the tests stay green. Use when the user types "lit burnoff".
disable-model-invocation: true
---

# Burnoff

Remove code that does no work. The behaviour stays the same.

**Scope.** `lit burnoff <file>` or `lit burnoff-file <file>`: that one file. `lit burnoff` alone: the files changed on this
branch (`git diff --name-only <base>...HEAD`). Never the whole project unless the user says so.

1. Run the tests. If they fail already, stop and say so. If the code has no tests, write a few for what it does now.
2. Read each file and mark what falls under the list below. Check with a search that nothing uses it, also by name in
   settings, templates and docs.
3. Remove one kind at a time and run the tests after each kind.
4. Read the final diff. It should mostly be lines taken away.

**What goes**
- comments that repeat the line below, section banners, stories about how the code was made
- checks for things that cannot happen: a value the type already guarantees, a second check of what the caller checked
- `try` blocks that only log and throw again, or hide the error
- a function, class or file with one caller that makes the caller harder to follow
- options, parameters and settings that always have the same value
- a hand-made version of something the language or an installed library has
- the same few lines three times or more, when one name describes them
- unused code, old copies, empty methods, tests that check nothing

**What stays, even when it looks heavy**
- checks of data from outside, permission checks, cleaning of paths and text
- handling of errors that do happen: network, disk, missing file, two at once
- comments that say why, and links to a bug or a rule
- names and results that other people use
- support for keyboards and screen readers

When you are not sure whether a check is needed, keep it and list it as a question.

Report how many lines went away, what you kept on purpose, and the test result.
