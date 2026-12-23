# Turning a wish into rows

A row is good when two people running its check get the same answer, and when it can fail today. Write the check
first, then the words of the row.

- **"Make it faster."** The report page renders in under 800 ms, median of five runs on this machine. Baseline today:
  2.1 s (five runs: 2.0 to 2.3 s).
- **"Make it secure."** `grep -rn "eval(" src` prints nothing; a request with a `../` path returns 400 (`curl -i`
  shows the status); the project's own dependency audit lists no high finding.
- **"The migration is safe."** On a copy of the data, `migrate` runs twice and the second run changes 0 rows; the row
  counts before and after match.
- **"Clean up the code."** `npm run lint` exits 0 and the diff adds no lint-disable comment; the public API list in
  `docs/api.md` is unchanged.
- **"It works on small screens."** At 390 px wide the menu opens and nothing runs past the right edge
  (`../../litpi-browser/SKILL.md`); a screenshot is saved.
- **"The docs are right."** Each command of the quick start, run in an empty folder, exits 0; every relative link in
  `README.md` points at a file that exists.
- **"Nothing else breaks"** (a guard row). `npm test` exits 0 with at least as many tests as today (today: 212).

## Setting the number

- Measure first. Run the check on today's code and write the result in the row. A threshold without a baseline is a
  guess.
- A number needs a spread. Run the measurement five times and compare medians. A difference smaller than the spread
  proves nothing, so set the limit with a margin larger than that.
- Count the thing itself: rows changed, requests answered, bytes written.
- Some goals have a part nobody can measure (taste, "feels clean"). That part is a row only the user can settle:
  `BLOCKED: the user says whether the new layout reads well`. Say so in the sentence. A number that only pretends to
  measure it misleads.

## When a check goes stale

A proof line says what it was seen on. Work done after it can break the row. Before you call the goal reached, ask of
each row: did anything it depends on change since its proof? If the check is cheap, run it again. If it takes
minutes, run it again when the files it reads changed.

## The report of a bare `lit goal`

Short, worst first, in the user's language:

```
Goal: the export opens in a spreadsheet with the right letters.   Not reached: 3 of 5 rows proven.

Open   2. A file with Korean names opens correctly in LibreOffice. The check ran and failed: the name shows ?????.
Waits  4. The user says whether the file name may contain spaces.
Proven 1, 3 (now, at 4fa2c1)   5. Guard: npm test exits 0 (212 tests).

The checks do not cover Excel itself: only LibreOffice was available.
```

Each line gives the row, the state and the reason. "Proven" carries the commit it was seen on when it was run now,
or the date of its older proof line.
