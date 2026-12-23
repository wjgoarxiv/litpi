# Each kind of step: what to check

After every step: the tests, the type checker, the linter. This file adds what each kind of step can break quietly.

## Rename

- If you have an `lsp` tool, use its rename (`../../litpi-lsp/SKILL.md`) for a symbol with one clear definition. It
  knows which name is meant. Without one, search by hand as below, and read every hit.
- Then search for the old name as text: strings, comments, docs, config, scripts, test names, log lines, the `files`
  list of a package. A name used as a key (`obj["oldName"]`, a JSON field, a column, a CLI flag) is not found by a
  rename and is often part of a contract.
- Two different things with the same name are one search hit and two meanings. Read each hit.

## Move a function or file

- Fix every import, and check for a cycle that the move creates (module A imports B, B imports A): it may fail only
  at run time, and only in one load order.
- A module may do work when it is loaded (register something, read a file, set a global). A move can change when that
  happens. Search the moved file for top-level statements that are not definitions.
- Packages: an export map, a `files` list, a build entry. The tests may run from source and pass while the built
  package is missing the file. Build, and run the built output once.

## Pull out a function

- The arguments are now evaluated before the call, in the order you wrote them.
- A variable the old code changed in place is now a parameter that is copied (numbers, strings) or shared (objects).
  Check each variable that the block wrote. If more than one is written, return an object, or do not pull it out yet.
- `return`, `break`, `continue`, `await` and `yield` inside the block now mean something else. A `return` in the
  pulled-out code ends the new function, not the old one.
- A closure captured a loop variable or a `this`. Pass it in.

## Change a signature

1. Add the new parameter with a default that gives the old behaviour (or an overload).
2. Move the callers one group at a time, running the tests.
3. Remove the default last, when the search for callers (including strings and other packages) is empty.

Reordering parameters of the same type (`copy(from, to)` to `copy(to, from)`) is the dangerous one: the checker sees
nothing wrong. Do it with a new name, or with a named-argument or object form first.

## Split a big file

- First move the pure pieces (types, constants, pure functions). Last, the part that holds state or does input and
  output.
- The old file may re-export the moved names while others migrate. If it does, say so and remove the re-export in its
  own step. The goal is fewer places to read, not the same number of files with more imports.

## Replace a chain of conditions by a table or a type

- Walk the old order: the first condition that matched won. A table or a `switch` has no order unless you give it one.
- The old chain had a last `else`. What did it do for input that no case names? Keep that behaviour on purpose.
- A type with one variant per case lets the checker find a missing case. Match every case with no default, so that a
  new case is a build error.

## Replace a loop by a map and filter (or the reverse)

- A `break` or `return` inside a loop stops the work; a chain does all the work first.
- With lazy streams, side effects in the body run in the same order but at another time.
- What an empty list gives (a sum of nothing, a max of nothing, which may throw), and what happens to equal items in
  a sort, can differ.

## Changes that look the same and are not

- **Errors**: the type, the message, the exit code, whether a cause is kept, whether the work is half done. Callers
  and scripts may match them. Compare at the outer edge of the program, not inside.
- **Sharing**: a copy that became a reference (or the reverse). One caller changes a list, and now another sees it.
- **Time**: eager work that became lazy (or the reverse); a read that now happens after a write; sequential awaits
  that became `Promise.all`, so that two writes now race.
- **Resources**: when a file, lock, connection or transaction is opened and closed; a `finally` that moved.
- **Start-up order**: imports, registrations, constructors, global state.
- **Output**: logs, messages and field order that other tools read.
- **Defaults**: a default that moved and is now computed once instead of per call, or per call instead of once.

## When a step fails

Stop. Keep the failing output. Find the first step that broke it (undo steps from the last one backwards until the
bar returns). Redo that step in a smaller piece, or find out that the old code relied on something you did not see,
and add it to the pin. A step you cannot make safe is a finding for the user, and the old shape stays.
