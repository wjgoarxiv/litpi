# Measuring

Read this when the noise of the start runs is large, when the number is a score over a set of cases, or when you cannot
see how a number could be bent. The measuring is fixed once the start is measured, so get it right first.

## What a good measuring does

- The command prints one number that you can read without judgment.
- Run twice on the same state, it gives nearly the same number. If it does not, the spread is part of the result.
- It checks the work. A faster program that gives wrong output must score worse, so a correctness check belongs to the
  guards: compare the output with the output of the start commit.

## By kind of number

**A time.** Throw away the first run (caches, warm-up). Take five or more runs and use the median; for a tiny pure
computation the minimum is also fair, but use one of the two from the start to the end. Nothing else heavy may run on
the machine. A cache on disk or in memory that survives between runs makes later runs look faster: clear it between
runs, or measure cold and warm separately. Alternate start and candidate when comparing, because the machine drifts.

**A size** (bytes, lines, memory). It is exact, so the risk is not noise but cheating by removal: a smaller bundle that
lost a feature. The guard is the tests plus a count of the exported or visible parts.

**A score over cases** (accuracy, pass rate, a benchmark). The noise comes from the set being small. For a rate `p` over
`n` cases the standard error is about the square root of `p(1-p)/n`. With 100 cases and 80 percent, that is 4 points.
Two such rates measured on different cases differ by chance with about 6 points of error, so a gap under about 11 points
is not a result. When both versions run the same cases, only the cases that flipped carry information. Count `a`, cases
that went wrong to right, and `b`, right to wrong. Roughly the one-sided 5 percent bar of a sign test:

| flips in total | `a` must be at least |
| --- | --- |
| 6 | 6 (and `b` is 0) |
| 9 | 8 |
| 10 | 9 |
| 12 | 10 |
| 20 | 15 |

Below that, it is luck. A model that answers with a sampling temperature or a judge that is itself a model adds its own
noise: repeat the start run three times to see how much, and fix the seed where the program lets you.

**An error count** (type errors, lint warnings, failing tests). It is exact. Fix one root cause per try and recount from
scratch; a fix that creates errors of another kind counts by the net number. The usual cheat is silence: an ignore
comment, a cast to any type, a lowered lint level, a deleted test. The guards are: the tests pass, the number of tests
did not fall, and the settings files are unchanged.

**A judged score** (a model rates the text). Freeze the judge's prompt and model, rate blind to which version wrote the
text, and repeat to see the spread. A judge can be flattered: the work may learn what it likes. Check a few outputs by
reading them.

## Where each kind gets bent

| Kind | Typical bending | The guard that catches it |
| --- | --- | --- |
| time | skips work, caches across runs, a smaller input | same output as the start; cold run too |
| size | drops features or assets | tests; list of visible parts |
| score | the test cases leak into the work; hard-coded answers | the data kept aside |
| error count | silencing, deleting | test count; settings unchanged |
| judged score | writing for the judge | read samples; a second judge |

If you notice that a gain came from one of these, discard the try and write down which one, so no later try repeats it.
