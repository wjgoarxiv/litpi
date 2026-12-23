# Splitting changes into commits

A commit is one reason that can be undone alone (`git revert <hash>`) and that someone can read in a minute.

## Grouping rules

- **Tests go with the code they test**, and docs with the behaviour they describe.
- **A renamed or moved thing and all its callers are one commit.** Otherwise the first commit does not build.
- **A move or a rename is apart from an edit.** Git finds a rename by similarity of content; a file that is moved and
  heavily edited in one commit looks like a delete and an add, and `git log --follow` loses its history.
- **Formatting and generated output**: a reformat of untouched code is its own commit, or left out and reported.
  Generated files go with the source change that made them (the lock file with the manifest, the compiled output with
  its source) when leaving them out would break the build.
- **Order** the commits so that each one works: the move, then the feature on the new shape, then the docs. If the
  order does not matter, put the one most likely to be reverted last.
- One commit is right when the change really is one thing. Do not split to look tidy, and do not join unrelated work
  to save time.

## Changes you did not make

Run `git diff --stat` and look for files with many lines changed that you never edited.
- `git diff --summary` shows `mode change 100644 => 100755`. That is a file permission, often from a different disk
  or system, and rarely wanted.
- `git diff --ignore-all-space --stat` shows nothing for the file: only line endings or spacing changed. Do not
  commit it. Tell the user, and check the project's `.gitattributes` and `core.autocrlf` setting before anyone "fixes"
  it.
- A submodule line in `git status` (`modified: vendor/x (new commits)`): it moved because something inside it
  changed. Add it only when the user wants the pointer moved.
- Untracked files you did not create: ask before you add them.

## A worked example

`git status` shows:

```
 M src/cli.js        (the rename, and the new --since flag, in different places)
 M src/date.js       (parseDate renamed to parseIsoDate)
 M test/date.test.js (the rename)
 M test/cli.test.js  (a test for --since)
 M README.md         (one line about --since)
 M src/utils.js      (an editor reformatted it; 300 lines changed)
?? .env.local
```

Plan:
1. `Rename parseDate to parseIsoDate`: `src/date.js`, `test/date.test.js`, and the rename lines of `src/cli.js`.
2. `Add --since to the export command`: the other lines of `src/cli.js`, `test/cli.test.js`, `README.md`.
3. `src/utils.js`: not committed. Say: "the reformat touches 300 lines and no behaviour; commit it on its own, or
   revert it?"
4. `.env.local`: never. If it is not in `.gitignore`, tell the user.

The hard part is `src/cli.js`, which belongs to both commits.

## One file in two commits

Use this when the two changes sit in different places of the file.

1. Make a patch with no context lines: `git diff -U0 -- src/cli.js > <temporary folder>/cli.patch`.
2. Open the patch. Each `@@` block is a hunk. Delete the blocks that belong to the other commit.
3. Put the rest into the index: `git apply --cached --unidiff-zero <temporary folder>/cli.patch`.
4. Read `git diff --staged -- src/cli.js`. It should hold only the first change, and `git diff -- src/cli.js` the
   rest.
5. Add the other files of the commit by name, and commit. The hunks you left stay in the working tree for the next
   commit.

If the two changes touch the same lines, or `git apply` refuses, do not force it. Put the whole file into the commit
that fits it best, and say in the message and to the user that it carries part of the other change. `git add -p` asks
questions at a prompt, so it is not available to you.

## Do each commit build?

When commits split a change across a boundary (a changed function and its callers in different commits, a type and
its users), check each commit once at the end:
1. `git worktree add <temporary folder>/check <hash>`
2. Run the type check and the fast tests there. The worktree has no installed dependencies: link or install them.
3. `git worktree remove <temporary folder>/check`, and the next hash.

For a simple series (a rename, then a feature) the check of the last commit is enough.

## Messages

Match the log first. These three give the idea; the log in front of you overrules them.

| Log looks like | Write |
| --- | --- |
| `Add retry to the upload client` | `Rename parseDate to parseIsoDate` |
| `feat(cli): add --since flag (#212)` | `feat(cli): add --since to export (#214)` (number from `feat/214-since`) |
| `날짜 파싱 오류 수정` | `export 명령에 --since 옵션 추가` |

The subject says what the commit does now, not what you did ("Fix", not "Fixed"; "Add", not "Added" or "Adding"). The
body, when needed, says why in a few lines, the choice you made against another, and any risk. It does not retell the
diff and does not list files.
