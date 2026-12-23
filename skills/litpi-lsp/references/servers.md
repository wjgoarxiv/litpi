# Language servers

Names and install lines drift. After any install, run `command -v <server>` and the server's `--version` or `--help`
before you rely on it. Every install here changes the computer: ask first (see the skill). A server started by hand
speaks over stdin and stdout and prints nothing useful in a terminal, so test it through the program's `lsp` tool or
through the project check.

- **TypeScript, JavaScript**. server (as started): `typescript-language-server --stdio`; install:
  `npm install -D typescript-language-server typescript`; what it needs: a `typescript` package it can find;
  `tsconfig.json` or `jsconfig.json` at the project root
- **Python**. server (as started): `pyright-langserver --stdio` (`pip install pyright`) or
  `basedpyright-langserver --stdio` (`pip install basedpyright`); install: pip, or `uv tool install`; what it needs: the
  project's virtual environment visible to it; settings in `pyrightconfig.json` or `pyproject.toml`
- **Python lint**. server (as started): `ruff server`; install: `pip install ruff`; note: it lints and formats and does
  not check types, so run it next to a type server
- **Go**. server (as started): `gopls`; install: `go install golang.org/x/tools/gopls@latest`; what it needs: `go.mod`
  at the root; `$(go env GOPATH)/bin` must be on `PATH`
- **Rust**. server (as started): `rust-analyzer`; install: `rustup component add rust-analyzer`; what it needs:
  `Cargo.toml` at the root; the first start indexes and stays silent for a while
- **C, C++**. server (as started): `clangd`; install: LLVM (`brew install llvm`, `apt install clangd`); what it needs:
  `compile_commands.json` at the root or in `build/`
- **Java**. server (as started): `jdtls`; install: `brew install jdtls`, or the Eclipse JDT LS release; what it needs: a
  JDK; a slow first start
- **Kotlin**. server (as started): `kotlin-lsp`; install: its project releases; what it needs: a JDK
- **C#**. server (as started): `csharp-ls`; install: `dotnet tool install -g csharp-ls`; what it needs: a `.sln` or
  `.csproj`; the .NET SDK
- **Swift**. server (as started): `sourcekit-lsp`; install: comes with Xcode or the Swift toolchain; what it needs:
  `Package.swift`
- **Ruby**. server (as started): `rubocop --lsp`; install: `gem install rubocop`; note: style and lint only
- **PHP**. server (as started): `intelephense --stdio`; install: `npm install -g intelephense`; what it needs:
  `composer.json` helps
- **Dart**. server (as started): `dart language-server` (its own `--help` names the protocol flag); install: comes with
  the Dart or Flutter SDK; what it needs: `pubspec.yaml`
- **Elixir**. server (as started): `elixir-ls`; install: the elixir-ls releases; what it needs: a compiled project
  (`mix compile`)
- **Zig**. server (as started): `zls`; install: the zls releases; what it needs: a zls version that matches the zig
  version
- **Lua**. server (as started): `lua-language-server`; install: `brew install lua-language-server`; what it needs: a
  `.luarc.json` for the runtime in use
- **Bash**. server (as started): `bash-language-server start`; install: `npm install -g bash-language-server`; what it
  needs: `shellcheck` on `PATH` for lint messages
- **YAML**. server (as started): `yaml-language-server --stdio`; install: `npm install -g yaml-language-server`; what it
  needs: a schema comment or setting, or it checks syntax only
- **Terraform**. server (as started): `terraform-ls serve`; install: `brew install hashicorp/tap/terraform-ls`; what it
  needs: `terraform init` done
- **Haskell**. server (as started): `haskell-language-server-wrapper --lsp`; install: `ghcup install hls`; what it
  needs: a project that builds with the matching `ghc`

## Choosing between two

- **Python:** the project's choice wins (look for `[tool.pyright]`, `[tool.mypy]`, `pyrightconfig.json`). With none,
  take `pyright`; use `ruff` next to it for lint.
- **TypeScript:** a project that uses Deno has its own server (`deno lsp`) and its own checker (`deno check`). A project
  that lints with Biome or ESLint gets those messages from `biome check` or `eslint` and not from the language server.

## Typical failures

- the server starts and says nothing about a file with an obvious error: wrong project root, the file is outside the
  config's `include`, or the server cannot find the language's own package
- every import is an error (`cannot find module`, `import could not be resolved`): dependencies are missing, or the
  Python environment is another one
- `command not found` right after an install: the install folder is not on `PATH` of this shell; open a new shell, or
  add the folder
- errors only in C or C++ includes: no `compile_commands.json`
- it worked yesterday: the language or the server was updated; compare versions with the project's pin
