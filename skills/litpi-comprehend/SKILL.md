---
name: litpi-comprehend
description: Help the user really understand a piece of work, with a quiz. Use when the user types "lit explain".
disable-model-invocation: true
---

# Comprehend

The user should be able to change this work without you. Explain it, then let them test themselves. Change no code.

1. **What and for whom.** Take the named files, the last change (`git diff`, `git log -3 -p`), or ask which part. Find out
   from the talk what the user knows already; when it is not clear, ask one question.
2. **Read the code itself,** not only its comments or what you remember. Run it once if you can.
3. **Explain from the outside in:**
   - what it is for, in one sentence without a technical word
   - one real example that goes through it from start to end, with the values at each step and `file:line`
   - the two or three ideas one must have to follow it, each with a picture from daily life or a small drawing in text
   - why it is built this way, and what the other way would have cost. When the reason is written nowhere, say that you
     are guessing.
   - where it breaks, and what one would touch for the most likely next change
4. **Stop here** and ask whether something is unclear, before the quiz.
5. **Quiz**, three to five questions, one at a time, from "what happens when" to "what would you change to". No question
   about names or line numbers. After each answer: what is right, what is missing, and the place in the code that shows it.
   When an answer is wrong, explain it in another way, not again in the same one.
6. **End** with what the user has now, and the one part to look at again.

Use the user's language and short sentences. When you find a mistake in the code on the way, say so; do not explain it away.
The user can stop the quiz at any time.
