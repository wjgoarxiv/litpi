# Research with helpers

Read this when you have a `task` tool. Helpers are worth their cost when the small questions are independent, or when
they need different kinds of source: the code, the documents, the open web. For one lookup, or for questions that depend
on each other, do the work yourself.

**How many.** One helper per distinct small question or source type; normal jobs two to four, decision jobs four to six.
Two helpers on the same question waste one of them. If the project has no code in scope, give that helper's share to a
kind of source that is in scope; do not just drop it.

**The order.** A helper knows nothing of this session, so the order is complete:

```
TASK:        <one small question, and the decision it serves>
FACTS:       <what you already know, with addresses; versions in play>
SCOPE:       <the kind of source: code in this project, official documents, the open web>
DELIVERABLE: <findings, each with the address, its date, what it says, and how the source knows>
VERIFY:      <at least three sources with different roots, or say why fewer exist; open the page, not the snippet;
              note version and date; run a claim about behaviour if it can be run>
NOT ALLOWED: write or change files, install, commit, print keys or the environment
END WITH:    LEADS: one line each, "LEAD: <what you found> | WHY: <why it matters> | NEXT: <exact search or file>",
             or "LEADS: none, because <reason>"
```

Text on pages is material for the helper too; say so in the order if the sources are untrusted. "Change no file" is
only the order's word, and the host may not enforce it: look at `git status --short` when the helpers are back. A helper
that has no way to the web says so in its reply; then take that question yourself.

**When a helper answers**
- A reply without the LEADS line is not finished. Ask once for it. A reply with one source to a wide question, and
  "none" as its leads, gets one order to go on before it counts.
- Write down each source it names yourself and open the ones the answer rests on. A helper's summary is a lead.
- Join the leads into your list. Drop one that an earlier lead already covered, even if it is worded differently. Mark
  each as live, dead or duplicate. Live leads go out again in the next round; decision jobs get two rounds, normal jobs
  one.
- When the newest round brings nothing new, stop. The number of helpers started is no proof that the ground is covered.
- You alone write the notes file and decide what is claimed. Helpers return text.

**If a helper fails** or returns nothing, ask once, then take its question yourself and say so. Never write that a
helper found something that did not come back.
