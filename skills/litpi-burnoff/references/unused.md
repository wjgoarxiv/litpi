# Proving that code is unused

A search for the name that finds nothing proves little. Code is reached by a name in a string, a file name, a decorator,
a config key, or a caller in another repository. Prove it for the kind of thing you want to delete.

## By kind

- **A local variable, a parameter, an import, a private function** (not exported, not called by string): the compiler or
  linter that reports it as unused is enough. TypeScript `noUnusedLocals`, ESLint `no-unused-vars`, Python `ruff` rules
  F401 and F841 or `pyflakes`, Go (the compiler refuses unused imports and variables), Rust `dead_code`. Run that tool,
  remove what it names, run it again.
- **An exported function or class in an application** (nobody installs it as a library): search the whole repository,
  tests included, for the name and for its forms in strings (`"name"`, `'name'`, a prefix plus a variable). Search
  config and templates too. No hit anywhere: it is a candidate.
- **An exported name in a package or library** that others install: you cannot prove it. Keep it and list it.
- **A file**: nothing imports it, and it is not an entry point, a script named in the package settings or a build file,
  a test, a migration, or a file a framework picks up by its folder or name (routes, pages, plugins, commands,
  fixtures). `git log -1 --format=%cd -- <file>` shows how new it is; a file added last week may be work in progress.
- **A branch** (`if (false)`, `if (LEGACY)`, a flag): find where the flag is set in every environment: code, config,
  deployment files. A flag that is read from an environment variable cannot be proved dead from the repository.
- **A parameter or option**: all callers pass the same value, and nobody outside passes it. For a public function,
  keep it.
- **A dependency in the manifest**: search for imports of it and for use by name in scripts and config. Build tools
  and plugins are loaded by name from a config file, so look there first. Removing a dependency is its own step and
  changes the lock file; ask.

## Ways code is reached that a name search misses

- A string that is built (`"handle_" + kind`), `getattr`, `Reflect`, `require(path)` with a variable, `import()` with a
  variable, `eval`.
- Decorators and registries: a route, a signal handler, a command, a test, a plugin that registers itself when loaded.
- A name written in `package.json` (`main`, `exports`, `bin`, `scripts`), a Makefile, a CI file, a Dockerfile.
- A field name that is written to a database, a file or a network message: renaming or removing the code changes the
  data format.
- Serialization and templates: a class read by field name, a method called from a template.
- Code in another repository that depends on this one.

## Before you delete more than a few things

Write the list first:

```
candidate           | searched                               | found       | action
src/old/format.js   | name, "format", config, scripts, docs  | nothing     | delete file
lib.parseLegacy()   | name, strings, tests, docs             | 1 in tests  | delete both
export slugify()    | package exports, README                | public API  | keep, ask
```

Delete a row only when "found" is empty or only another thing you are deleting. Then run the tests, the type checker and
the build, and search for the names again.

## What the test run proves

Green tests after a deletion prove that no test used it. They do not prove the rest of the program does. Run the real
program once through the paths that touch the area (start it, call it, build it) before you say done.
