---
name: litpi-commit
description: Make clean local commits from the current changes. Use when the user types "lit commit".
disable-model-invocation: true
---

# Commit

`lit commit` is the user's yes for local commits on this branch. It is not a yes for a push, a tag, a new version or
changed history. If a running plan parks a commit ("LitPi parked this as step N"), the commit did not happen: report it
and wait. Do not commit by another route. Inside a running plan a commit also waits when the plan has no
`Run charter:` line for this branch, and after you made a new branch with `git switch -c`, so ask the user first when
a new branch is needed.

1. **Look**: `git status --short --branch`, `git diff`, `git diff --staged`, `git log --oneline -10`, and the project's
   rules on commits (a contributing file, `AGENTS.md`, a commit-lint or hook setup such as `.husky/` or
   `.pre-commit-config.yaml`). If the user staged something already, commit that and leave the rest alone, unless they
   say otherwise. Read the list of untracked files: each is a product file, or local scratch that stays out.
2. **Check the branch.** On the main branch, ask whether to make a new one first (`git switch -c <name>`), unless the
   log shows that work goes there. A detached HEAD: ask; a commit there is easy to lose.
3. **Look for what must not go in**: keys, `.env` files, private keys, large or generated files, debug output, local
   notes, editor and system files. After `git add`, list the files that hold a secret by name, without printing it:
   ```
   git grep --cached -lIE -e 'AKIA[0-9A-Z]{16}' -e 'BEGIN [A-Z ]*PRIVATE KEY' \
     -e 'gh[pousr]_[A-Za-z0-9]{30,}' -e 'sk-[A-Za-z0-9]{20,}'
   ```
   It reads the index, so it names every tracked file with such a text, also one that is not part of this commit.
   Stop and tell the user when a key is there. Do not show the key. This finds a few well-known shapes only: also read
   the staged diff for `password`, `token` and `secret` next to a value. Files that changed without a change by you
   (line endings, a file mode, a submodule that moved) stay out: see `references/splitting.md`.
4. **Sort the changes into commits**: one reason each, and each one works by itself. A move or a rename goes apart from
   an edit. Tests go with the code they test. A changed function and its callers go together. Do not split what only
   makes sense together. `references/splitting.md` has a worked example, how to split one file between two commits,
   and how to check that each commit builds.
5. **Run the tests** (and the type check) before the first commit. If they fail, say so and ask. Commit a failing state
   only when the user says so, and then say it in the message.
6. **For each commit**: `git add <files by name>`, never `git add .` or `-A`; read `git diff --staged`; then commit.
   - Follow the style of the log: its language, its case, its prefix or none, its issue numbers (take the number from
     the branch name if the log does this). Do not bring in a style the log does not use.
   - The first line says what the change does, in the imperative, in about 60 letters, without a full stop. A body only
     when the reason is not clear from the diff: why, what you chose not to do, what could go wrong.
   - Quote the message. A double-quoted `-m` lets the shell expand `$`, backticks and `!`, and they vanish silently.
     Use single quotes, or write the message to a file in a temporary folder and use `git commit -F <file>`.
   - After it: `git log -1 --stat`, and confirm the files are the ones you meant.
7. **A hook that fails**: no commit was made. Fix the cause, add again the files that a formatting hook changed, and
   make a new commit. Never `--amend` here (it would rewrite the previous commit) and never `--no-verify`. If the hook
   fails on files you did not touch, tell the user. If signing asks for a passphrase, your shell cannot answer it and
   hangs: stop and tell the user.
8. **End** with `git status` and `git log --oneline`, and tell the user what is still not committed and why.

Do not add yourself as an author, or any line about who or what wrote the change, unless the project's own log does so.

**Questions about history** (who changed this, when did it appear, which commit broke it) and **old history** (squash,
reword, reorder, undo a commit) are in `references/history.md`. Rewriting only happens when the user asked for it and
the commits were never pushed. First make a branch at the old place, so that nothing can be lost, and say its name. A
push needs its own yes.
