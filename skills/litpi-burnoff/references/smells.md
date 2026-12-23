# Padding, and what only looks like it

Padding costs the reader time and hides the lines that matter. The hard part is telling it from code that carries
weight. For each kind: how to notice it, when it goes, when it stays.

## A check that cannot fire

Notice: `if (x == null)` on a value the signature says is never null; `isinstance` on a typed parameter; a default for a
required argument; the same check in the caller and in the function it calls.

Goes when you can name the guarantee and where it is enforced: a strict type checker on data that stays inside the
program, a validation at the entrance, a database constraint, a parser that returns a typed value.

Stays when the guarantee is only a type annotation and the data comes from outside (a request, a file, `JSON.parse`, an
environment variable, another service): TypeScript types and Python annotations do not exist when the program runs. If
outside data reaches the function, the check does work, even if it sits in the wrong function. Keep it, and list as a
question that it may belong at the boundary; moving it changes behaviour, so it is the user's call.

## A `try` that only passes the error on

```js
try { return await save(order); } catch (error) { console.log(error); throw error; }
```

Goes when it only logs and rethrows (the caller logs, and now it is logged twice), or when it swallows the error and
returns a default that hides the failure.

Stays when it adds what the caller cannot know
(`throw new Error("saving order " + order.id, { cause: error })`), when it cleans up (`finally`), when it converts the
error into the type the caller expects, and at the top of a program or a request, where something has to catch
everything and report.

## A wrapper or a layer

Notice: a function whose body is one call with the same arguments; a class with one method; an interface with one
implementation; a factory that calls `new`.

Goes when it adds no name worth having, no policy and no seam, and has one caller.

Stays when tests replace it, when it hides an outside service so that the rest of the code does not name it, when it
is a public name, or when it adapts an awkward interface once instead of at every call.

## Copies

Goes when three or more copies exist and change for the same reason: one named function.

Stays when two blocks look alike but serve different needs and would drift apart (two forms that happen to share fields,
two reports). Joining them makes every future change a branch on a flag. Two copies are usually cheaper than a wrong
abstraction.

## Deep nesting

Goes: `if (a) { if (b) { work } }` becomes `if (!a) return; if (!b) return; work`. Check what runs after the block
(a `finally`, code below it) and what the early return skips. A guard clause skips the code below it.

Stays: a nest that mirrors a real hierarchy, and a long function that reads top to bottom and is easy to follow. A
nested ternary becomes `if` and `else`; nothing more is needed.

## A hand-made version of a library function

Goes when the language, the standard library or an installed dependency does it, and both give the same result on the
odd inputs: empty, a single item, `null`, unicode, equal items in a sort, a leap day. Run both on those before you
swap. `structuredClone` throws on a function, `Array.prototype.flat()` flattens one level, a hand-made `sort` may
differ on equal items. Do not add a new dependency for it.

## Logging

Goes: `console.log("here")`, `print(x)` left from debugging, the log that repeats the one in the caller.
Stays: logs that name an event someone needs (a failure, a start, an audit entry), and anything the project's logging
rules call for.

## Tests that check nothing

Notice: no assertion; an assertion that only checks that a stand-in was called; `expect(true)`; a snapshot of an empty
value. Show it: break the code under test in a copy, and the test still passes. Then it goes, and you say which one.
Never delete a test because it fails after your change: that is the cleanup being wrong.

## Comments and docs

Comments only: `../../litpi-comments/SKILL.md` has the rules. In this pass remove the ones that repeat the code, and
leave comments that say why, and doc comments that are read by tools or give a public function's units, errors or
limits.

## An example

Before:

```js
// Get the user name
async function getUserName(id) {
  try {
    if (id === undefined || id === null) return null;
    const user = await fetchUser(id);
    if (user) { if (user.name) { return user.name; } else { return null; } } else { return null; }
  } catch (e) {
    console.log(e);
    throw e;
  }
}
```

After:

```js
async function getUserName(id) {
  if (id == null) return null;
  const user = await fetchUser(id);
  return user?.name || null;
}
```

`|| null` and not `?? null`: the old code returned `null` for an empty name, and `??` would return `""`. A cleanup that
changes the result for one input is a bug, so the pin includes a user whose name is `""`.

What was checked before the `id` guard was judged: the three callers. Two pass a string from the database. The third,
`routes/profile.js`, passes `req.query.id`, which can be missing, and gets `null` today. So the guard stays, and the
report lists a question: "the missing-id check may belong in the route". The `try` only logged and rethrew, the
comment repeated the name, and the nested `if`s returned `null` in three places. Those went, and a test for
`getUserName(undefined)` pinned the result first.
