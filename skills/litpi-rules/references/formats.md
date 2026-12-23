# Where rules live

## What the two programs load

- **pi** loads `AGENTS.override.md`, `AGENTS.md` and `CLAUDE.md` from `~/.pi/agent/`, the working folder and each folder
  above it, whether or not the project is trusted. `--no-context-files` turns this off. The same files in folders below
  the working folder stay unloaded.
- **oh-my-pi** loads `AGENTS.md` and `CLAUDE.md`, walking up from the working folder, and also `.omp/RULES.md`. The same
  files in folders below the working folder stay unloaded.

Two facts follow. A session started at the repository root has the root rules and nothing from `packages/api/`. And
`--no-context-files` in pi means that even the root file is absent. If the user's rules seem ignored, check how the
session was started before you blame the model.

LitPi has no source that says either program reads `.cursor/rules/`, `.github/copilot-instructions.md` or
`.github/instructions/`. Read those yourself.

If `AGENTS.md` and `CLAUDE.md` both exist in one folder, it is not known whether a program takes the first or both. Read
both. If they differ, tell the user which one you followed and why.

## Other files that hold rules

- **`AGENTS.md`, `CLAUDE.md`:** prose rules for agents. They apply to their folder and below.
- **`.cursor/rules/*.mdc` (also `.md`):** front matter with `description`, `globs` and `alwaysApply`. A rule with
  `alwaysApply: true` applies always, one with `globs` to the files that match, one with only a `description` when the
  task fits it.
- **`.github/copilot-instructions.md`:** prose rules for the whole repository.
- **`.github/instructions/*.instructions.md`:** front matter `applyTo: "<glob>"`; the rule applies to files that match.
- **`CONTRIBUTING.md` and style guides in `docs/`:** written for people, and they bind agents too. They apply
  everywhere, unless a section names an area.
- **`.editorconfig`, `biome.json`, `.eslintrc*` or `eslint.config.*`, `.prettierrc*`, `ruff` and `mypy` in
  `pyproject.toml`, `rustfmt.toml`:** machine-checked style for their folder and below.
- **`.pre-commit-config.yaml`, `.husky/`, the CI workflow files:** what must pass before a merge.

The last two items hold rules that a tool already enforces. Follow them, run them, and do not copy them into prose.

## Globs

Patterns are relative to the project root unless the file says otherwise. `**` crosses folders and `*` does not. A
pattern like `*.ts` can mean "only in the root" in one tool and "anywhere" in another. When it matters and you cannot
check the tool's own documentation, test the rule against the one file you are about to change, and say how you read it.

## Reading a rule

- A rule that says "always" or "never" is a hard rule. "Prefer" and "usually" allow an exception with a reason: name the
  reason.
- A rule with a date or a version may be stale. Look at the code before you obey it.
- A rule in a lower folder that contradicts a higher one is normally a local exception; say that you took it as one.
- Skill files (`SKILL.md`) are not rules. They are read when someone calls them.
