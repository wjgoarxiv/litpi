# Checks per language

Use the project's own script when there is one. These are the plain commands and what goes wrong with each.

## Many errors at once

Save the output to a temporary file and group it before you read it. For `tsc --pretty false`, whose lines look like
`src/a.ts(12,5): error TS2322: ...`:

```
grep -o '^[^(]*' <file> | sort | uniq -c | sort -rn | head
```

Start with the file that others import. Fix the first error of a file, run the check again, and see how many are left.
Errors in a file you did not edit come from a type that you changed upstream, or from the baseline.

## TypeScript and JavaScript

- `npx tsc --noEmit -p tsconfig.json --pretty false`. `--pretty false` gives one error per line that you can search.
- **A root config that only points at others** (`"files": []` plus `"references"`) checks nothing. Run each referenced
  project: `npx tsc --noEmit -p packages/a/tsconfig.json`. `tsc -b` also works, and it can write build output into the
  folders named by `outDir`, so see `git status` after it.
- **Your file may be excluded.** Tests often have their own config (`tsconfig.test.json`). Check with
  `npx tsc -p <config> --listFilesOnly` and look for the path.
- **Plain `.js` and `.mjs` files** are checked only with `checkJs` in the config or `// @ts-check` in the file.
- One file: `npx eslint <file>`, `npx biome check <file>`. `biome check --write` and `eslint --fix` change files. Use
  them on files you own, and read the diff.
- Frameworks need their own checker: `vue-tsc --noEmit`, `svelte-check`, `astro check`. Plain `tsc` cannot read those
  files.
- No `tsconfig.json`: `node --check <file>` finds syntax errors only. Say that it is a syntax check.

## Python

- `pyright <file>` or `pyright`; `mypy <file>`; `ruff check <file>`. Ruff lints and does not check types; run it next to
  a type checker.
- A flood of `Import ... could not be resolved` means the checker uses the wrong interpreter. Run it from the project's
  environment, or point it there: `pyright --pythonpath <path to python>`, `mypy --python-executable <path>`, or
  `venvPath` and `venv` in `pyrightconfig.json`. Only then are the other errors worth reading.
- Missing stubs for a library (`types-...`) is an install. Ask before you add one.

## Rust, Go, C#, Swift

- Rust: `cargo check --all-targets` includes tests and examples. In a workspace add `--workspace`. Take the feature
  flags that CI uses; `--all-features` can fail on features that exclude each other. `cargo clippy --all-targets` if
  clippy is there.
- Go: `go build ./...` finds compile errors, `go vet ./...` finds suspicious code and compiles the tests. Use the
  build tags that CI uses (`-tags`).
- C#: `dotnet build`. Swift: `swift build`.

## Java and Kotlin, C and C++

- Maven: `mvn -q compile`. Gradle: `./gradlew compileJava` or `compileKotlin`. Use the wrapper the project ships.
- CMake: `cmake --build <build folder>` in the folder that exists already. Do not configure a new one in the source
  tree.

## Scripts and plain files

- Shell: `bash -n <file>` finds syntax errors, `shellcheck <file>` finds real mistakes if it is installed.
- Ruby: `ruby -c <file>` syntax only; `rubocop <file>` for style. PHP: `php -l <file>` syntax only.
- A syntax check is weak. When it is all you have, say so in the answer.

## When the check itself is the problem

- It takes minutes: run it on the changed files only, and the whole run once at the end.
- It passes locally and fails in CI: compare versions of the checker and of the language, and the config file CI uses.
- It reports an error in code you did not touch after you updated a dependency: that is a new baseline. Say so to the
  user and show the two outputs.
