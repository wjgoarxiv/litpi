---
name: litpi-lsp
description: See type and lint errors while editing and set the tools up. Use when the user types "lit lsp".
disable-model-invocation: true
---

# Type and lint errors

**What this program has.** If you have an `lsp` tool, use it: errors of a file, the definition of a name, its uses, rename.
If not, the project's own command gives the same errors for the whole project. LitPi adds no language server.

## While you edit

1. Before the first edit, get the errors that are there already and write down the number. They are not yours.
2. After each group of edits, look again. Fix new errors in the order of the files that others depend on: one wrong type
   often makes twenty errors.
3. Before you change a public name, ask for its uses, by the tool or by a search.
4. No error is not a proof that the code works. Run the tests as well.

## The command for a project

Look first at the scripts in the project's own settings and use those. Otherwise:

| Files | Check |
| --- | --- |
| `tsconfig.json` | `npx tsc --noEmit` |
| `pyproject.toml` with mypy, pyright or ruff | `mypy .`, `pyright`, `ruff check .` |
| `Cargo.toml` | `cargo check` |
| `go.mod` | `go vet ./...` |
| `Package.swift` | `swift build` |
| `CMakeLists.txt` | build in the existing build folder |

## Setting it up

1. Find out what is there: `command -v <server>`, the version, and whether the project pins one.
2. Name the missing program, where it comes from and what it changes on this computer. Ask one yes-or-no question. Do not
   install without a clear yes.
3. Prefer a development dependency of the project over a program for the whole computer.
4. Test it on a file with a mistake you made on purpose in a temporary copy: the error must appear. Then on a good file:
   no error. A server that starts but reports nothing is not working.
5. If it still fails, check the language version, the project folder it was started in, and the settings file it reads.
