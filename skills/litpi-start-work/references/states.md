# A plan file through a run

The same plan at five moments. Indentation is part of the format: the `BLOCKED:` and `IMPOSSIBLE:` lines sit two
spaces in.

**1. As the user starts it.** 0 of 5 rows are done, and row 1 is the first open row.

```
# The export command writes UTF-8 and the docs say so
Run charter: commit on fix/export-utf8 in .

- [ ] 1. Reproduce the broken file
  Check: `node bin/cli.mjs export --out /tmp/e.csv` then `file /tmp/e.csv` says ISO-8859, not UTF-8
- [ ] 2. Write UTF-8 in src/export.mjs
  Check: `node --test test/export.test.mjs` passes, and the reproduction of row 1 now says UTF-8
- [ ] 3. Commit the fix
  Check: `git show --stat HEAD` lists the two files and no other
- [ ] 4. The whole check
  Check: `npm test` exits 0
- [ ] 5. Push the branch
  Check: `git status -sb` shows no `ahead`
```

**2. After rows 1 to 4 passed, and the push in row 5 was parked.** The commit ran, because the charter allows it.
The push came back as `LitPi parked this as step 1; it did not run`. Row 5 is not ticked: its check needs the push.

```
- [x] 1. Reproduce the broken file
- [x] 2. Write UTF-8 in src/export.mjs
- [x] 3. Commit the fix
- [x] 4. The whole check
- [ ] 5. Push the branch
  BLOCKED: waits for approval of step 1
```

No row is open and a step waits, so LitPi keeps quiet and shows the user the step. The run stays alive, and the guard
with it.

**3. After the user typed `lit approve x`.** LitPi ran the push once and sent you its exit code and output. You
remove the `BLOCKED:` line, run the row's check (`git status -sb`), and tick it:

```
- [x] 5. Push the branch
```

When the exit code was not 0 the push did not happen. Do not push again: that would be a new step. Change the line to
`  BLOCKED: step 1 ran and failed (exit 1): <the cause from its output>` and let the user decide.

**4. After `lit deny`.** LitPi tells you the user refused. The row can no longer be done, and the run does not wait:

```
- [ ] 5. Push the branch
  IMPOSSIBLE: the user refused the step
```

**5. After `lit skip-row 5`.** LitPi wrote the line itself. You do no more on that row:

```
- [ ] 5. Push the branch
  IMPOSSIBLE: skipped by the user
```

With every row ticked or IMPOSSIBLE the run ends and the guard goes off. Row 5 stays unticked, so your last message
names it, with the reason, as not done.

**A plan whose row the guard refuses.** An edit of a version number gets `LitPi refused this`, with the command that
can be approved. Run that command alone (`npm version 1.2.0 --no-git-tag-version`): LitPi parks it, and the row waits
like any other parked row. A row that no command can do stays refused, because nobody can approve it:

```
- [ ] 2. Put the new key into .env
  BLOCKED: the user writes the key into .env; LitPi refuses edits of secrets
```

Such a row keeps the run open. When no other row is left and no step waits, LitPi pauses the run and lists the rows
that wait. That is the right result. The user settles the row, for example with `lit skip-row 2`, and the run can
end.
