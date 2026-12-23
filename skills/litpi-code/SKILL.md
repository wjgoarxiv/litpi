---
name: litpi-code
description: Write new code test first, with strict types. Use when the user types "lit code" or "lit tdd".
disable-model-invocation: true
---

# Code, test first

1. **Learn the project's way.** Read a file next to the one you will write, one test, and the settings of the type checker
   and linter. Use its test runner, names, error style and folder order.
2. **Write the list of behaviours** in plain words: input, result, errors. Order them from the simplest. Ask about a
   behaviour only when two readings give different results.
3. **One behaviour at a time:**
   - Write one test through the public function. Name it after the behaviour. Run it and see it fail for the right reason:
     a missing result, not a typing mistake.
   - Write the least code that passes. Run it.
   - Tidy up while the tests stay green. Then the next one.
4. **Types say what is allowed.** Make wrong states impossible to write where that is cheap. Check outside data (files,
   requests, arguments) once, at the edge, and trust the type inside. No `any`, cast or ignore comment to silence the
   checker; when one is really needed, a comment says why.
5. **Errors**: handle those that can happen here and that this code can do something about. Let the others go up with the
   facts that help to find them. Never catch and go on in silence.
6. **At the end** run the type checker, the linter and all tests, and read your own diff once: remove what no test and no
   behaviour needs.

Keep functions short enough to read in one look, and data separate from what reads files or the network, so that most
tests need no stand-ins. Test the edges with the real file system in a temporary folder.

Do not write options, layers or helpers for later. Do not change code that has nothing to do with the task.
