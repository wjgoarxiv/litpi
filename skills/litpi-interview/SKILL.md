---
name: litpi-interview
description: Clear up a vague request with a few good questions. Use when the user types "lit interview".
disable-model-invocation: true
---

# Interview

Find out what the user really wants before anyone builds it. Change no code.

1. **Look first.** Read the project for everything it can answer. Never ask what a file tells you.
2. **Write what you understood** in two sentences, and list what is unclear in these parts: the goal behind the request,
   what is out, limits (time, systems, style), what can be decided without the user, and how the user will see that it is
   right.
3. **Ask one question at a time,** about the part where a wrong guess costs most. Give two or three answers to choose from,
   with the one you would take and why. The user may answer in their own words.
4. **Go deeper, not wider.** When an answer is general ("fast", "simple"), ask for an example or a number. When two answers
   do not fit together, show both and ask.
5. **At least once, question the frame:** is there a simpler thing that solves the same problem? What if nothing is built?
6. **Stop** when a wrong guess in what is left would be cheap to change, when the user says it is enough, or after about
   eight questions.
7. **Write the result** and show it: goal, in scope, out of scope, limits, decisions already made, checks for "right", and
   guesses that are still open. Save it as `plans/<short-name>-request.md` if the user wants to keep it.

Then offer the next step: `lit plan <short-name>`. Do not start building.
