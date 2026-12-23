# Wide brainstorm with helpers

Read this when the depth is Wide and you have a `task` tool. Wide asks many helpers for a few ideas each, each looking
through a different lens, and then merges and judges. Without a `task` tool, do the Wide row of the main file yourself
(30 to 40 ideas, seven or more lenses) and say that it was one head. Do not play fifty helpers and call it wide.

## Ask once before you launch

Ask the user how many idea helpers to run. Say what it means in plain terms: each helper is one more model run. One
helper per lens (14 in `lenses.md`) covers every lens once; a larger number gives more directions, with falling returns.
LitPi has no measured price for this, so give none. Launch only on one clear number from the user. "No", silence, two
numbers ("12 or 30?") or a doubt ("that's a lot") is not a yes: ask again once, then stop. Never launch more helpers
than the number named.

## The order for an idea helper

```
TASK:        Give up to five different ideas for <the question>. Think only; read no file and search nothing.
LIMITS:      <the limits and the audience the user gave>
LENS:        <one lens from lenses.md, as its question>
SEED:        <a second pressure, different per helper: "it must be doable in a day", "it uses no new code", "it is for
             someone who dislikes the current way", "it costs nothing">
ANSWER:      one line per idea: HANDLE | what it is | how it works | main risk | cheapest first test
```

Lens by number: helper `i` takes lens `i` modulo the number of lenses, and the seeds rotate separately, so that two
helpers with the same lens still differ. Do not tell a helper to judge, rank or choose; one set of criteria judges
everything later.

## Merging

Save the raw ideas in `plans/brainstorm-<slug>.md` (no `- [ ]` rows), as a list with the lens of each. Up to about 80
ideas you can cluster them yourself. For more, give each group of ten idea helpers' answers to a merge helper whose
order asks for: clusters named by their bet, the count in each, the lone ideas kept apart, and every merged pair named
so that you can check them. Then merge the merge results yourself.

## The judge

Use the criteria and weights that you fixed in step 1, and the scale of `scoring.md`: score the clusters, show the
arithmetic, run the sensitivity check, sort, and keep a top list of at most ten. You can do this yourself or give the
clusters and the criteria to one judge helper; in both cases check the arithmetic of the top three.

## Counts and failures

- A helper that returns nothing is failed. Count them and say it. If more than a quarter failed, say so before the list.
- Report counts that came back: how many helpers answered, how many ideas, how many clusters. Never report the planned
  ones.
- If the judge step fails, show the clusters unscored and say that scoring did not run.

The reply is the top list (rank, handle, score, one line), your recommendation, which ideas combine, and the one
question from step 7 of the main file.
