# TypeScript and JavaScript

Read the project's `tsconfig.json`, linter settings and test script first. These notes fill the gaps.

## The checker

- `"strict": true` is the base. It leaves out three flags that catch real bugs: `noUncheckedIndexedAccess` (an index
  read gives `T | undefined`), `exactOptionalPropertyTypes` (`{a?: string}` no longer takes an explicit `undefined`)
  and `noImplicitOverride`. Add `noFallthroughCasesInSwitch` and `verbatimModuleSyntax` for new projects. For an old
  project, turn a flag on in its own step, with the errors it shows, and ask first: it can mean hundreds of edits.
- The check is `tsc --noEmit` (or the project's script). A bundler such as esbuild or a runner such as `tsx` strips
  types and checks nothing, so a program that runs has not been type checked.
- In plain JavaScript files, `// @ts-check` plus JSDoc types gives the same checker on a small scale.

## Types that carry meaning

- Ids and units that are both `string` or `number` get distinct types:
  `type UserId = string & { readonly __brand: "UserId" }`, built in one function that checks the value.
- A union of cases with a tag, matched with `switch` and a final branch that cannot be reached:
  `default: { const unreachable: never = value; throw new Error(String(unreachable)); }`. Adding a case then breaks
  the build in every `switch` that missed it. Chains of `if` on a tag do not give this.
- `catch (error)` is `unknown` under `strict`. Narrow it (`error instanceof Error`) before you read `.message`;
  rethrow what you do not handle.
- `JSON.parse` and `response.json()` return `any`. Put the result in `unknown` and check it once. Use the schema
  library the project already has (zod, valibot and so on); without one, write a small function that returns the
  typed value or throws with the field name. Do not add a library for one check.
- `as` and a non-null `!` are promises to the checker with no proof behind them. `as const` and `satisfies` are fine.

## Traps

- `await` in a `forEach` callback does not wait. Use `for...of`, or `Promise.all` when the work may run together.
  A promise that is created and never awaited loses its error. The linter rule `no-floating-promises` finds them.
- `Promise.all` rejects on the first failure and leaves the others running; `Promise.allSettled` gives all results.
- `fetch` does not reject on a 404 or 500; check `response.ok`. It has no overall time limit; pass
  `AbortSignal.timeout(ms)`.
- `new Date("2024-01-05")` is UTC and `new Date("2024-01-05T00:00")` is local time. Keep dates as strings or
  timestamps until the last moment.
- `||` for a default when `0` or `""` are valid values (`??` keeps them). Money in whole cents, not floats.
- In ESM, a relative import needs its extension in the form the runtime expects: `./a.js` for a TypeScript file
  under most `tsc` setups, `./a.ts` where the runtime or `rewriteRelativeImportExtensions` allows it. Copy the
  neighbours.
- Code that must run in both pi and oh-my-pi, or in Node and Bun, uses only `node:` built-ins and `fetch`. A
  `Bun.` call or an import that only one runtime has breaks in the other.

## One extension for both pi and oh-my-pi

They can load the same file, but pass different things. Read the types of both installed versions. These differences
break without a word:

- Importing `pi-tui` throws in oh-my-pi. `ctx.ui.setWidget` with an array of strings works in both.
- To make the agent go on at the end of a turn: `agent_before_settle` in pi, `session_stop` in oh-my-pi.
- `input` answers `{ action: "handled" }` or `{ action: "transform", text }` in pi, `{ handled, text }` in oh-my-pi.
- `session_start` has a `reason` only in pi. `systemPrompt` is a string in pi and an array of strings in oh-my-pi.
- Changing the input of a `tool_call`: edit it in place in pi, return a new `input` in oh-my-pi.
- Tool names differ: `find` and `ls` in pi, `glob` in oh-my-pi. The `edit` tool takes other fields.

## Tests

Use what the project has (`node --test`, vitest, jest, `bun test`). `node --test` needs no dependency: files named
`*.test.js` or `*.test.mjs`, or inside a `test` folder, run, and `node:assert/strict` is enough. Await every async
test, and give each test a fresh temporary folder (`fs.mkdtemp(path.join(os.tmpdir(), "x-"))`).
