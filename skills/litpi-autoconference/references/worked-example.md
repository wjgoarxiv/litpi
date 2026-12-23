# A worked example

Read this once, to see how cruxes and the judge work. The project is invented.

**The decision.** "Should we rewrite the import module or refactor it in place?" The user's team has five people, a
release in three weeks, and an import module of 3,000 lines that nobody likes.

**The views.** The maintainer who answers the support mail; the engineer who must ship the new file format in three
weeks; the customer whose scripts call the import API. (A fourth view, "change nothing", was dropped: the engineer's
view already holds it.)

## Round one, in short

- The maintainer: rewrite. Evidence: 41 of the last 60 support tickets name the module; two bugs come from its shared
  state. Rests on: the old behaviour can be rebuilt from the tests. Would change: if the tests do not cover the quirks.
- The engineer: refactor. Evidence: the last rewrite in this team took eleven weeks against four planned. Rests on: the
  new format fits the old structure. Would change: if the format needs a second code path anyway.
- The customer: neither, unless the API stays the same. Evidence: 12 scripts in the public examples call three quirks of
  the old behaviour. Rests on: that those scripts are representative. Would change: a changelog the customers read.

## The cruxes

| Crux | Kind | What was done |
| --- | --- | --- |
| How many callers depend on the three quirks? | fact | searched code and public examples: 12 of 31. Settled |
| Do the tests cover the quirks? | fact | ran the coverage report: not covered. Settled |
| Does the new format fit the old structure? | forecast | engineer yes, maintainer no; neither tried. Open |
| The date, or the maintenance cost over a year? | value | the user's to answer; the answer gives both |

The first two cruxes were facts, so they were settled before round two. The views then argued from the same numbers,
which changed round two: the maintainer accepted that the quirks are not covered, and said the rewrite needs them pinned
by tests first.

## Round two, in short

The maintainer: ACCEPT (the tests are missing; position moves to "pin the quirks, then rewrite part by part"). The
engineer: NARROW (refactor works if the format fits; unknown until a spike). The customer: ACCEPT the part-by-part path,
REFUTE a big rewrite with evidence of 12 call sites.

## The judge

```
ANSWER:      Refactor in place, starting with tests that pin the three quirks. Do not rewrite as one piece.
SURE:        likely. Two facts were settled; one forecast (does the format fit) is open.
AGAINST:     the maintainer's case that the shared state cannot be repaired in place. It holds if the spike fails.
VALUES:      the date counts more than the maintenance cost over a year, because the release is fixed.
FLIP IT:     a one-day spike shows the new format needs its own code path. Then rewrite the import part by part, behind
             the same API, with the pinned tests as the guard.
```

If the user says that the yearly cost counts more than the date, the answer shifts: do the same pinning first, then plan
the part-by-part rewrite, and move the release. The conference gives the answer for both values because the choice
between them was never the helpers' to make.
