# Questions about history, and rewriting it

Reading history changes nothing. Rewriting it does, so it has gates (the last section).

## Which command answers which question

- **When did this text appear or vanish?** `git log -S'text' --oneline -- <path>` lists the commits where the number
  of occurrences of `text` changed. A line that was only moved is not found. `git log -G'regex' --oneline -- <path>`
  lists the commits whose diff has a changed line matching the regex, moves included. Add `-p` to see the change.
- **Who last changed these lines, and why?** `git blame -L <start>,<end> -- <file>`. Add `-w` to skip whitespace
  changes and `-M -C` to follow lines moved or copied from elsewhere. A reformat commit hides the real author; list it
  in a file (the convention is `.git-blame-ignore-revs`) and pass `--ignore-revs-file <file>`. Then `git show <hash>`
  for the message and the diff.
- **The history of one function or a range?** `git log -L :<function>:<file>` or `git log -L <start>,<end>:<file>`.
- **The history of a file through renames?** `git log --follow -- <file>` (one file at a time).
- **Which commit broke it?** `git bisect run <command>`; see `../../litpi-debug/SKILL.md` for the exit codes and
  for doing it in a worktree.
- **What is on my branch and not on main?** `git log main..HEAD --oneline`. The reverse is `HEAD..main`. Both sides:
  `git log --left-right --oneline main...HEAD`.
- **Is this commit in that branch or tag?** `git branch --contains <hash>`, `git branch -r --contains <hash>` (on a
  remote), `git tag --contains <hash>`.
- **Merges in the way?** `git log --first-parent` follows the main line only.
- **What did I lose?** `git reflog` lists where HEAD and branches were. Make a branch at the hash you want
  (`git branch recover <hash>`) before you do anything else. The reflog is local and expires after weeks.

Answer with evidence: the hash, subject, path, and the lines. Say whether a date is the author date or the commit date
when it matters (a rebase changes the commit date). If the evidence is ambiguous, say what stays unproven. A failed
lookup (no upstream, no `main`) means "unknown", never "safe".

## Before you rewrite anything

All four must be true:
1. The user asked for this rewrite, by name (squash, reword, reorder, split, drop a commit).
2. The commits were never pushed. `git log @{upstream}..HEAD --oneline` lists what is not pushed. If the branch has
   no upstream, the command fails: the state is unknown, so ask.
3. The branch is not the main branch, a release branch or one that another person uses.
4. The working tree is clean or you know exactly what is in it (`git status --short`). Uncommitted work that sits
   across a rebase can end up in a conflict that you cannot undo.

Then make the way back first: `git branch backup/<name>` at the current head, and tell the user its name. In a
running plan, `rebase`, `reset --hard`, `reset --soft` and `commit --amend` are held for the user whatever you do.

## Ways to rewrite, without an interactive editor

- **Add to an earlier commit**: stage the change, `git commit --fixup=<hash>`, then
  `GIT_SEQUENCE_EDITOR=true git rebase -i --autosquash <hash>~1`. The variable makes git accept the list without
  opening an editor.
- **Change the last commit**: `git commit --amend` with `-m` or `-F`, only when it is not pushed and the user asked.
- **Squash or split a whole unpushed branch**: `git reset --soft <base>` puts all the changes in the index. Then
  `git reset` to take them out of it, and commit them again in groups as in `references/splitting.md`. The result can
  be compared with the backup: `git diff backup/<name> HEAD` must be empty.
- **Drop a commit that is the last one**: `git reset --hard HEAD~1` only after the backup exists and the working tree
  is clean, because it throws away uncommitted work. Prefer `git revert <hash>` when the commit may have been seen by
  others.
- **A conflict in a rebase**: read both sides and decide by what the code must do; do not take `ours` or `theirs`
  for a whole file. If it goes wrong, `git rebase --abort` returns to the start.

After a rewrite: run the tests, and show `git log --oneline <base>..HEAD`. Say that the branch now differs from its
remote copy and that updating the remote needs its own yes and a lease (`git push --force-with-lease`), which you do
not run.
