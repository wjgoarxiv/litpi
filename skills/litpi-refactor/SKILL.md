---
name: litpi-refactor
description: Give code a new shape while it behaves the same. Use when the user types "lit refactor".
disable-model-invocation: true
---

# Refactor

The behaviour stays the same; only the shape changes. A bug you find on the way is reported, not fixed inside this work:
a diff that mixes both cannot be reviewed, and nobody can tell which half broke something.

1. **Say the goal** in one sentence: what will be easier afterwards, and for whom? "Clean up" and "modernize" are not a
   goal. Without an answer, offer two or three concrete shapes and ask. Name the files in scope.
2. **Find the edges.** Search for every use of what you will change: calls, imports, names inside strings, settings,
   templates, docs, scripts, other packages, and generated files. A name built from pieces at run time (`"get" + name`),
   a lookup by string, a decorator or registry, and a name in a config file are all missed by a search for the symbol.
   Names that people outside this project use (exports, CLI flags, config keys, file formats, error messages that
   others match on) must keep working, or the user decides.
3. **Pin the behaviour first.** Run the suite and write down the result and the type and lint output: that is the bar.
   For each function or file that will move, name a test that fails if its behaviour changes. If there is none, write
   one for what the code does today, odd results included, before you touch it. Read `references/pinning.md` for how,
   also when the code has no tests at all. If it cannot be pinned, tell the user the risk and ask.
4. **Small steps.** One kind of change at a time: rename, move, pull out, put in, change the order of parameters. Run
   the tests after each step. When a step fails, undo exactly that step and take a smaller one; do not repair forward
   on top of a broken step.
   - Undo: ask at the start whether you may commit after each green step; a commit per step is the cheapest undo.
     Without that, run `git status --short` first and note which files already had changes of the user. Undo a step
     in a file with none by `git restore <file>`, and in a file with some by editing back. `git checkout .` and
     `git reset --hard` also throw away the user's own uncommitted work.
   - Use `../litpi-structural-search/SKILL.md` for the same change in many places, and, if you have an `lsp` tool,
     `../litpi-lsp/SKILL.md` for a rename.
5. **Move and change apart.** Moving a function and editing it are two steps, so that the diff can be read.
6. **Public names**: keep the old one working while you migrate (add the new, make the old call it, move the callers,
   check that none is left, remove the old one) when anything outside your change may use it.
7. **Finish.** Remove the old way completely: no copy, no unused export, no "old" comment. Run the full suite, the type
   checker and the linter, and compare with the result from step 3. Use the changed thing once yourself (the CLI, the
   page, the request, the built package) and compare its output with what it gave before.

Read `references/steps.md` for what to check in each kind of step (rename, move, extract, change a signature, split a
file, replace a branch by a table or a loop by a chain), and the changes that look the same and are not: order of
evaluation, errors, sharing, start-up order.

Show the user the new shape in a few lines, what became simpler, and the behaviour you found that looks wrong.

Stop and ask when the work grows beyond the files you named, when a test must change to pass (a changed test is a
changed behaviour, so say which), when the old behaviour is not clear, or when three attempts at one step have failed.
