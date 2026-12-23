# Finding the facts

## Where each fact is, and which source wins

- **how CI builds and tests**. look in: `.github/workflows/*`, `.gitlab-ci.yml`, `Jenkinsfile`, `.circleci/`; notes: the
  truth about "what must pass"; it beats the README
- **commands**. look in: `scripts` in `package.json`, `Makefile`, `justfile`, `Taskfile.yml`, `pyproject.toml` scripts;
  notes: a script name tells the habit: `check`, `typecheck`, `verify`
- **package manager**. look in: the lockfile: `pnpm-lock.yaml`, `yarn.lock`, `package-lock.json`, `bun.lock` or
  `bun.lockb`, `uv.lock`, `poetry.lock`; also `packageManager` in `package.json`; notes: the wrong manager can rewrite
  the lockfile or fail on `workspace:` links
- **language version**. look in: `.nvmrc`, `.node-version`, `engines`, `.python-version`, `.tool-versions`,
  `rust-toolchain.toml`, `go.mod`; notes: a version too old or new is a classic first failure
- **env variables**. look in: `.env.example`, `docker-compose.yml`, the CI `env:` block; notes: list names only; never
  copy values
- **services it needs**. look in: `docker-compose.yml`, test setup files; notes: a test that needs a database and has
  none often hangs, or skips silently
- **monorepo layout**. look in: `pnpm-workspace.yaml`, `workspaces` in `package.json`, `Cargo.toml` `[workspace]`,
  `go.work`; notes: commands run per package: find the filter form
- **generated code**. look in: headers (`DO NOT EDIT`, `@generated`), a `gen` or `codegen` script; notes: change the
  input, never the output
- **hooks before commit**. look in: `.husky/`, `.pre-commit-config.yaml`, `lefthook.yml`; notes: they can reject a
  commit; say what they run
- **style that tools enforce**. look in: `.editorconfig`, linter and formatter configs; notes: do not copy into prose;
  say only "run `<command>`"
- **the real shape of the code**. look in: `git ls-files`, the entry file, the tests folder; notes: read a few central
  files, not all
- **the team's habits**. look in: `git log --oneline -20`; notes: commit style, and what changed lately

Useful searches (each prints a lot on a big repository, so cut the output with `| head -40`):

```
git ls-files | sed 's/.*\.//' | sort | uniq -c | sort -rn | head
grep -rnE "DO NOT|NEVER EDIT|HACK|WORKAROUND" . --exclude-dir=node_modules --exclude-dir=.git | head -40
grep -rlE "DO NOT EDIT|@generated|auto-generated" . --exclude-dir=node_modules --exclude-dir=.git | head
```

## One test, by test runner

| Runner | One file | One test by name |
| --- | --- | --- |
| `node --test` | `node --test <file>` | `node --test --test-name-pattern="<name>" <file>` |
| Vitest | `npx vitest run <file>` | `npx vitest run <file> -t "<name>"` |
| Jest | `npx jest <file>` | `npx jest <file> -t "<name>"` |
| pytest | `pytest path/test_x.py` | `pytest path/test_x.py::test_name` |
| Cargo | `cargo test --test <file stem>` | `cargo test <name>`, `cargo test -p <crate> <name>` |
| Go | `go test ./pkg` | `go test ./pkg -run '^TestName$'` |
| Maven | | `mvn -q -Dtest=Class#method test` |
| Gradle | | `./gradlew test --tests 'Class.method'` |
| .NET | | `dotnet test --filter "FullyQualifiedName~Name"` |
| RSpec | `bundle exec rspec spec/x_spec.rb` | `bundle exec rspec spec/x_spec.rb:42` |

In a monorepo add the package filter (`pnpm --filter <name> exec ...`, `cargo -p`, `go test ./pkg/...`). Run it once and
write the form that worked.

## What counts as a trap

A trap is what costs a newcomer more than five minutes and leaves little trace. Look for:

- a test run that passes because tests were skipped (a missing variable, a missing service)
- a build that needs another package built first, or shows stale output
- a port, a path or a locale that a test expects
- a command that works only from the root, or only from one folder
- an order: generate, then build, then test
- a slow or flaky test and what to do about it
- files that must never be edited by hand, and files that must never be committed
- an action that touches shared things: migrations, a deploy, a publish

Write each as the symptom, then the way out: `web shows old code after a core change: build core first`.
