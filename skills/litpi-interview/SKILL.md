---
name: litpi-interview
description: Clear up a vague request with a few good questions. Use when the user types "lit interview".
disable-model-invocation: true
---

# Interview

Find out what the user really wants before anyone builds it. Change no code. Three mistakes are common: asking what a
file would have told you, taking a vague answer ("fast", "simple", "like the other one") and moving on to the next
topic, and ending with a tidy summary in which nobody wrote down what is out of scope and what the builder may decide
alone.

Skip the interview when the request already names the files and the check, or when the user says to just do it. Then
state your assumptions in three lines and go on.

1. **Look first.** Read what can answer: README, `AGENTS.md`, `git log --oneline -20`, the folder layout, the code the
   request names, its tests, any open plan in `plans/`. Write down what you found with its place. This turns later
   questions into cheap confirmations: "I found that login uses cookie sessions in `auth/session.ts`. Should the change
   follow that?" For a new project, say that nothing exists yet.
2. **Say what you understood** in two sentences, and judge each part as clear, partial or open:
   - *intent*: the problem behind the request
   - *outcome*: what is true afterwards
   - *scope*: how far it goes
   - *non-goals*: what is out
   - *decision rights*: what you may decide alone, and what you must ask first
   - *limits*: time, systems, style, money
   - *success*: how the user will see that it is right
   - *context*: what exists already (from step 1)

   Give no score like "ambiguity 37 percent": you cannot measure it, and three words are honest enough.
3. **One question at a time**, about the part where a wrong guess costs most. Intent and outcome come before details.
   Give two or three answers to choose from, mark the one you would take and say why, and let the user answer in their
   own words. If you have an `ask` tool, use it; otherwise ask in plain text. A question must be answerable in a
   sentence.
4. **Press on each answer** before you leave its thread. In this order: an example or a counter-example; the assumption
   under it; a boundary or a trade-off ("what would you not do, or put off?"); the cause behind a symptom. Stay on a
   thread until it is one layer deeper. A tour through all eight parts, one question each, is not progress. Words that
   need pressure, and questions for them: `references/questions.md`. When the user does not know ("모르겠어요", "아무거나"),
   press once more with a concrete case. If they still do not know, take your own pick, say it, and write it under
   "Assumed, not confirmed"; a third push only teaches them to say yes.
5. **Use three moves, each once, when its sign appears.**
   - *Contrarian*, when an answer stands on an assumption nobody tested: "What if that is not so?"
   - *Smallest version*, when the scope grows faster than the outcome gets clear: "What is the smallest thing that would
     still be worth having?"
   - *Root cause*, when answers keep describing symptoms, or three questions in a row changed nothing: "If this were
     solved, what would be different on Monday?" And once, question the frame: is there a simpler thing that solves the
     same problem, or is it better to build nothing?
6. **Four gates before you stop**, however clear it feels: the non-goals are written; the decision rights are written;
   one earlier answer was revisited under pressure; there is at least one check with a yes-or-no answer or a number.
7. **Stop** when the gates are met and a wrong guess in what is left would be cheap to change; or when the user says it
   is enough; or after about ten questions (offer to go on for a large or risky request, up to about twenty). When the
   user stops early, still write the result, and list what stayed open as residual risk. Do not offer to stop before the
   first pressure round.
8. **Write the result and show it**, in the user's language:

   ```
   # <name>: request
   Why: <the intent in a sentence or two>
   Outcome: <what is true afterwards>
   In scope: ...
   Out of scope: ...
   You may decide alone: ...
   Ask first: ...
   Limits: ...
   Checks: <each with a command, an observation or a number>
   Found: <facts with their place: file, line, command>
   Assumed, not confirmed: ...
   Open: <what is left and what it could cost>
   ```

   Keep it under a page. Write no `- [ ]` rows in it; LitPi reads those as a plan. Save it as
   `plans/<short-name>-request.md` when the user wants to keep it.

Then offer the next step, `lit plan <short-name>`, and carry the non-goals, the decision rights and the checks into the
plan unchanged. Do not start building. If the user wants something else first, say what stays open.

A worked interview in Korean, with what each question uncovered: `references/questions.md`.
