# Changing code with a pattern

A match is not permission to change it. Change only what the user asked for, and only after you have seen what would
change.

## Before

1. `git status --short`. Note which of the files you may touch already have changes of the user. Do not rewrite over
   them without asking.
2. Name the roots and what stays out: generated files, vendored code, snapshots, lock files, fixtures. Generated files
   are changed by running their generator, never by a pattern.
3. Know the language and its version, and the project's formatter, type check and tests. They are your verifier.

## Two steps, never one

**Preview**: the same command with `--rewrite`, and no `--update-all` (check `ast-grep run --help`: without that flag
the build shows the diff and writes nothing).

```
ast-grep run --lang ts --pattern 'console.log($$$ARGS)' --rewrite 'logger.info($$$ARGS)' src
```

Read the whole preview. Check every kind of match: nested ones, multi-line ones, ones with a comment inside. Write
the list of files; that is the manifest.

**Apply**: only after that, the same command with `--update-all`. Right after:

```
git diff --check
git status --short
```

If a file outside the manifest changed, stop. Do not carry on and fix it forward.

## The replacement

- **Every `$NAME` in the replacement is bound by the pattern.** An unbound name writes nothing, or fails, or acts
  differently in another version. `--pattern 'f($A)' --rewrite 'g($B)'` is a bug. `$$$ARGS` goes with `$$$ARGS`.
- **Valid syntax is not a right change.** `console.log(x)` to `logger.info(x)` parses, and fails when `logger` is not
  in scope or not imported in that file. Add the import in its own step, or limit the change to files that have it.
- **Some changes need more than a local rewrite**: a promise chain to `await` needs an `async` function around it and
  the same error behaviour. `.unwrap()` to `?` needs a return type that fits. A change of CommonJS to ES modules
  changes the load order and the names that exist. Taking one item out of a list can leave a comma. Use a rule with
  relations, the compiler's own fixer, or small steps with tests. Do not offer a one-line rewrite as the whole job.
- **Test the delete case** on the first, the middle, the last and the only item, and a trailing comma and a comment.

## After

Run in this order, so that a bad change fails early: `git diff --check`; the formatter (on the changed files only);
the type checker or compiler; the tests that touch these files; then the full suite if many files changed. Run the
search for the old shape and for the new shape and compare the counts with the manifest. Anything left from the old
shape has a reason you can state (excluded on purpose, or a different case).

Does the rewrite keep the order in which things run? The number of times an argument is evaluated? The errors, the
returned promise, a short circuit? If you cannot say yes to all of them, narrow the change.

## If it goes wrong

1. Stop applying.
2. `git status --short` and `git diff --name-only`; tell your files from the user's.
3. Undo only the files of your manifest, and only those that had no change of the user before: `git restore <file>`
   for each. A file that had both needs its hunks undone by hand. Never `git checkout .` or `git reset --hard`.
4. Go back to one file and the preview. Fix the pattern there.
5. A green test run does not clear an unexplained diff.
