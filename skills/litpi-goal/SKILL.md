---
name: litpi-goal
description: Set a finish line with checks and keep the proof beside it. Use when the user types "lit goal".
disable-model-invocation: true
---

# Goal

Write down when the work is finished, so that nobody has to feel it.

**New goal: `lit goal <what>`**

1. Say the result in one sentence: what is true afterwards that is not true now.
2. Write one to six checks. Each has a command or an observation with a yes-or-no answer. Not "works well", but
   "`npm test` exits 0" or "the page opens in under 2 seconds, measured five times". Include what must not get worse.
3. Run each check now. One that passes already proves nothing about the work; sharpen it or mark it as a guard.
4. Show the user the sentence and the checks, and change them until the user agrees.
5. Save `plans/goal-<short-name>.md`:

   ```
   # <the sentence>

   - [ ] 1. <what is true>
     Check: `<command or observation>`
   ```

   The rows have the form of a plan, so `lit start work plans/goal-<short-name>.md` can work towards it, and `lit recap`
   counts them.

**On the way**

- Tick a row only after you ran its check and read the result. Write under it `  Proof: <date>, <what you saw>`.
- When later work can break a ticked row, run its check again. Take the tick away if it fails.
- Do not soften a check to reach the goal. If it turns out to be wrong, tell the user why and let the user change it.

**`lit goal` alone**: read the goal files in `plans/`, run the checks that are cheap, and report each row as proven, open or
not checked. The goal is reached when every row has fresh proof; then say so, and name what the checks do not cover.
