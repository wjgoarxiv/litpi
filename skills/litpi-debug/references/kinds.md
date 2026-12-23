# Kinds of failure and where to look

Each line: what you see, what it often is, and where to look first.

- **fails only sometimes**: two things at once, time, random order, a shared file or port. Run the test alone, then
  many copies side by side.
- **passes alone, fails in the suite**: another test leaves something behind. Run halves of the suite before it until
  one half is enough to fail, then halve again.
- **works here, fails on the build server**: version, a file missing from git, letter case in names, time zone, no
  screen, a cold cache. Use a fresh clone in an empty folder.
- **works in the shell, not in the program**: other PATH, other folder, missing variable, quoting. Print the folder
  and the arguments the program really gets.
- **hangs**: waits for input, a lock, a child that never closes its output. See what the process has open; run it
  with its input closed.
- **old behaviour after a change**: cache, old build, another copy installed. Find which file is really loaded, by
  its full path.
- **"not found" though it is there**: working folder, link, an invisible character in the name. List the name with
  its bytes.
- **broken letters**: bytes read with the wrong encoding, or cut in the middle of a letter. Look at the raw bytes at
  the first broken place.
- **fails with prints, passes without (or the reverse)**: timing, buffering, a value that your print forces. Write to
  memory and print at the end.
- **fails only on one date or hour**: time zone, the day the clocks change, month end, midnight, leap day. Run with
  the clock set, or the date passed in.
- **fails only on one machine**: locale, line endings, a path with a space, a case-insensitive disk, another CPU.
  Run the same input with the settings of both.
- **fails only with big input**: a limit (argument length, buffer, timeout, memory) or a quadratic loop. Halve the
  input until it passes, and read the limit.
- **fails only in release or optimized builds**: an overflow that wraps instead of stopping, a variable never set,
  undefined behaviour. Run the same input in the debug build.
- **fails after a dependency update**: a changed default, a removed feature, a lock file that moved. Read the
  `git diff` of the lock file and the dependency's changelog.

## Failures that report success

Often the real bug is that nothing said so. If the output is too fast, too empty or too clean, suspect one of these
first.

- **exit code 0 and an error in the output**: a wrapper or `|| true` ate the status. In a pipe the status is the last
  command's; `set -o pipefail` changes that.
- **HTTP 200 with an empty body or an error field**: the server wrapped a failure in a normal answer.
- **"0 tests", "no tests to run", or pytest exit code 5**: nothing ran. The filter or the path matched nothing.
- **a green test that never reaches its assertion**: an async test that returns early, a callback never called, a
  loop over an empty list.
- **a promise rejection with no message**: a missing `await`, or `.catch(() => {})`.
- **`except: pass`, an empty `catch`, `contextlib.suppress`**: the error was thrown and discarded. Make it loud, find
  it, and restore the code afterwards.
- **a task started and never awaited**: its error is lost, or shows up only when the task is collected.
- **a default returned when a lookup fails**: `get(key)` gives `None`, `?? ""`, `|| 0`. The wrong value flows on.
- **a retry that finally works**: the first failure was real. Find out why it failed.
- **a logger with no handler**: "logged" and written nowhere.

## Reading a stack trace

Find the first line that is in this project's code. The error is often one step earlier: who made the bad value that
this line was given? Where a trace holds several errors, find the root one. Java prints "Caused by" below the top
error, so the root is at the bottom. Python prints the first error first, so the root is at the top, and the error
that stopped the program comes last. Read the order once for the language you are in.

## Two things at once

Write the steps of both sides in two columns and look for a gap between a check and the act that relies on it. A pause
put into that gap makes the failure certain; use it in the test, then take the pause out when the fix is in.
