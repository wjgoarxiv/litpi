---
name: litpi-debug
description: Find the cause of a failure, fix it and prove it. Use when the user types "lit debug".
disable-model-invocation: true
---

# Debug

Find the cause first, then fix it. A fix without a known cause is a guess.

1. **See it fail.** Run the exact command and read the whole message, from the first error, not the last. If it does not
   fail here, find what differs: version, settings, data, order, time, system. For a failure that comes and goes, run it
   in a loop and write down how often it fails.
2. **Make it small.** Cut input and steps until the shortest case that still fails.
3. **Say what you expect and what happens**, with the first place where they part. Work backwards from there. When it
   worked before, `git log` on those files, or `git bisect run <test>`, finds the change.
4. **Write two or three possible causes.** For each one, name an observation that would rule it out, and make the cheapest
   one first. Change one thing at a time. Add output at the edges between parts when you cannot see inside.
5. **Name the cause** in one sentence that explains everything you saw, also why it sometimes works. If something does not
   fit, go on looking.
6. **Fix the cause where it starts**, after writing a test that fails because of it. Then look for the same mistake
   elsewhere in the project.
7. **Prove it.** The test passes, the first command works, the whole suite passes. For a failure that comes and goes, run
   many more times than it took to fail before. Remove your extra output.

Read `references/kinds.md` for how to look at each kind of failure.

Do not hide a failure: no longer time limit, retry, skipped test or empty `catch` in place of a cause. If three fixes did
not work, your idea of the cause is wrong: go back to step 3 and tell the user what you ruled out.

Report the cause, the fix, the proof, and what you did not explain.
