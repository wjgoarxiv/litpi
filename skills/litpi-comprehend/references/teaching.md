# Teaching tools

Read this when you build the explanation: the example, the pictures, and the thing to touch.

## One example for the whole explanation

Invent small, memorable data: three rows, two users, one broken record. Use it in every theme. The reader then deepens
one model. Real values from a real run are better than invented ones; if you ran it, use what you saw, and if you traced
it by reading, say "traced by reading".

Show the values at every step. "The function normalizes the input" teaches little; "`' Kim@Mail.com '` becomes
`'kim@mail.com'` here, and the broken record `'@'` is dropped here, at `validate.ts:40`" teaches the path.

## Pictures that fit most changes

Draw them as text, narrow enough not to wrap, or use a small table. If a picture needs more than about ten lines, it is
two pictures.

**Before and after.** The same picture twice, with only the changed part marked. Almost always the right first picture.

```
before:  save() -> write file directly      crash here -> half a file
after:   save() -> write file.tmp -> rename  crash here -> old file intact (a stray .tmp is left)
```

**A pipeline with the datum moving through.**

```
" Kim@Mail.com "  ->  trim  ->  lower-case  ->  validate  ->  store
                      "Kim@Mail.com"  "kim@mail.com"   ok        row 7
"@"                                                    -> dropped (no name before @)
```

**A timeline of state**, for anything that depends on order: a table with the step, what is true after it, and what a
crash here leaves behind.

| step | the file `data` | the file `data.tmp` | a crash here leaves |
| --- | --- | --- | --- |
| start | 12 lines | none | nothing to repair |
| write tmp | 12 lines | 13 lines, partly written | the old file, plus a stray tmp |
| rename | 13 lines | gone | the new file |

**A daily-life comparison** helps when the mechanism is the same. Say where it stops: "a queue at a counter works like
this buffer, but unlike people, items are never allowed to skip ahead". A comparison with no stated limit teaches a
false rule.

## Something to touch

A small copy of the changed logic, in the language of the project, that the user can run and edit. Rules:

- It takes only the logic that is the lesson, and no more than about 40 lines.
- It says what it leaves out: "a simplified copy of `src/net/retry.ts`; no jitter, no timeout".
- Its default values are the real ones, so that the first run shows true behaviour, and a change shows what else could
  be.
- It lives in the temporary folder, not in the project. Run it first and show the output you got.

Example, for a retry with growing waits:

```js
// backoff.mjs: a simplified copy of the timing in src/net/retry.ts (no jitter)
const [tries = 5, base = 200, cap = 5000] = process.argv.slice(2).map(Number);
let total = 0;
for (let i = 0; i < tries; i++) {
  const wait = Math.min(base * 2 ** i, cap);
  total += wait;
  console.log(`try ${i + 1}: wait ${wait} ms`);
}
console.log(`total wait ${total / 1000} s`);
```

`node backoff.mjs 5 200 5000` prints waits of 200, 400, 800, 1600 and 3200 ms, and a total of 6.2 s. Then say: "Try 8
tries or a cap of 1000, and tell me what you expect before you run it." The user's guess, then the result, is the
lesson.

When the logic needs a database, a network or a clock, replace that part with a plain list or number and say so. A copy
that is only roughly right on the dimension being taught is worse than none.

## When there is too much

For many files or an overnight run: first a map of areas, each with one sentence on its job and how the areas connect.
Then ask which area to open. Explain the chosen one fully and tell the user what you left out. Uniform coverage of
everything teaches nothing about anything.
