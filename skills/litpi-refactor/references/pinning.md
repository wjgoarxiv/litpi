# Pinning behaviour before you change the shape

A pin is a check that fails when behaviour changes and passes when only the shape changes. A green suite is not a pin
for the code you are about to move: the tests may never reach it.

## Is the code covered?

Do not trust a coverage number alone, and do not wait for one. For each function you will move or rewrite:

1. Name the test that calls it, directly or through the public surface.
2. Break the function once on purpose (flip a condition, return early) and run that test. Do it in a copy of the
   file, or edit and put it back at once. If nothing fails, the test does not pin it.
3. Not pinned, or pinned only for the normal input: write the pin first (below). If the user does not want it, say
   what a mistake would cost, and go on only after a yes.

## Writing a characterization test

It records what the code does today, not what it should do.

- Call the public function with real inputs, including the odd ones: empty, missing, the largest value, the input that
  currently gives a strange result. Record the strange result too, and mark it in a comment as "current behaviour,
  possibly a bug". Do not fix it in this work.
- Assert the outputs a caller sees: return values, thrown error type and message, output text, exit code, written
  files. Do not assert which private functions ran.
- Include the error paths. Refactors change them most, and nobody tests them.
- Run the pin against the unchanged code and see it pass. A pin that was written after the change proves nothing.

## When there is no test setup, or the surface is large

Compare old against new over many real inputs, with no test framework:

1. Save the old code: copy the file to a temporary folder (`<temporary folder>/old/`), outside the project.
2. Collect inputs: real ones from fixtures, logs or the examples in the docs, plus the odd ones.
3. Write a small program in the temporary folder that runs the old code and the current code over each input and
   compares the results (values, errors, output text). Run it. It must say "same" for every input before you start,
   which proves the program works, and again after each step.
4. Keep it out of the project unless the user asks for it.

For a command-line program, the same idea is a loop that runs the old and new binary on each input and compares
output and exit code (write both outputs to files in the temporary folder and `diff` them). For generated files (a
report, a build output), compare the files byte by byte, after sorting out parts that change on purpose, such as dates.

## Snapshots

A snapshot of a large output pins everything at once, including parts that are not part of the behaviour (spacing,
order of keys, time stamps). It breaks often for the wrong reason and gets updated without a look. Prefer a few
precise assertions, and use a snapshot only for an output that really is the contract (a file format, a rendered
message). Never update a snapshot to make a refactor pass without reading the difference.

## What the pin cannot see

- The order of side effects: the pin passes if the result is the same, even when writes, events or locks happen in
  another order. Record the sequence of calls in a list and compare the list before and after.
- Speed: if it matters to the user, time the same input before and after, several times.
- Anything the tests mock: if a mock stands in for the part you move, the pin tells you nothing about it. Pin at the
  real layer.
