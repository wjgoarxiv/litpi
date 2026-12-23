---
name: litpi-comprehend
description: Help the user really understand a piece of work, with a quiz. Use when the user types "lit explain".
disable-model-invocation: true
---

# Comprehend

The user should be able to change this work without you. Explain it so that they build a model of it, then let them test
themselves. Change no code. The usual failures: an explanation from memory of the session or from a diff, which
describes code that is no longer there; a lecture at the wrong level and length; a quiz about names and trivia; and "it
works" said after only reading.

Wrong skill? "Where are we?" is `lit recap`. "Is it correct?" is `lit review`. This one is for "I do not understand what
was built".

1. **Pin the scope.** If the user named files, a commit range, a branch or a question, go on. If you had to guess (a
   bare `lit explain`, or "explain this function"), derive the scope cheaply with `git status`, `git diff --stat`, `git
   log --oneline -10` and the plans in `plans/`, say it in a few lines, and wait for a yes:

   ```
   범위: 이번 세션의 미커밋 변경, 파일 9개 (+310줄)
   제외: docs/ (세션 전부터 바뀐 상태)
   예상: 주제 3~4개, 퀴즈 4문항
   이대로 진행할까요?
   ```

   Wrong scope costs the most, and silently. If two sentences in the chat would answer the question, give those and
   offer more.
2. **Find where the user stands.** What did they ask for (the plan, the goal file, their first message)? What were they
   told on the way? The gap is usually in what they never saw. Ask one question only when you cannot tell: "Which part
   lost you?" Start there, skip what they know, and mark background as "skip it if you know it".
3. **Read before you explain.** In this order: the diff and `git status` (uncommitted work counts, staged and not); the
   *current* content of every file you will quote, because a hunk shows what moved and not what the function is now; the
   plan or the handoff for the intent; any test output. Run it once with a small example if that is safe (nothing that
   deletes, sends or spends; use the project's tests or a copy in the temporary folder), and say "not run" when it is
   not. Then keep the three strengths apart in the words you use: "I ran it and saw ...", "from reading the code, it
   should ...", "I am guessing; no comment says why".
4. **Order by ideas, not by files.** Group the change into themes: one for a small change, three to five for a normal
   session, and for a huge one a map by area where you say what you compressed. Name each theme in the user's words ("a
   crashed save no longer leaves a half-written file", not "changes to `save.ts`"). Put the themes in an order where
   each is clear from the ones before it.
5. **For each theme, from the outside in**
   - what problem it solves, in a sentence without jargon
   - one concrete example that goes through the code from start to end, with the values at each step and the place
     (`file:symbol` or `file:line`). Use the same example in every theme, so the user builds one model and not five.
   - the idea as a picture: before and after, a pipeline or a timeline (`references/teaching.md`), or a daily-life
     comparison that says where it stops fitting
   - why it is built this way and what the other way would have cost; if the reason is written nowhere, say you are
     guessing
   - where it breaks, and what one would touch for the most likely next change
6. **Something to touch**, for behaviour that moves (a limit, an order, a retry): a tiny copy that the user can run and
   edit, labelled as a simplified copy. Skip it for a rename or a move. How: `references/teaching.md`.
7. **Pause** before the quiz and ask what is unclear. If the user wants no quiz, skip it.
8. **Quiz**, three to five questions, one at a time, from "what happens when" to "what would you change to": the
   question kinds, the feedback form and a worked example are in `references/quiz.md`. The quiz is a throttle, not a
   grade: the first question the user cannot answer shows where to slow down.
9. **End** with what the user can do now that they could not before, and the one part to read again.

Quote excerpts and not whole files: six lines that carry the idea beat sixty. Never draw a subsystem you did not read,
however likely it looks. When you find a mistake in the code on the way, say so and do not explain it away.

Answer in the user's language, in short sentences. Paths, commands, identifiers and error texts stay as they are.

The default is the chat. If the user wants to keep it, write the same order as Markdown to a file outside the work tree
(the temporary folder, or the path the user names), or offer `../litpi-wiki/SKILL.md` for the parts that will stay true.
Do not put it inside the project unasked, and do not commit it.

| The change | Shape |
| --- | --- |
| under about 200 lines, one to three files | one theme, one before-and-after, three questions |
| a normal session | three to five themes, two or three pictures, one thing to touch, five questions |
| an overnight run, many files | a map by area first, and the user chooses the depth; say what you compressed |

The aim is the shortest explanation after which the user can predict what the system does with a new input. A long text
that is skimmed teaches nothing.
