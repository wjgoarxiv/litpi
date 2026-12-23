---
name: litpi-debug
description: Find the cause of a failure, fix it and prove it. Use when the user types "lit debug".
disable-model-invocation: true
---

# Debug

Find the cause first, then fix it. A fix without a known cause is a guess, and so is a cause you cannot switch on and
off. What you saw outranks what the code seems to say: a story that fits the code and no observation is still a story.

1. **See it fail.** Run the exact command and read the whole message, from the first error, not the last. Later errors
   are often the first one's echo. If it does not fail here, find what differs: version, settings, data, order, time,
   system. A failure that comes and goes: run it in a loop and write down how often it fails, as `k of N`.
2. **Make it small.** Cut input and steps until the shortest case that still fails. Each cut is an experiment: if the
   failure goes away, the part you cut matters.
3. **Say what you expect and what happens**, with the first place where they part: the first wrong value in the chain,
   not the place where it crashes. Work backwards from there. When it worked before, find the change:
   `git bisect start <bad> <good>`, then `git bisect run <command>`. The command exits 0 for good, 1 to 127 for bad,
   but 125 when this revision cannot be tested (it does not build). Above 127 ends the whole run. Bisect moves HEAD,
   so do it in a separate worktree outside the project (`git worktree add <folder> <bad>`, then `git -C <folder>
   bisect ...`), link or install the dependencies there, and end with `git bisect reset`.
4. **Write two or three possible causes that predict different observations.** Two that predict the same thing are
   one. Look across the kinds: your code, a library, settings and environment, timing and order, state left by an
   earlier step, and the code that runs not being the code you read (a stale build, another installed copy, another
   branch). For each, name the observation that would rule it out, and make the cheapest observation first. Change
   one thing at a time. Print at the edges between parts when you cannot see inside; write down the real value, not
   "it looked empty".
5. **Name the cause** in one sentence that explains everything you saw, also why it sometimes works. Then switch it:
   make the cause go away by hand (set the value, add the wait, unset the variable) and the failure must go; put it
   back and the failure must return. If you cannot switch it, you have a correlation. Go on looking.
6. **Fix the cause where it starts**, after writing a test that fails because of it, and see that test fail first.
   Keep the fix to what the cause needs: a diff of more than about thirty lines for a one-line cause means the cause
   is deeper, or you are fixing more than the bug. Then search for the same mistake elsewhere (`git grep -n`).
7. **Prove it.** The new test passes, the first command works, the whole suite passes. Undo the fix once: the test
   must fail again. For a failure that comes and goes, one clean run proves nothing. If it failed 1 time in `n`, run
   it at least `3 × n` times with no failure; 1 in 20 needs 60 clean runs.
8. **Clean up.** Read your own `git diff` for the print lines, breakpoints, sleeps and extra settings you added, and
   remove them. Stop the processes you started, by the numbers you noted, and no others. Remove temporary files.

Read `references/kinds.md` for what each symptom usually means and where to look first, including failures that report
success. Read `references/runtimes.md` for how to look inside a running program in Node, Python, Go, Rust, a shell
script and a native program, and for hangs and slowness. For a failure in a web page, use `../litpi-browser/SKILL.md`.

**Your shell has no keyboard.** A program that waits for input hangs your tool until its time limit. Close its input
(`< /dev/null`), give it a time limit, and keep interactive debuggers out of that shell; use output at the edges, or
give the debugger its commands in the call.

Hiding a failure is a different thing from fixing it: a longer time limit, a retry, a skipped test, a wider `catch` or a
default value in place of a cause all hide it. If three fixes have failed, your idea of the cause is wrong: go back to
step 3, and tell the user what you have ruled out. When the cause may be a missing key or setting, test that it is set
(`[ -n "$NAME" ] && echo set`) and never print its value or the whole environment.

Report the cause, the fix, the proof, and what you did not explain.
