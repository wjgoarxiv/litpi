# Failing first, for each kind of change

The point of the first run is to see the check fail for the reason you are about to fix. Keep that output: you
compare it with the run after the change.

- **A bug.** The exact input that goes wrong, as a test if the project has a place for one, else as a command. It
  must show the symptom the user reported (the same message or value), and another error is the wrong red.
- **New behaviour.** A test through the public entry point. Add an empty stub first if the import would fail; the
  failure must be the assertion, "expected 5, got undefined".
- **A refactor.** A characterization test, written before and green on the old code. With no place for a test, save
  the output of the real command to a temp file now and compare after each step. It stays green at every step.
- **A test only, for behaviour that is already right.** There is no natural red. Break the code on purpose, in the
  one way the test names, as a temporary edit you never leave. See the test fail. Undo the edit and see it pass.
- **A setting, a build or an install script.** Run the command now and read how it fails. After the change run it
  again.
- **A page.** The page at a wide and a narrow size with the fault visible, saved as a picture.
- **Speed.** The same measurement before, five runs or more, with the spread.
- **A text: docs, a prompt, a skill, a README.** The wording is not behaviour, so write no test that looks for a
  phrase or counts words. Pin only what a program reads: a front matter field, a link that must exist, a JSON sample
  through its real parser, a quoted command that you run. Without such a thing, review the text by reading it and
  say that no test applies.

When there is no place for a test at all, the real thing captured failing is the red: the request that returns the
wrong body, the command with the wrong exit code.

## Is it red for the right reason?

Read the failure, not only the word "failed". These are wrong reasons:

- a syntax error, a missing import, a missing file or a typo in the test;
- the environment: no network, no key, a port in use, a stale build;
- a flaky test. Run the check twice; the failure must be the same both times.

## A check that cannot fail

Look for these before you trust a green:

- it asserts that a stand-in was called, or what the stand-in was told to answer;
- it pins a constant that you could change together with the code;
- the expected value is computed by the code under test;
- the fixture equals the default it is meant to override, so the code never has to do anything;
- it passes when you undo your change. When unsure, undo it once and run the check.

## Order inside a check

Red, then the smallest green, then the real thing. Write the code after the check, because once the code exists you
cannot tell whether the check would have failed. If you wrote code first, undo only your own edit (the user's
changes stay), run the check red, and make the change again.
