# Kinds of failure and where to look

| What you see | Often the cause | Look first at |
| --- | --- | --- |
| fails only sometimes | two things at once, time, random order, a shared file or port | run the test alone, then many copies side by side |
| passes alone, fails in the suite | another test leaves something behind | run halves of the suite before it |
| works here, fails on the build server | version, missing file in git, letter case in names, time zone, no screen | a fresh clone in an empty folder |
| works in the shell, not in the program | other PATH, other folder, missing variable, quoting | print the folder and the arguments the program really gets |
| hangs | waits for input, a lock, a child that never closes its output | what the process has open; run it with input closed |
| slow | the same work many times, a query per row, no index | measure with a profiler before changing anything |
| memory grows | a list or cache that is never emptied, a listener added again | two snapshots, and what grew between them |
| wrong number | rounding, units, time zone, off by one, text compared as text | the first value in the chain that is wrong |
| old behaviour after a change | cache, old build, another copy installed | which file is really loaded, by its full path |
| "not found" though it is there | working folder, link, invisible character in the name | list the name with its bytes |
| broken letters | bytes read with the wrong encoding, cut in the middle of a letter | the raw bytes at the first broken place |

**Reading a stack trace.** Find the first line that is in this project's code. The error is often one step earlier: who
made the bad value that this line was given?

**Two things at once.** Write the steps of both sides in two columns and look for a gap between a check and the act that
relies on it. A pause put into that gap makes the failure certain; use it in the test.

**When output changes the result**, time or order matters. Write to memory and print at the end.

Do not print the whole environment or settings that hold keys; print the one name you need, and never its secret value.
