---
name: litpi-lsp
description: See type and lint errors while editing and set the tools up. Use when the user types "lit lsp".
disable-model-invocation: true
---

# Type and lint errors

A strong model goes wrong here in three ways. It fixes, or blames itself for, errors that were there before it began,
and it trusts a quiet checker that looked at nothing. It silences errors with ignore comments and casts to get a green
result. In a setup it installs for the whole computer unasked, and calls a server working because it started.

## What this program has

If you have an `lsp` tool, read its description and use it for the errors of a file, the definition of a name, its uses,
and rename. pi has no such tool, and LitPi adds no language server. The project's own command gives the same errors for
the whole project, and you run that one at the end in any case. A server covers the files it knows; the command covers
what the project checks in CI.

## While you edit

1. **Baseline first.** Before the first edit run the check, save the output to a temporary file, and note the number of
   errors and which files carry them. They belong to the project. Leave them unless asked, and tell the user when they
   sit in a file you must change.
2. **Make sure the check sees your file.** A quiet result counts once you know the checker looked. For TypeScript,
   `npx tsc -p <config> --listFilesOnly` shows the files it reads. A root config with `"files": []` and `references`
   reads none; see `references/commands.md`. When unsure, put one obvious mistake in a temporary copy of the file and
   watch the error appear.
3. **Recheck after each group of edits.** Fix errors in the order that others depend on: definitions and types before
   their users. One wrong type often makes twenty errors, and the rest may go with it. Compare with the baseline by file
   and message, not by count: an edit can fix one error and add another.
4. **Fix the cause.** Skip `@ts-ignore`, `as any`, `# type: ignore`, `eslint-disable` and `#[allow(...)]` as ways to get
   green. If one is right (a known fault in a library's types), put the reason in a comment next to it and tell the
   user.
5. **Before you change a public name or a signature,** list its uses by the tool or `grep -rn`: tests, docs, generated
   code and strings count too. For one name with a clear definition use the server's rename. For a code shape use
   `../litpi-structural-search/SKILL.md`.
6. **Generated files:** find the generator and change its input. A file that says it is generated gets no hand edits.
7. **A green check shows the types agree.** Run the tests to see that the code works.

## Which command

Look at the project's own scripts first (`typecheck`, `lint`, `check` in `package.json`, a `Makefile`, the CI workflow).
What CI runs is what must pass. Otherwise:

| Files | Check |
| --- | --- |
| `tsconfig.json` | `npx tsc --noEmit -p tsconfig.json --pretty false` |
| `pyproject.toml` with mypy, pyright or ruff | `mypy .`, `pyright`, `ruff check .` |
| `Cargo.toml` | `cargo check --all-targets` |
| `go.mod` | `go build ./...` and `go vet ./...` |
| `Package.swift` | `swift build` |
| `CMakeLists.txt` | `cmake --build <the existing build folder>` |

Per-language traps, single-file checks, and how to read a flood of errors: `references/commands.md`.

## Setting up a server

1. **See what is there:** `command -v <server>`, its version, and whether the project pins one (look in
   `devDependencies`, `pyproject.toml`, `go.mod`).
2. **Ask before you install.** Name the missing program, where it comes from, and what it changes on this computer, then
   ask one yes-or-no question. Without a clear yes, install nothing. Prefer a development dependency of the project over
   a program for the whole computer. While a LitPi plan runs, an install for the whole computer is held for the user's
   yes anyway.
3. **Make the program use it.** With an `lsp` tool, ask it for the errors of a file and see what it reports. LitPi
   does not know where oh-my-pi lists its servers, so do not guess a settings file. Read what the tool says about its
   own settings, show the user the change you propose, and let them make it. LitPi also refuses edits under `.pi/` and
   `.omp/` while a plan runs. In pi stop at the project command.
4. **Prove it.** In a temporary copy put a mistake of your own: the error must appear. Then a good file: silence. A
   server that starts and reports nothing is broken.
5. **If it fails:** the version of the language, the folder it was started in (the project root, where `tsconfig.json`,
   `pyproject.toml` or `Cargo.toml` is), the settings file it reads, and for Python the virtual environment.

Server, install line and what each one needs per language: `references/servers.md`.

## Answer

Say what the check was, the baseline, what is new, and what you fixed. If a server was unavailable, say that the errors
come from the project command and which kinds of mistake that command misses.

## Read when needed

- `references/commands.md`: commands per language with their traps, one-file checks, reading many errors.
- `references/servers.md`: language servers, their install lines and requirements.
