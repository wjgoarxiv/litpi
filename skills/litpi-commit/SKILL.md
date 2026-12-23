---
name: litpi-commit
description: Make clean local commits from the current changes. Use when the user types "lit commit".
disable-model-invocation: true
---

# Commit

`lit commit` is the user's yes for local commits on this branch. It is not a yes for a push, a tag, a new version or
changed history.

1. Look: `git status`, `git diff`, `git diff --staged`, `git log --oneline -10`, and the project's rules on commits.
   If the user staged something already, commit that and leave the rest alone, unless they say otherwise.
2. Check the branch. On the main branch, ask whether to make a new one first, unless the log shows that work goes there.
3. Look for what must not go in: keys, `.env` files, large or generated files, debug output, local notes. Stop and tell
   the user when a key is there, also when it is only in an old line.
4. Sort the changes into commits: one reason each, and each one works by itself. A move or a rename goes apart from an
   edit. Tests go with the code they test. Do not split what only makes sense together.
5. For each commit: `git add <files by name>`, never `git add .`; read `git diff --staged`; then commit.
   Follow the style of the log. The first line says what the change does, in about 60 letters. Add a body when the reason
   is not clear from the diff.
6. Run the tests before the first commit. If they fail, say so and ask.
7. End with `git status` and `git log --oneline`, and tell the user what is still not committed.

If a commit hook fails, fix the cause; do not skip the hook. Do not add yourself as an author unless the project does so.

**Old history** (squash, reword, reorder) only when the user asked for it and the commits were never pushed. First make a
branch at the old place, so that nothing can be lost, and say its name.
