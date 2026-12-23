---
name: litpi-code
description: Write new code test first, with strict types. Use when the user types "lit code" or "lit tdd".
disable-model-invocation: true
---

# Code, test first

1. **Decide whether to write it.** Stop at the first yes: it does not need to exist; the standard library does it; the
   runtime or framework in use does it; a dependency already installed does it; one clear line does it. Only then write
   the least code that works. Keep what the task needs, however short the result gets: checks of outside data, handling
   that prevents lost data, security, accessibility, and the errors this code can really meet (network, parse, missing
   file). The same logic at two call sites is one small shared function.
2. **Learn the project's way.** Read a file next to the one you will write, one test, and the settings of the type
   checker and linter. Use its test runner, names, error style and folder order. Find the three commands you will run
   (types, lint, tests) in its scripts, and how to run one test file. Run the tests once before you start. A failure
   that is there already is not yours; write it down. With no test runner, use the language's own (`node --test`,
   `python3 -m unittest`, `go test`, `cargo test`) and ask before adding a dependency.
3. **Write the list of behaviours** in plain words: input, result, errors. Order them from the simplest. Ask about a
   behaviour only when two readings give different results.
4. **One behaviour at a time:**
   - Write one test through the public function, named after the behaviour. Run it and see it fail for the right
     reason: the result is missing or wrong, not a typing mistake, a missing import or a misspelt name. If it passes at
     once, it checks nothing new, so find out why before you go on.
   - Write the least code that passes. Returning a constant is allowed when one test cannot tell more; the next test
     is what forces the general code. Run it.
   - Break the new code in one place on purpose (flip a comparison, drop a branch). The test must fail. Put it back.
     This takes a minute and finds tests that cannot fail.
   - Tidy up while the tests stay green. Then the next behaviour.
5. **Types say what is allowed.** Make wrong states impossible to write where that is cheap: a union of the real cases
   instead of a flag and three optional fields; distinct types for ids and units that are both numbers. Check outside
   data (files, requests, arguments, `JSON.parse`) once, at the edge, and trust the type inside. Match every case of a
   union with no default branch, so that a new case breaks the build. No `any`, cast or ignore comment to silence the
   checker; when one is really needed, a comment says why.
6. **Errors**: handle those that can happen here and that this code can do something about. Let the others go up with
   the facts that help to find them (what was being done, to which input). Never catch and go on in silence. A message
   names the input that failed.
7. **At the end** run the type checker, the linter and all tests, and read your own diff once: remove what no test
   and no behaviour needs. A file that does two jobs, or runs past about 250 lines of code, gets split by what each
   part does before you add to it. Do not add `utils` or `helpers` files.

Read `references/tests.md` when you choose between a real object, a fake and a mock, when the code touches time,
randomness, files, the network or concurrency, and for the shape of a test.

When the project has no settings of its own for the language, or you start a new project, read the one file for that
language: `references/typescript.md`, `references/python.md`, `references/go.md` or `references/rust.md`. Project
settings win over these files. For another language, the project's own scripts and linter are the gate; do not carry
the rules of these four over by guess.

Keep functions short enough to read in one look, and data separate from what reads files or the network, so that most
tests need no stand-ins. Test the edges with the real file system in a temporary folder.

Do not write options, layers or helpers for later. Do not change code that has nothing to do with the task. If you
see a bug on the way, report it; a fix for it is its own test and its own step.
