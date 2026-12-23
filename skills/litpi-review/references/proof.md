# Proving a finding without touching the user's tree

A finding the author can wave away with "that cannot happen" is not proved. Show it happening, or show the input and
the lines it goes through. Do the experiments in a copy: a git worktree (`git worktree add <folder> <rev>`), or a
plain copy of the project. Put the folder in a new temporary folder outside the project, so that git does not list it
as an untracked file. Remove it when you are done (`git worktree remove <folder>`), and say if you left one. A
worktree has no installed dependencies: install or link them there first, or the tests fail for that reason.

## The tests would pass without the change

1. Make a copy at the base: `git worktree add <folder> <base>`.
2. Put the changed test files in it: `git show <head>:<path-of-test> > <folder>/<path-of-test>`. Leave the source
   files as they are at the base.
3. Run those tests there. They should fail, for the reason the change fixes. If they pass, the tests check nothing
   new, and that is a finding for look 4. If they fail for another reason (a helper that the change adds), copy that
   helper too and run again.
4. Without a worktree: copy the project, and put the old text of one source file back with
   `git show <base>:<path>`.

## A claim about the code, and what shows it

- **A wrong result for an input**: a one-line call with that input (`node -e`, `python3 -c`, the project's own CLI).
- **A crash on empty or missing input**: the same call with `[]`, `""`, `null`, no argument.
- **A path escape**: the function called with `../x`, with an absolute path, and with a name that shares the prefix
  (`/data-old` for `/data`).
- **A race**: the two interleaved steps written out line by line, or a loop that fails in a few hundred runs.
- **A leak**: the count of open things before and after many calls.
- **Unused or dead code**: the searches you ran (code, strings, config, docs) and their empty results.
- **An injection**: a harmless payload that proves reach: `echo`, a file created in a temporary folder, a quote in a
  name. Never a destructive payload, a real secret or a real account.
- **An old caller that breaks**: the caller's line, and what it passes against what the new code takes.

## A race you cannot trigger

Write what each side does, line by line, in two columns, and mark the gap: the check on one side, the act that relies
on it on the other. If you can add a pause in that gap in your copy and the failure becomes certain, you have a proof.
If you can do neither, report it as `should fix` with the interleaving, and say it was not triggered.

## An example of a finding with its proof

```
Must fix | src/files.js:31 | startsWith(root) lets /data-old/x pass for root /data | compare path.relative, refuse `..`
Proof: node -e "console.log('/data-old/x'.startsWith('/data'))" prints true
```

The proof is one command and one line of output. A reader can run it in ten seconds.

## When you cannot prove it

Put it under questions, with the one fact that would settle it and who can supply it ("does the caller in `jobs/`
ever pass a relative path?"). Keep its severity where the evidence puts it; a missing proof is no reason to raise it.
