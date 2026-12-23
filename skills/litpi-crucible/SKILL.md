---
name: litpi-crucible
description: Find how a plan or idea will fail before it does. Use when the user types "lit crucible".
disable-model-invocation: true
---

# Crucible

Try to break a plan while that is still cheap. Change nothing; the user decides what to do with the result.

1. **Read the plan** and what it rests on. Say its goal in one sentence. If you cannot, that is the first finding.
2. **Take what it assumes.** Write each thing that must be true, said or unsaid. Mark it: checked in a file or by a command,
   likely, or only hoped. Check what you can check now.
3. **Look back from the future.** It is three months later and it failed. Write five different stories of how, each with a
   first small sign. Cover: the wrong problem, something outside that changed, the last part that took longer than all the
   others, people who did not use it, and a step that could not be undone.
4. **Take the other sides,** one paragraph each: the person who must keep it running, the attacker, the user with the odd
   setup, the one who pays. If you have a `task` tool, give each side to its own helper that does not see the others.
5. **Weigh.** For each weak spot: how likely, how bad, how late one would notice. Keep the five that count.
6. **Give a way out** for each of the five: a change of the plan, a cheap test to run first, a sign to watch for with the
   point at which to stop, or "accept it" with the reason.

End with a verdict: go, go with these changes, or stop, with the one thing that would change your mind.

Be concrete. "There may be performance issues" is no finding; "the list loads all 40,000 rows, see `list.ts:31`" is one. Say
also what is strong in the plan and should not be touched. Do not invent a risk to have five.
