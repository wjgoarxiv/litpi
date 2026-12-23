# Checking claims

Read this for a decision-size job, for any claim the answer rests on, and when the user fixed the shape of the answer.

## The check for a claim that matters

Numbers, dates, laws, prices, market shares, causes and "X works with Y" need all five:

1. **Written narrowly.** "Foo 3.2 needs Node 20 or newer", not "Foo needs a recent Node". A claim that cannot be wrong
   cannot be checked.
2. **Two roots.** Two different organisations or authors, and neither copies the other. Two pages of one site count
   once.
3. **A first-hand source.** The standard, the filing, the dataset, the maintainer's own statement, the paper's own
   table. One first-hand source alone is enough for what only it can know (a project's licence file states its licence).
   Say that it is the exception.
4. **One counter-search**, which you ran and can name by its words. See `search-craft.md`.
5. **A date and a scope.** When it was seen, and for which version, country or period it holds.

A claim that fails any of them stays in the answer only as "likely" or "open", with the missing piece named. Do not
smooth it into a plain statement.

A filled example (the facts are invented, only the form is real):

```
Claim:   Foo 3.2 no longer runs on Node 18.
Sources: release notes of 3.2 (maintainer, first-hand, seen 2026-03-02); issue 4411 "crash on Node 18" (user, same
         week); blog post "Foo 3.2 upgrade" (copies the release notes, so it counts as the same root).
Counter: searched "Foo 3.2 Node 18 works" and "Foo 3.2 engines field": nothing against; package.json says node >=20.
Run:     npm install in a clean folder on Node 18 gives EBADENGINE only as a warning; the import still loads.
Verdict: partly. The maintainers state that 18 is unsupported; it still starts. Say "unsupported, not blocked".
```

The last line is the point of running it. Documents said "no longer runs"; the run showed "no longer supported".

## When sources disagree

Use these in order, and say which one decided:

1. A first-hand source beats a source that reports it.
2. For a fact that changes (price, version, office holder), the newer source wins if it is first-hand. For a fact about
   the past, the older one is closer to the event.
3. The narrower claim beats the broader one when they do not clash; they often do not.
4. A measurement beats an estimate. A number with a method beats one without.
5. If two first-hand sources disagree (the documentation against the code, two tables of one paper), run it. If you
   cannot, report both and name what would decide it.

Never average numbers that have different definitions. Convert first: unit, base ("of what?"), year, currency and year
of the currency. Percent and percentage points are different things. When you compute something, show the arithmetic.

## Claims about behaviour

Run them. Write down the command, the version and the system, the output, and a case that should fail if the claim were
false. A run that only shows the happy path proves little.

## Claims that cannot be run

Forecasts and causes: label them as inference, give the evidence they rest on, and name what would show them wrong. Do
not write "because" for a correlation.

## "Not found"

There are three different results, and they must not be mixed:

- **does not exist**: you checked the place where it would have to be (the registry, the law, the repository) and it is
  not there. Name the place.
- **not found**: you searched with these words in these places and found nothing. Name both.
- **not checked**: a way is left that you did not try. Name it.

## When the user fixed the shape of the answer

Examples: "five facts, one link each", "the differences between version 2 and 3 in these four areas", "one line per
section". Then:

1. Before searching, write each required category as its own slot. Split a compound category into the parts it needs.
2. A slot is filled by a claim, its source, the sentence in the source that supports it, and the date or version. More
   detail on a category that is filled never fills an empty one.
3. Take the named primary document first: the migration guide, not a blog about it; the official docs of the publisher,
   not a mirror, unless the mirror is the only first-hand copy and the user allows it.
4. A slot you cannot fill says "not found in <where you looked>". Do not put an adjacent fact in it.
5. Before you answer, count: lines, slots, links on the right line, hosts the user allowed, and that no number was added
   that no source gave. Keep the notes out of the answer when the shape forbids them.
