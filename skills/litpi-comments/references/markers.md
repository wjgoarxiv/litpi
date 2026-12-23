# Comments that a tool reads

Removing one of these changes what the program does, what the linter says or what the build produces. Keep them. When
you cannot tell whether a comment is one, search the project's settings for its text before you delete it.

## By language

- **First line of any script**: `#!/usr/bin/env node`, `#!/bin/sh`. The operating system reads it when the file runs.
- **Python**: `# -*- coding: utf-8 -*-` (the interpreter), `# type: ignore[code]`, `# mypy:`, `# pyright:` (type
  checkers), `# noqa: E501`, `# pylint: disable=`, `# isort: skip` (linters), `# fmt: off` (the formatter),
  `# pragma: no cover` (coverage).
- **JavaScript and TypeScript**: `// eslint-disable-next-line`, `/* eslint-env */`, `// biome-ignore`,
  `// prettier-ignore`, `// @ts-ignore`, `// @ts-expect-error`, `// @ts-check`, `/// <reference types="..." />`,
  `/* istanbul ignore next */`, `/* c8 ignore next */`.
- **Bundlers, macros, test runners**: `/*#__PURE__*/` (the minifier drops an unused call),
  `/* webpackChunkName: "x" */`, `/** @jsx h */`, `/** @vitest-environment jsdom */`.
- **JSDoc in plain `.js`**: `@type`, `@param {T}`, `@typedef`, `@satisfies` give types to the checker when `checkJs` is
  on, and to editors.
- **Go**: `//go:build linux`, `//go:generate ...`, `//go:embed file` (all three are read by the toolchain),
  `//nolint:name`, `// Deprecated: ...` (shown by `go doc` and linters), `// Output:` in an example function (compared
  by `go test`).
- **Rust**: `// SAFETY:` above `unsafe` (a lint can require it), `// rustfmt::skip`, and doc comments `///` and `//!`,
  which `rustdoc` builds and `cargo test` runs as doc tests.
- **Java and Kotlin**: Javadoc and KDoc blocks (doc tools), `// NOSONAR` (static analysis).
- **C and C++**: `// NOLINT`, `/* fallthrough */` (the compiler warning and linters), `// clang-format off`.
- **Shell**: `# shellcheck disable=SC2086`, `# shellcheck source=file`.
- **SQL**: `-- name: GetUser :one` (sqlc reads it), `-- migrate:up` (a migration tool), `/*+ ... */` hints (the
  database).
- **YAML and config**: `# yaml-language-server: $schema=...` (editors), `# renovate:` (a bot), `# prettier-ignore`,
  `# trunk-ignore`.
- **Markdown and HTML**: `<!-- prettier-ignore -->`, `<!-- markdownlint-disable MD013 -->`, `<!-- toc -->`, and a block
  between `<!-- BEGIN GENERATED -->` and `<!-- END GENERATED -->` (a tool rewrites whatever sits between such markers).
- **Dockerfile**: `# syntax=docker/dockerfile:1` and `# escape=`, valid only on the first lines.
- **Any file**: licence headers, `SPDX-License-Identifier:`, `Copyright`, `@generated`, `DO NOT EDIT`.

## Rules of thumb

- A comment that starts with the name of a tool, or holds `disable`, `ignore`, `skip`, `expect`, `generated`, `pragma`,
  `noqa`, `nolint` or `fmt:`, is a directive until you show it is something else.
- `@ts-expect-error` fails the build once the line stops being an error; `@ts-ignore` stays silent. They are not
  interchangeable.
- A suppression with no reason is worth a note to the user ("`# noqa` on line 40, no reason given"). Taking it out makes
  the linter fail, which is more than a comments pass should do.
- Edit a block between generated markers by running the tool that writes it.
- A doc comment that a test runs (`doctest`, Rust doc tests, Go `Example` functions) holds code. Run those tests after
  you touch one.
- To check a guess: `git grep -n "<text>"` in the linter and build settings and scripts, or run the linter on the file
  before and after.
