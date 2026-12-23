# A worked run

Read this before the first run, to see where the decisions are hard. The project and the numbers are invented; the form
is the one to use.

**The request:** "make the CSV import faster". Nothing else was said.

## The agreement

```
NUMBER:     `bench/import.sh` prints the milliseconds for a fixed 200 MB file; lower is better; no target
GUARDS:     `npm test` (214 tests today) and `bench/same-output.sh` (output equals the output of commit a41c9e2)
MAY CHANGE: src/import/**
FROZEN:     bench/**, test/**, package.json
BUDGET:     20 tries, 2 hours
RUN CAP:    90 s (the start run takes about 40 s)
BRANCH:     tune/csv-import in ../csv-import-tune, commits yes
```

The user answered "ok, but no new packages". That went into the agreement as a line.

## The start

Five runs: 41.2, 40.6, 43.9, 40.9, 41.5 seconds. The median is 41.2 and the spread is 3.3 s, about 8 percent. The user
said that a gain under 10 percent is not worth the trouble, and the noise is 8 percent, so the smallest gain that counts
is 10 percent of the current best (4.1 s at the start). The data kept aside is the 20 MB sample file that the user keeps
in `bench/small.csv`.

## The table

| # | idea | why | result | kept? | learned |
| --- | --- | --- | --- | --- | --- |
| 0 | start | | 41.2 (median) | | |
| 1 | read in 1 MB chunks, not by line | profile: 38% in the line reader | 31.0 | yes, -25% | commit 7be2d10 |
| 2 | preallocate the row array | allocation shows in the profile | 30.4 | no | -2%, inside the noise |
| 3 | hand-written number parser | parsing is 20% | 27.3, then 30.0 | no | typo fixed, rerun; -12%, then -3%: luck |
| 4 | delete the 2nd validation pass | profile: 12% | 30.9, same output | yes | same speed, 40 lines fewer; c19a4f2 |
| 5 | cache parsed dates in a map | dates are 9% | 27.2, then 27.6 | no | -12%, -11%; 35 new lines, map grows |
| 6 | worker threads for the parse | 4 cores idle | 18.2 | yes, -41% | output equal; commit e2d7731 |

Every gain is against the current best (31.0 for row 3, 30.9 for row 5), not against the start. Row 3 shows the rule for
a gain of up to twice the smallest gain: one good run is not enough. Row 4 is a keep without
any speed gain, because it removes code. Row 5 beat the start twice but added a screenful of code and a memory risk that
no guard watches, so it went.

After row 6 the best is 18.2 s, under half the start, so the noise was measured again: three runs gave 18.2, 18.4 and
18.0, a spread of 0.4 s. The smallest gain that counts stays 10 percent of the current best, now 1.8 s.

## The end

The best state (e2d7731) against the start (a41c9e2), alternating, three runs each: start 41.3, 40.8, 41.9 s; best 18.5,
18.1, 18.9 s. On the 20 MB file: start 2.1 s, best 1.3 s, a smaller gain, which is expected because the startup of the
threads does not shrink with the file. The 214 tests still run, and the output equals the start's.

## The report to the user

```
Down from 41 s to 18 s on the 200 MB file (three runs each: 41.3-41.9 against 18.1-18.9) and from 2.1 s to 1.3 s on
the 20 MB file. Three changes were kept: chunked reading (-25%), removing the second validation pass (no speed
change, 40 lines less), and worker threads (-41%). Tried and dropped: preallocation, a hand-written number loop, a
date cache (see the table in plans/csv-import-tries.md). The branch is tune/csv-import; nothing is merged.
```
