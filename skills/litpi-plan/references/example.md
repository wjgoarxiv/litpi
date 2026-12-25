# A filled plan, and the rows that go wrong

The request: "The CLI setting `timeout` should be called `timeoutMs`. Keep the old name working for one release.
Update the docs. I will do the release myself." The user writes Korean, so the title is Korean; the line words stay
English.

```
# `timeout` 설정이 `timeoutMs`로 바뀌고, 옛 이름은 한 버전 동안 경고와 함께 읽힌다

Not in this plan: the version number, the release, docs/ko/ (the user translates it). `notes.txt` was changed by the
user before this plan and stays untouched.
Run charter: commit on feat/timeout-ms in .

- [ ] 1. Pin what `timeout` does today
  Output: test/config.test.mjs has three cases for `timeout`: absent, a number, a string such as "5s".
  Check: `node --test test/config.test.mjs` passes on the unchanged code.
- [ ] 2. Read `timeoutMs`; fall back to `timeout` with one warning
  Output: src/config.mjs, and a case for each key and for both given (`timeoutMs` wins).
  Check: the new cases fail before the change in src/config.mjs; `node --test test/config.test.mjs` passes after it.
- [ ] 3. Name the new key in the docs and the sample config
  Output: README.md and examples/config.json use `timeoutMs`; `timeout` appears only under "Deprecated".
  Check: `grep -rnw "timeout" README.md examples` prints no line outside the "Deprecated" paragraph (`-w` keeps
  `timeoutMs` from matching).
- [ ] 4. Commit rows 1 to 3
  Output: one commit on feat/timeout-ms with the files of rows 1 to 3 and no other file.
  Check: `git show --stat HEAD` lists only those files; `git status --short` still shows `notes.txt`.
- [ ] 5. The whole check
  Output: nothing new.
  Check: `npm test` exits 0, and `node bin/cli.mjs --timeout 5` prints the deprecation warning once.
```

What the example does on purpose:

- Row 1 pins today's behaviour before row 2 changes it. Row 2's check names its own failing-first proof.
- The commit is a row, so a run without the `Run charter:` line would hold it for the user, in plain view. The release
  and the version number are no rows here, because the user did not ask for them: LitPi holds both, so a row for them
  would only make this run wait. When the user asks for the release, they are rows, each with its command. The closing message to the user says "the release is yours".
- The last row is the whole check. When it is ticked and the turn ends, the run is over and the guard is off. Had the
  user wanted the push in the plan, it would be row 6, `Check: git status -sb shows no "ahead"`: it waits for the
  user, and the run stays alive until the user answers.
- `notes.txt` is named, so the doer knows which dirty file is the user's.

## Rows that go wrong

- `  - [ ] 2. Add the flag`, indented. LitPi does not see the row, and the run ends one row early. Write it at the
  left edge.
- `- [ ] Add the flag`, with no number. `lit skip-row 2` cannot find it, and numbers repeat. Give it its number:
  `- [ ] 2. Add the flag`.
- `Check: tests pass`. There is nothing to run, so nothing can fail. Write
  `Check: node --test test/flag.test.mjs exits 0`.
- `Check: it works in the browser`. This is a judgement, not a result. Write what is seen: the page at 390 px and
  1280 px wide shows the button (`../../litpi-browser/SKILL.md`).
- `- [ ] 4. Bump to 1.2.0 and publish`. The version edit is refused and the publish is held, so the plan cannot
  finish. Leave the row out and say "the release is yours" at the end.
- `- [ ] 3. Handle the edge cases`. An unknown hidden in a row, and the doer decides alone. Row 1 finds the cases, and
  row 3 names each one.
- One row "migrate the table, update the callers, fix the docs". One check cannot show all three, and a failure hides
  which. Write three rows, each with its own check.
- `Run charter: commit on main in .`. The commits land on the user's main branch. Name the branch the run works on.

A plan with a deletion or a data migration gets two more rows: a copy or a dry run first (the `Check:` shows that the
copy is complete), and the deletion alone, last before the whole check, with the way back written in `Output:`.
