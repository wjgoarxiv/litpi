---
name: litpi-init
description: Look over a project and write a short AGENTS.md for it. Use when the user types "lit init".
disable-model-invocation: true
---

# Init

Write the few facts an agent needs in this project and cannot see quickly. The file is read in every session, so each line
costs something every time.

1. If `AGENTS.md` or `CLAUDE.md` exists, read it. Improve it; do not replace it. Keep what people wrote by hand.
2. Look: the README, the settings of the packages, the build server's files, the folders two levels deep, a few central
   source files, the tests, and `git log --oneline -20`.
3. Try the commands before you write them down: install, build, test, one single test, lint. Write "not tried" beside one
   you could not run. Do not run a command that publishes, sends or deletes.
4. Write at most about 60 lines:
   - what the project is, in one or two sentences
   - the commands, with the one for a single test
   - where things are, only where the names do not say it
   - rules the code follows and no tool checks
   - traps: what fails first for a newcomer, with the way out
   - what needs the user's yes
5. Leave out what every project has, what the README says well (link it), lists of all files, and wishes.
6. In a large project, a lower folder with its own rules gets its own short `AGENTS.md`. Propose this first.

Show the user the file, and what you were not sure of. Do not commit it.
