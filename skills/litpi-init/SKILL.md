---
name: litpi-init
description: Look over a project and write a short AGENTS.md for it. Use when the user types "lit init".
disable-model-invocation: true
---

# Init

Write the few facts an agent needs in this project and cannot see quickly. pi and oh-my-pi read `AGENTS.md` and
`CLAUDE.md` from the working folder upward in every session, so each line costs something every time.

A strong model goes wrong here in three ways. It fills the file with what every project has: a tree of folders, a
summary of the README, and conventions guessed from three files. It writes commands it never ran, copied from an old
README. It overwrites what people wrote by hand, or puts a file in every folder.

## Steps

1. **Read what exists.** `AGENTS.md` and `CLAUDE.md`, both. Improve them and keep the hand-written lines word for word.
   A line that is wrong (a command that fails, a file that is gone) is flagged to the user and fixed on their word, not
   dropped quietly. If both files exist with different facts, ask which is primary. If only `CLAUDE.md` exists, extend
   that one; both programs read it, and a second file with the same facts drifts.
2. **Look.** Where each fact is found and which source wins: `references/finding-facts.md`. In short: CI files and
   package scripts beat the README, and the lockfile names the package manager.
3. **Run the commands before you write them down:** build, test, one single test, lint. A command that fails gets
   written as a trap, with the way out, not as a command. Write `not tried` beside one you could not run. Skip anything
   that publishes, sends, deploys, deletes, or needs a secret. Do not install dependencies into a tree that has them
   already. Give a slow command a few minutes, then stop it and write `not tried (slow)`. If the project has no test or
   lint command, write that in one line; do not invent one.
4. **Write at most about 60 lines,** in this order. An existing file longer than that keeps its hand-written lines:
   propose cuts to the user and make none yourself.
   - what the project is, in one or two sentences, and its stack
   - the commands, including the one for a single test
   - where things are, only where the names do not say it
   - rules the code follows that no tool checks
   - traps: what fails first for a newcomer, and the way out
   - what needs the user's yes (push, release, migration, deploy)
5. **Cut.** A line stays only if it passes three tests: a capable newcomer who reads the repository for two minutes
   would still miss it; no tool fails loudly when it is broken; it is about this project. Then leave out what the README
   says well (link it), lists of files, wishes (`we should add more tests`), dates, names of people or tickets, paths of
   this computer, and anything secret.
6. **Large repository.** A folder gets its own short `AGENTS.md` only when it has commands, rules or hazards of its own
   that the parent cannot state. Propose the list of folders first and wait for the user's yes. The programs load files
   in the folders above the working folder and not those below, so the root file needs one line for each:
   `Before editing services/api/, read services/api/AGENTS.md`.
7. **Show the user the file.** Say which lines you are unsure of and which commands were not tried. Do not commit it.

A filled-in example with the reasons for what was left out: `references/example.md`.

## Read when needed

- `references/finding-facts.md`: where commands, versions and traps are found, the single-test form per test runner, and
  searches that turn up traps.
- `references/example.md`: a finished file for a small project, the lines that were cut, and the questions to ask of
  each line.
