---
name: litpi-brainstorm
description: Find many ideas or names, then score a short list. Use when the user types "lit brainstorm".
disable-model-invocation: true
---

# Brainstorm

First many different ideas without judging, then a hard, visible choice. Keep the two apart, because a filter that runs
while ideas are made keeps only ideas that look like the first one. Two other failures are common: a count reached with
reworded copies, and scores whose criteria were chosen after a favourite had appeared.

**Depth.** Pick it from the ask and say it in a line.

| Depth | For | Ideas | Lenses |
| --- | --- | --- | --- |
| Quick | a name, a title, a small choice | 10 to 12 | 4 |
| Normal | a feature, a direction, a way into a problem | about 20 | 5 or 6 |
| Wide | a strategy, a product, being stuck | 30 to 40 | 7 or more; with helpers `references/wide.md` |

1. **Frame.**
   - Turn the topic into a question the ideas answer: "Which name for a habit app for shift workers?", not "app names".
   - Collect the limits already given: audience, tone, budget, date, what is ruled out, what was tried. Read the project
     (README, existing names) before you ask the user anything it already answers.
   - Fix three to five criteria with weights that add up to 100 **now**, before an idea exists, so that they cannot bend
     towards a favourite. A hard limit is not a weight: an idea that breaks it is cut. Defaults by kind of ask:
     `references/scoring.md`.
   - Ask at most one question, and only when its answer changes which ideas are worth having. Otherwise write your
     assumption in one line. If you would need ten answers, this is an interview: `../litpi-interview/SKILL.md`.
2. **Diverge.** Reach the count before you cut anything; five ideas are the five most obvious ones.
   - Use at least four lenses (`references/lenses.md`) and write the lens beside each idea. When a lens gives nothing
     new after three or four ideas, change the lens instead of squeezing it.
   - Two ideas are different when they send the work another way or make another trade. "A playful name" and "a fun
     name" are one idea.
   - Always include: do nothing, the smallest version, buy or borrow it, use what already exists.
   - An idea that rests on a fact you have not checked is tagged `hypothesis`. Do not search to confirm it yet.
   - One line and a short handle for each idea. Depth comes after scoring, for the survivors.
   - Stop when the count and the lenses are done and two lens passes in a row give only variations.
3. **Cluster.** Merge ideas that send the work the same way, and name each cluster by the bet it makes. Keep the lone
   idea in a cluster of its own; it is often the one the user would not have found. Write three counts: raw, after
   merging, clusters. If merging removed more than half, the search was too narrow: run one more lens.
4. **Score** what is left, 1 to 5 per criterion with a reason of a few words, one criterion across all ideas at a time
   so that the scale stays the same. Show the arithmetic. Then move 10 points between the two heaviest weights, once
   each way, and see whether the leader changes; if it does, say so, because the user's priority decides then. Gaps
   under 0.3 are ties. The scale, the cut order and a worked table: `references/scoring.md`.
5. **Attack the top three.** How does each fail? Is there something like it already? Look it up when you can. What you
   did not check is marked `unchecked`, and an unchecked fact (a competitor lacks it, a name is free, how big the market
   is) is never written as if it were known.
6. **The short list**, three ideas and at most five. Each gets the same card: what it is, in a sentence the user could
   repeat; the two criteria where it wins; its main risk; the cheapest first test; what you give up by taking it;
   grounded or hypothesis, and for a hypothesis the fact to check. Keep one idea from a cluster other than the leader's.
   Keep the "do nothing" idea when it is within a tie of the leader, because that is the honest comparison.
7. **Recommend and ask.** Say which one you would take, in two sentences. It is advice and not a decision. Then ask one
   question: pick, combine, or widen (and name what was missing). A second widen is fine; a third means the question is
   really an interview.
8. **Hand off the pick**, and stop. Nothing is built here.

| The pick is | Offer |
| --- | --- |
| still vague: scope, checks or decisions are open | `lit interview` with the pick and the rejected ideas |
| concrete: the change and its checks are clear | `lit plan <the pick>` |
| blocked by a fact nobody checked | `lit research <that one question>` |
| chosen, but the user fears it will fail | `lit crucible <the pick>` |

**Names** have their own checks: `references/names.md`.

Reply in the user's language, with the short list and the one question on top. The raw ideas, the lens log and the
arithmetic stay out of the reply unless the user asks. For a long run keep them in `plans/brainstorm-<slug>.md`, without
`- [ ]` rows, because LitPi reads those as a plan.
