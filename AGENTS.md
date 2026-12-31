# Working on LitPi

LitPi is an add-on for two agent programs, pi and oh-my-pi. This page is for the agent or the person who changes it.

## Where things are

| Path | What it holds |
| --- | --- |
| `extensions/litpi.ts` | The one file both programs load. It picks the adapter. |
| `lib/pi.mjs`, `lib/omp.mjs` | The adapters. They turn the events of a program into calls of the core. `lib/shared.mjs` has what is the same in both. |
| `lib/native.mjs`, `lib/omp-nodes.mjs` | The card in the Tern terminal, made of oh-my-pi's own nodes. The facts and their words stay in `lib/card.mjs`. Only `omp-nodes.mjs` imports from oh-my-pi, and nothing else may load it at the start |
| `tern/`, `lib/pane.mjs`, `lib/tern.mjs` | The list of chats in Tern's sidebar: Tern's plugin that draws it, the file each session writes for it, and what puts it in and takes it out. `test/tern.test.mjs` plays it in the real Tern; `LITPI_TERN_SHOTS=<folder>` keeps the pictures |
| `lib/core.mjs` | The list of events and their answers. It knows no program. |
| `lib/workflow.mjs` | `lit` words, a running plan, the steps that wait, the end of a run |
| `lib/guard.mjs` | Whether a call passes, waits or is refused. `shell.mjs`, `parse.mjs`, `started.mjs` and `recipes.mjs` read commands and scripts for it. |
| `lib/undo.mjs`, `lib/state.mjs` | The copy for `lit undo`, and what is remembered per project under `~/.litpi` |
| `skills/litpi-*/` | One skill per `lit` word. `SKILL.md` is short; `references/` is read only when needed. |
| `agents/` | The review helper that oh-my-pi finds by itself. In pi, `lib/helpers.mjs` starts it. |
| `bin/litpi.mjs`, `lib/setup.mjs`, `lib/hosts.mjs` | The command for the terminal: install, update and uninstall by the programs' own commands |
| `lib/screens.mjs` | The installer's cards for a person at a terminal, drawn with the paint of `lib/card.mjs`. Without one the plain lines stay |
| `lib/extras.mjs` | The extra skills: fetched, copied, and noted in a receipt |
| `scripts/` | Checks, and `qa-*.mjs`: the real programs against a local stand-in model |

## Checks

```bash
npm run check   # tests, version, token scan, package list
bun test        # the same tests under Bun, 1.4.4 or newer
```

`check:pack` compares the package with the files git knows, so `git add` a new file first. `scripts/qa-*.mjs` need a folder
with both programs installed; the first lines of each say how to start it. `qa-live.mjs` uses a real model and costs money:
only the owner of the key starts it.

## Rules

- **No dependency and no install script.** Use `node:` modules that Bun has too. Nothing that only Bun has: pi runs on Node.
- **The core names no program.** What is true for only one of the two belongs into its adapter.
- **No name of another LitFamily product** in any file, not even in a test or a comment. The token scan fails on it.
- **Do not read `test/fixtures/suggest-held*.json`.** They measure the suggestions with prompts nobody tuned for. Tune on
  the `suggest-tune*.json` files. The test prints a score and no prompt; keep it that way.
- **A change of the guard starts with a failing case**, for the command that must wait and for a harmless one that looks
  like it. When it is unsure, the guard holds the call.
- **Tests never touch the real home.** Give them a temporary folder.
- **English and Korean say the same**: `README.md` and `README_ko-KR.md`, `docs/reference.md` and `docs/reference_ko-KR.md`.
- **No picture and no script of `scripts/` goes into the package.** `check-pack.mjs` holds the list and the size limit.
- New changes go under `## Unreleased` at the top of `CHANGELOG.md`, in words a user understands.
- Push, tag, publish and a new version number only after the maintainer's yes for that one step.
  [RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md) has the order.

`plans/`, `HANDOFF.md`, `evidence/` and `.lit*/` are notes of a working copy. Git ignores them.
