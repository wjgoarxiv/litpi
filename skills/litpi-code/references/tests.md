# Writing the tests

## The shape of a test

```
Given: the fixture and the starting state, written in the test
When:  one action
Then:  the one thing that changed because of it
```

- One action per test. Two actions are two tests. A test that needs a long setup is telling you the code has too many
  parts that must be set up together.
- Name it as a sentence about the behaviour: `refuses a date that does not exist`, not `test_parse_2`. When it fails,
  the name alone should say what broke.
- Call the public function, not a helper behind it. A test that breaks when you rename a private function checks the
  shape, not the behaviour.
- Check the result a caller sees (a value, a file, an exit code, a stored row), not that a stand-in was called. A test
  that fails when the code is rewritten and the behaviour stays the same is too tied to the code.
- Many inputs for one rule: a table (`test.each`, `pytest.mark.parametrize`, table-driven Go tests with `t.Run`). Each
  row gets its own name so a failure points at it.
- A bug report is a test first. It fails the way the report says, then the fix makes it pass.

## Which kind of stand-in

Take the first that works.

1. **The real thing**, when it can be built in a few milliseconds: plain values, pure functions, a class with no
   outside world.
2. **A small fake you write**: an in-memory store with the same interface as the real one. Give the fake its own test
   against the same cases as the real one, or it will drift.
3. **The real service in a sandbox**: a local database, a temporary folder, a local server on a free port. Slower and
   truthful. Use it for the layer that talks to that service.
4. **A fake at the wire**: a local server that answers like the remote one, in place of a mock of the SDK.
5. **A mock**, only for what you cannot run (the clock, randomness, a paid service). Mock the narrowest point, never a
   whole module. A mock that returns whatever the test wants proves nothing.

## What makes a test flaky, and the fix

| Source | Fix |
| --- | --- |
| the clock (`Date.now`, `time.time`) | pass the time in as an argument, or fake one clock for the test |
| randomness | pass a seed or the source in; assert a property, not a value |
| the file system | a new temporary folder per test, removed after (`t.TempDir()`, `tmp_path`, `fs.mkdtemp`) |
| a fixed port | ask the system for a free port and read it back |
| order of keys, sets, directory listing | sort before you compare |
| time zone and locale | set them in the test, or assert on a value that does not depend on them |
| a wait with `sleep` | wait for the condition with a limit, not for a number of seconds |
| tests that share state | each test builds its own; no test reads what another left |

## Async and concurrent code

- The test must wait for the result: `await`, return the promise, `async def` with a runner that supports it. A test
  that returns before the assertion runs passes whatever the code does.
- For a rejected promise or a thrown error, assert it with the framework's own form (`rejects`, `pytest.raises`,
  `assert.rejects`); `try`/`catch` with no `fail()` after the call passes when nothing throws.
- Concurrency: make the interleaving certain with a gate you control (a promise you resolve, a channel you send on)
  instead of hoping that a pause is long enough. Run such a test with the race detector where there is one.

## Tests for the edges

Pick the cases that fit this code: empty, one item, the limit and one past it, a missing file, bad input of the wrong
type, a name with a space or a non-English letter, the same action twice, a stop in the middle. A function that adds
two numbers needs none of them.

## When a test fails after green

If it fails for a reason you did not expect, do not edit the test until it passes. Find out whether the code or the
test is wrong. Changing an assertion to match new output is a decision about behaviour, so say it out loud.
